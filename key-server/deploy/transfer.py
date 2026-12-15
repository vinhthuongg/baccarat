"""Copy this project's key service onto an explicitly pinned SSH host."""
import argparse
import base64
import getpass
import hashlib
import hmac
import io
import os
from pathlib import Path
import re
import shlex
import socket
import sqlite3
import sys
import tarfile
import tempfile
import time
from urllib.request import build_opener, ProxyHandler

from cryptography.hazmat.primitives import serialization

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
APP = ROOT / "portal"
BASE = "/opt/baccarat-keys"
STATE = "/var/lib/baccarat-keys"


def snapshot():
    data = Path(os.environ["LOCALAPPDATA"]) / "BaccaratKeys"
    public = serialization.load_pem_public_key((data / "public.pem").read_bytes())
    private = serialization.load_pem_private_key((data / "signing.pem").read_bytes(), None)
    if private.public_key().public_numbers() != public.public_numbers():
        raise RuntimeError("Local signing key mismatch")
    if public.public_numbers().n.to_bytes(384, "big") != (ROOT.parent / "desktop/license-public.bin").read_bytes():
        raise RuntimeError("The desktop public key does not match the local server")
    with tempfile.TemporaryDirectory(dir=data) as folder:
        db = Path(folder) / "keys.sqlite3"
        source = sqlite3.connect((data / db.name).as_uri() + "?mode=ro", uri=True)
        target = sqlite3.connect(db)
        try:
            source.backup(target)
            if target.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise RuntimeError("Database check failed")
            if target.execute("SELECT count(*) FROM auth_user WHERE is_active AND is_superuser AND substr(password,1,1) <> '!'").fetchone() != (1,):
                raise RuntimeError("Complete the local superadmin setup before migrating")
            target.execute("DELETE FROM django_session")
            target.execute("DELETE FROM portal_invitation")
            target.commit()
            target.execute("VACUUM")
            print("Snapshot accounts, licenses, activated:", target.execute(
                "SELECT (SELECT count(*) FROM auth_user), count(*), count(activated) FROM portal_license"
            ).fetchone())
        finally:
            target.close()
            source.close()
        return {p.name: p.read_bytes() for p in (db, data/"signing.pem", data/"public.pem", data/"secret")}


def code_files():
    selected = [ROOT / name for name in ("start.py", "requirements.txt")]
    for directory, extensions in [(APP, (".py",".html")), (ROOT/"public", (".css",".js",".svg"))]:
        selected.extend(p for p in directory.rglob("*") if p.is_file() and p.suffix in extensions
                        and p.name != "tests.py" and "__pycache__" not in p.parts)
    return {p.relative_to(ROOT).as_posix():p.read_bytes() for p in sorted(selected)}


def tar(files, mode):
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as archive:
        for name, data in files.items():
            info = tarfile.TarInfo(name)
            info.size = len(data)
            info.mode = mode
            archive.addfile(info, io.BytesIO(data))
    return buf.getvalue()


def remote(transport, command, body=None, timeout=300):
    with transport.open_session(timeout=12) as channel:
        channel.set_combine_stderr(True)
        channel.settimeout(timeout)
        channel.exec_command(command)
        if body:
            channel.sendall(body)
        channel.shutdown_write()
        while True:
            data = channel.recv(8192)
            if not data:
                break
            sys.stdout.write(data.decode(errors="replace"))
            sys.stdout.flush()
        code = channel.recv_exit_status()
        if code:
            raise SystemExit(f"VPS command exited {code}")


def stop_local():
    """Only ask the local server with our own signing state to stop."""
    home = Path(os.environ["LOCALAPPDATA"]) / "BaccaratKeys"
    with socket.socket() as probe:
        probe.settimeout(2)
        if probe.connect_ex(("127.0.0.1", 8791)):
            return
    challenge = os.urandom(16).hex()
    expected = hmac.new((home/"secret").read_bytes().strip(),
                        ("ready:" + challenge).encode(), "sha256").hexdigest()
    url = "http://127.0.0.1:8791/ready/?c=" + challenge
    with build_opener(ProxyHandler({})).open(url, timeout=4) as response:
        if response.url != url or not hmac.compare_digest(response.read(65), expected.encode()):
            raise SystemExit("Unexpected process on 8791")
    stop = home / "stop.request"
    stop.touch()
    for _ in range(60):
        time.sleep(.25)
        if not stop.exists():
            with socket.socket() as probe:
                probe.settimeout(2)
                if probe.connect_ex(("127.0.0.1", 8791)):
                    print("Local listener stopped, original files retained", flush=True)
                    return
    raise SystemExit("Local service still running, migration cancelled")


