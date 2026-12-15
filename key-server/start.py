"""Local launcher, offline administration and portable backups."""
import argparse
import json
import os
from pathlib import Path
import secrets
import socket
import sqlite3
import sys
import tempfile
import threading
import webbrowser
from getpass import getpass
from urllib.request import build_opener, ProxyHandler

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

BASE = Path(__file__).resolve().parent
DEFAULT = Path(os.environ.get("LOCALAPPDATA", Path.home() / ".local" / "share")) / "BaccaratKeys"
URL = "http://127.0.0.1:8791/"
MAGIC = b"BCR-KEYS-1\n"


def prepare(folder):
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    private = folder / "signing.pem"
    secret = folder / "secret"
    db = folder / "keys.sqlite3"
    if not any(path.exists() for path in (secret, private, db)):
        key = rsa.generate_private_key(public_exponent=65537, key_size=3072)
        with private.open("xb") as out:
            out.write(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                        serialization.NoEncryption()))
        with secret.open("x", encoding="ascii") as out:
            out.write(secrets.token_hex(48))
        db.touch(exist_ok=False)
    if not all(path.is_file() for path in (secret, private, db)):
        sys.exit("Thiếu dữ liệu hoặc khóa ký. Hãy phục hồi từ bản sao lưu, không tạo khóa mới.")
    os.environ["KEY_HOME"] = str(folder)
    os.environ["DJANGO_SETTINGS_MODULE"] = "portal.settings"
    import django
    django.setup()
    from portal.service import signer
    public = signer().public_key().public_bytes(serialization.Encoding.PEM,
                                               serialization.PublicFormat.SubjectPublicKeyInfo)
    if (folder / "public.pem").exists() and (folder / "public.pem").read_bytes() != public:
        sys.exit("Khóa ký khác khóa đã sử dụng. Hãy kiểm tra bản sao lưu.")
    (folder / "public.pem").write_bytes(public)


def cipher(password, salt):
    return AESGCM(Scrypt(salt=salt, length=32, n=2**15, r=8, p=1).derive(password.encode()))


def backup(folder, path, password):
    from django.contrib.auth.models import User
    if not User.objects.get(is_superuser=True).has_usable_password():
        sys.exit("Cần hoàn tất thiết lập tài khoản tổng trước khi sao lưu.")
    if len(password) < 15:
        sys.exit("Mật khẩu sao lưu cần ít nhất 15 ký tự.")
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        snapshot = Path(tmp) / "keys.sqlite3"
        src, dst = sqlite3.connect(folder / "keys.sqlite3"), sqlite3.connect(snapshot)
        try:
            src.backup(dst)
            dst.execute("DELETE FROM django_session")
            dst.execute("DELETE FROM portal_invitation")
            dst.commit()
            dst.execute("VACUUM")
        finally:
            src.close()
            dst.close()
        content = json.dumps({p.name: p.read_bytes().hex() for p in
                              [snapshot, folder / "secret", folder / "signing.pem"]}).encode()
    salt, nonce = secrets.token_bytes(16), secrets.token_bytes(12)
    encrypted = cipher(password, salt).encrypt(nonce, content, MAGIC)
    with path.open("xb") as out:
        out.write(MAGIC + salt + nonce + encrypted)
    print("Đã sao lưu:", path)


def restore(folder, path, password):
    from cryptography.exceptions import InvalidTag
    if folder.exists() and any(folder.iterdir()):
        sys.exit("Chỉ phục hồi vào thư mục dữ liệu trống.")
    blob = path.read_bytes()
    if not blob.startswith(MAGIC):
        sys.exit("Tệp sao lưu không hợp lệ.")
    buf = blob[len(MAGIC):]
    try:
        data = json.loads(cipher(password, buf[:16]).decrypt(buf[16:28], buf[28:], MAGIC))
    except (InvalidTag, ValueError):
        sys.exit("Sai mật khẩu hoặc tệp sao lưu bị hỏng.")
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    for name in ("secret", "signing.pem", "keys.sqlite3"):
        with (folder / name).open("xb") as f:
            f.write(bytes.fromhex(data[name]))
    print("Đã phục hồi dữ liệu. Hãy khởi động lại máy chủ.")


