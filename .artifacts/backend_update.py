"""Optional Windows launcher for this project's existing key server."""
from base64 import b64decode, b64encode
import hashlib
from ipaddress import IPv4Address
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
SERVER = HERE.parent / "key-server"
DEPLOY = SERVER / "deploy"
sys.path.insert(0, str(DEPLOY))
from transfer import code_files, tar


def package():
    files = code_files()
    for name in files:
        path = SERVER / name
        if path.resolve() != path or (name not in ("start.py", "requirements.txt")
                                      and not name.startswith(("portal/", "public/"))):
            raise ValueError(f"Tệp ngoài phạm vi đóng gói: {name}")
    data = tar(files, 0o644)
    target = HERE / "Baccarat-backend.tar.gz"
    with tempfile.TemporaryDirectory(dir=HERE) as folder:
        temp = Path(folder) / target.name
        temp.write_bytes(data)
        temp.replace(target)
    print(f"Đã đóng gói {len(files)} tệp vào {target}", flush=True)
    return data


def pinned_key(ip, pin):
    lines = subprocess.run(["ssh-keyscan.exe", "-T", "8", "-t", "ed25519", ip],
                           capture_output=True, text=True, timeout=15).stdout.splitlines()
    for line in lines:
        fields = line.split()
        if len(fields) == 3 and fields[:2] == [ip, "ssh-ed25519"]:
            digest = hashlib.sha256(b64decode(fields[2], validate=True)).digest()
            if "SHA256:" + b64encode(digest).decode().rstrip("=") == pin:
                return line + "\n"
    raise ValueError("Không xác minh được dấu vân tay VPS. Chưa gửi mật khẩu hoặc mã nguồn.")


def main():
    if sys.argv[1:] not in ([], ["--build-only"]):
        raise ValueError("Chỉ hỗ trợ tùy chọn --build-only.")
    subprocess.run([sys.executable, "-B", "-X", "utf8", "start.py", "manage", "test", "portal"],
                   cwd=SERVER, check=True)
    data = package()
    if sys.argv[1:]:
        return

    ip, algorithm, pin = (DEPLOY / "host.sha256").read_text("ascii").split()
    if str(IPv4Address(ip)) != ip or algorithm != "ssh-ed25519":
        raise ValueError("Đích SSH không hợp lệ.")
    print(f"Cập nhật dịch vụ cấp key tại {ip}. Dịch vụ sẽ tạm ngắt khi khởi động lại.")
    if input("Gõ CAP NHAT để triển khai, nhấn Enter để chỉ đóng gói: ").strip() != "CAP NHAT":
        print("Đã dừng ở bước đóng gói.")
        return

    command = shlex.join(["python3", "-I", "-c", (HERE / "backend_vps.py").read_text("utf-8"),
                          ip, hashlib.sha256(data).hexdigest()])
    with tempfile.TemporaryDirectory(dir=HERE) as folder:
        known = Path(folder) / "known_hosts"
        known.write_text(pinned_key(ip, pin), encoding="ascii")
        # OpenSSH prompts in the console. Standard input only contains the tarball.
        result = subprocess.run(["ssh.exe", "-T", "-F", "none", "-o", "ConnectTimeout=12",
                                 "-o", "HostKeyAlgorithms=ssh-ed25519", "-o", "StrictHostKeyChecking=yes",
                                 "-o", "GlobalKnownHostsFile=none", "-o", f'UserKnownHostsFile="{known.as_posix()}"',
                                 f"root@{ip}", command], input=data)
    if result.returncode:
        raise ValueError("VPS chưa xác nhận cập nhật. Kiểm tra thông báo và trạng thái dịch vụ.")
    print(f"Đã kiểm tra bản mới trên VPS. Mở https://{ip}:9443/login/")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, EOFError, subprocess.SubprocessError) as exc:
        sys.exit(f"Đã dừng. {exc}")