def publish(transport, options):
    """First cutover only. Refuse to replace any existing deployment."""
    if options.host != options.ip:
        raise SystemExit("Use the pinned IP for initial publication")
    hashes = "".join(f"{hashlib.sha256(data).hexdigest()}  {name}\n"
                     for name, data in code_files().items()).encode()
    remote(transport, r"""set -e
cd /opt/baccarat-keys/app
sha256sum --check --status -
test -z "$(find . -type f \( ! -user root -o -perm /022 \) -print -quit)"
for path in /var/lib/baccarat-keys /etc/nginx/conf.d/baccarat-keys-https.conf /etc/systemd/system/baccarat-keys.service; do
    test ! -e "$path" && test ! -L "$path" || exit 21
done
test -z "$(ss -H -lnt '( sport = :8791 or sport = :9443 )')"
runuser -u baccarat-keys -- /opt/baccarat-keys/venv/bin/python -B -m pip check
nginx -t
systemctl is-active nginx
cd /etc/letsencrypt/live/""" + options.ip + """
openssl verify -verify_ip """ + options.ip + """ -untrusted chain.pem cert.pem
openssl x509 -in cert.pem -noout -checkend 3600
echo "Source and installation prerequisites verified"
""", hashes)
    stop_local()
    for task in ("migrate", "install", "check"):
        print("Step:", task, flush=True)
        execute(transport, argparse.Namespace(**{**vars(options), "task": task}))


