"""Code-only update for the existing Linux installation. Invoked by backend_update.py."""
import hashlib
import io
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time

BASE = Path("/opt/baccarat-keys")
STATE = Path("/var/lib/baccarat-keys")
SERVICE = "baccarat-keys"


def unpack(data, target):
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as package:
        for item in package:
            path = target / item.name
            if not item.isfile() or target not in path.resolve().parents:
                raise ValueError("Invalid package entry")
            path.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
            with path.open("xb") as out:
                shutil.copyfileobj(package.extractfile(item), out)
            path.chmod(0o644)


def migrations(folder):
    path = folder / "portal/migrations"
    return {item.name: item.read_bytes() for item in path.glob("*.py")}


def verify(host, key, attempts):
    url = f"https://{host}:9443"
    curl = ["curl", "--noproxy", "*", "--resolve", f"{host}:9443:127.0.0.1",
            "-fs", "--max-time", "4"]
    for i in range(attempts):
        if i:
            time.sleep(1)
        public = subprocess.run(curl + [url + "/api/v1/public-key/"], stdout=subprocess.PIPE)
        if public.returncode == 0 and public.stdout == key:
            login = subprocess.run(curl + ["-o", "/dev/null", "-w", "%{http_code}", url + "/login/"],
                                   stdout=subprocess.PIPE)
            if login.returncode == 0 and login.stdout == b"200":
                return
    raise RuntimeError("HTTPS login or signing identity check failed")


def update(host, data):
    app = BASE / "app"
    if any(not p.is_dir() or p.is_symlink() for p in (BASE, app, STATE)):
        raise RuntimeError("Expected an existing installation")
    for name in ("keys.sqlite3", "public.pem", "signing.pem", "secret"):
        path = STATE / name
        if not path.is_file() or path.is_symlink() or not path.stat().st_size:
            raise RuntimeError("Missing server state")
    key = (STATE / "public.pem").read_bytes()
    subprocess.run(["systemctl", "is-active", "--quiet", SERVICE], check=True)
    verify(host, key, 1)
    stage = Path(tempfile.mkdtemp(dir=BASE, prefix="release-"))
    previous = BASE / ("previous-" + stage.name)
    try:
        unpack(data, stage)
        if ((app / "requirements.txt").read_bytes().splitlines() !=
                (stage / "requirements.txt").read_bytes().splitlines() or
                not migrations(stage) or migrations(stage) != migrations(app)):
            raise RuntimeError("Dependencies or migrations changed. Plan a separate upgrade.")
        stage.chmod(0o755)
        django = ["runuser", "-u", SERVICE, "--", "env", "KEY_HOME=" + str(STATE),
                  "KEY_DOMAIN=" + host, "DJANGO_SETTINGS_MODULE=portal.settings",
                  str(BASE / "venv/bin/python"), "-B", "-m", "django"]
        for args in (["check", "--deploy"], ["makemigrations", "--check", "--dry-run", "--noinput"],
                     ["migrate", "--check"]):
            subprocess.run(django + args, cwd=stage, check=True, timeout=60)
        if previous.exists():
            raise RuntimeError("Previous release directory already exists")
        app.rename(previous)
        try:
            stage.rename(app)
            subprocess.run(["systemctl", "restart", SERVICE], check=True)
            verify(host, key, 20)
        except BaseException:
            if not stage.exists():
                app.rename(stage)
            previous.rename(app)
            subprocess.run(["systemctl", "restart", SERVICE], check=True)
            verify(host, key, 20)
            print("Restored previous code and verified HTTPS.", flush=True)
            raise
        print("Previous code retained at", previous, flush=True)
    finally:
        if stage.exists() and stage.parent == BASE and stage.name.startswith("release-"):
            shutil.rmtree(stage)


if __name__ == "__main__":
    import fcntl
    host, expected = sys.argv[1:]
    data = sys.stdin.buffer.read()
    if hashlib.sha256(data).hexdigest() != expected:
        raise SystemExit("Upload checksum mismatch")
    os.umask(0o022)
    with (BASE / ".update.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        update(host, data)