def serve(folder, launch):
    from django.conf import settings
    from django.core.wsgi import get_wsgi_application
    from portal.service import bootstrap, digest
    from waitress import create_server

    if settings.DOMAIN:
        launch = False
    token = bootstrap()
    link = URL + ("setup/superadmin/#" + token if token else "")
    options = {"max_request_body_size": 16384, "threads": 6}
    if settings.DOMAIN:
        options.update(trusted_proxy="127.0.0.1",
                       trusted_proxy_headers={"x-forwarded-proto", "x-forwarded-for"})
    listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    if os.name == "nt":
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
    else:
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        listener.bind(("127.0.0.1", 8791))
    except OSError:
        listener.close()
        if not launch:
            raise
        challenge = secrets.token_hex(16)
        opener = build_opener(ProxyHandler({}))
        try:
            with opener.open(URL + "ready/?c=" + challenge, timeout=2) as resp:
                actual = resp.read(65).decode()
        except OSError:
            actual = ""
        if not secrets.compare_digest(actual, digest("ready", challenge)):
            sys.exit("Cổng 8791 đang được một ứng dụng khác sử dụng.")
        webbrowser.open(link)
        return
    server = create_server(get_wsgi_application(), sockets=[listener], **options)
    stop = folder / "stop.request"
    stop.unlink(missing_ok=True)
    worker = threading.Thread(target=server.run, daemon=True)
    worker.start()
    print("Quản lý key Baccarat đang chạy tại", "https://" + settings.DOMAIN if settings.DOMAIN else URL, flush=True)
    if token:
        print("Mã thiết lập có hiệu lực 30 phút trong", folder / "setup.txt", flush=True)
    if launch:
        webbrowser.open(link)
    print("Giữ cửa sổ này khi sử dụng. Nhấn Ctrl+C để dừng.", flush=True)
    try:
        while worker.is_alive() and not stop.exists():
            worker.join(0.75)
    except KeyboardInterrupt:
        pass
    finally:
        server.task_dispatcher.shutdown()
        server.close()
        stop.unlink(missing_ok=True)


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument("command", nargs="?", default="open",
                        choices=["open", "serve", "stop", "backup", "restore", "manage"])
    parser.add_argument("args", nargs=argparse.REMAINDER)
    args = parser.parse_args()
    folder = Path(os.environ.get("KEY_HOME", DEFAULT)).resolve()
    if args.command == "stop":
        if folder.is_dir():
            (folder / "stop.request").touch()
        return
    if args.command == "restore":
        if len(args.args) != 1:
            parser.error("restore <tệp .bkr>")
        return restore(folder, Path(args.args[0]), getpass("Mật khẩu sao lưu: "))
    if args.command == "manage" and args.args[:1] in (["test"], ["makemigrations"]):
        temp = tempfile.TemporaryDirectory()
        folder = Path(temp.name)
    prepare(folder)
    from django.core.management import call_command, execute_from_command_line
    if args.command == "manage":
        return execute_from_command_line(["manage.py", *args.args])
    call_command("migrate", interactive=False, verbosity=0)
    if args.command == "backup":
        from datetime import datetime
        dest = BASE.parent / ("BaccaratKeys-" + datetime.now().strftime("%Y%m%d-%H%M%S") + ".bkr")
        password = getpass("Mật khẩu mới cho bản sao lưu (ít nhất 15 ký tự): ")
        if password != getpass("Nhập lại mật khẩu: "):
            sys.exit("Mật khẩu không khớp.")
        return backup(folder, dest, password)
    call_command("clearsessions", verbosity=0)
    serve(folder, args.command == "open")


if __name__ == "__main__":
    main()