def execute(transport, options):
    host = options.host
    prefix = "set -eu\nexport LC_ALL=C.UTF-8\n"
    if options.task == "publish":
        publish(transport, options)
    elif options.task == "inspect":
        remote(transport, prefix + """
. /etc/os-release
echo "$PRETTY_NAME"
uname -m
python3 -V
command -v systemctl
df -h / | tail -1
free -m | head -2
ss -lnt '( sport = :80 or sport = :443 or sport = :8791 or sport = :8443 )'
nginx -t
nginx -T 2>/dev/null | awk '/^# configuration file/{file=$4} /server_name / && /27[.]102[.]128[.]151/{print "IP vhost in",file} /listen .*default_server/{print "default",file,$2} /include .*conf[.]d|include .*sites-enabled/{print "includes",$2} /listen .*8443/{print "8443 configured",file}'
for cert in /etc/letsencrypt/live/baccarat-keys /etc/letsencrypt/live/27.102.128.151 /etc/nginx/conf.d/baccarat-keys-http.conf /etc/nginx/conf.d/baccarat-keys-https.conf; do if test -e "$cert"; then echo "Existing: $cert"; fi; done
systemctl is-active nginx
python3 -c "import venv,ensurepip;print('venv ready')" || true
date -u
curl -sS -m 5 --head -H 'Host: 27.102.128.151' http://127.0.0.1/ | head -1
command -v certbot || true
command -v curl
nginx -v
for name in nginx certbot ufw; do command -v "$name" || true; done
if command -v ufw >/dev/null; then ufw status | head -10; fi
for path in /var/lib/baccarat-keys /opt/baccarat-keys /etc/nginx/sites-enabled /etc/letsencrypt/live; do
    if test -e "$path"; then echo "Existing: $path"; fi
done
if id baccarat-keys >/dev/null 2>&1; then echo "Existing service user"; fi
""")
    elif options.task in ("prepare","install","check"):
        script = (HERE / (options.task + ".sh")).read_text(encoding="utf-8")
        if options.task in ("prepare","install"):
            bundle = code_files() if options.task == "prepare" else {}
            for file in ("baccarat-keys.service", "https.conf"):
                raw = (HERE/file).read_text(encoding="utf-8")
                bundle[".deploy/" + file] = raw.replace("__HOST__",host).replace("__CERT__",host).encode()
            remote(transport, "set -eu; [ ! -L /opt/baccarat-keys ]; install -d -m 0755 /opt/baccarat-keys; "
                              "stage=$(mktemp -d /opt/baccarat-keys/stage.XXXXXXXX); "
                              'tar xzf - -C "$stage" --no-same-owner; '
                              'export STAGE="$stage" HOST=' + shlex.quote(host) + "; bash --noprofile --norc -eu -c " + shlex.quote(script),
                   tar(bundle,0o644), timeout=600)
        else:
            remote(transport, "export HOST="+shlex.quote(host)+"; bash --noprofile --norc -eu -c "+shlex.quote(script),timeout=600)
    elif options.task == "migrate":
        data = snapshot()
        remote(transport, prefix + """
base=/var/lib/baccarat-keys
test -d /opt/baccarat-keys/app
test -d /opt/baccarat-keys/venv
test ! -e "$base"
test ! -L "$base"
getent passwd baccarat-keys >/dev/null
umask 077
stage=$(mktemp -d /var/lib/baccarat-transfer.XXXXXXXX)
tar xzf - -C "$stage" --no-same-owner
test -s "$stage/keys.sqlite3"
test -s "$stage/signing.pem"
test -s "$stage/secret"
test -s "$stage/public.pem"
chown -R baccarat-keys:baccarat-keys "$stage"
mv -T "$stage" "$base"
echo "Initial license database and signing identity installed"
""",tar(data,0o600))
        sums = "".join(f"{hashlib.sha256(content).hexdigest()}  {name}\n"
                       for name, content in data.items()).encode()
        remote(transport, "cd /var/lib/baccarat-keys && sha256sum --check --status - && "
                          "echo 'All transferred files match the offline snapshot'", sums)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("task",choices=["inspect","prepare","migrate","install","check","local-check","publish"])
    parser.add_argument("--ip")
    parser.add_argument("--host")
    parser.add_argument("--pin")
    args = parser.parse_args()
    if args.task == "local-check":
        data = snapshot()
        bundle = tar(code_files(),0o644)
        with tarfile.open(fileobj=io.BytesIO(bundle),mode="r:gz") as archive:
            assert set(archive.getnames()) == set(code_files())
            assert not any(n.endswith((".pem",".sqlite3",".dat",".bkr")) for n in archive.getnames())
        print("PASS code bundle",len(code_files()),"files, separate state",len(data),"files")
        return
    import paramiko
    from ipaddress import IPv4Address
    ip = str(IPv4Address(args.ip))
    pinned_ip, algorithm, pin = (HERE/"host.sha256").read_text(encoding="ascii").strip().split()
    if ip != pinned_ip or algorithm != "ssh-ed25519" or (args.pin and args.pin != pin):
        raise SystemExit("Deployment destination differs from the saved server identity")
    args.pin = pin
    args.host = args.host or ip
    if not re.fullmatch(r"[a-z0-9.-]{1,253}",args.host) or not args.pin.startswith("SHA256:"):
        raise SystemExit("Invalid deployment parameters")
    with socket.create_connection((ip,22),timeout=12) as sock, paramiko.Transport(sock) as transport:
        transport.get_security_options().key_types = ("ssh-ed25519",)
        transport.start_client(timeout=15)
        pub = transport.get_remote_server_key()
        fp = "SHA256:" + base64.b64encode(hashlib.sha256(pub.asbytes()).digest()).decode("ascii").rstrip("=")
        if not hmac.compare_digest(fp,args.pin):
            raise SystemExit("SSH host identity changed. Connection terminated.")
        transport.set_keepalive(20)
        if not sys.stdin.isatty():
            raise SystemExit("A private interactive password prompt is required")
        password = getpass.getpass("SSH password: ")
        try:
            transport.auth_password("root",password,fallback=False)
        except paramiko.AuthenticationException:
            raise SystemExit("SSH login rejected. No changes made.")
        finally:
            del password
        print("Authenticated to pinned SSH host", flush=True)
        execute(transport, args)


if __name__ == "__main__":
    main()
