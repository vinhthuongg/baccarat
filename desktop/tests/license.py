"""Build the real Windows app against a disposable local authority and exercise it."""
from contextlib import contextmanager
from datetime import timedelta
import hashlib
import io
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import zipfile
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "key-server"))
from start import prepare
from waitress import create_server

HOST = "127.0.0.1"
URL = "http://127.0.0.1:18176/tool.html"


def run(*cmd, **kwargs):
    return subprocess.run(list(map(str, cmd)), cwd=ROOT, check=True, **kwargs)


def wait_for_service(proc, url=URL):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for i in range(60):
        assert proc.poll() is None, "Baccarat closed unexpectedly"
        try:
            with opener.open(url, timeout=1) as r:
                assert b"license-status.js" in r.read()
                return
        except OSError:
            time.sleep(0.15)
    raise RuntimeError("Timed out waiting for licensed site")


@contextmanager
def fixture_server(script, port, *args):
    """Start a loopback fixture for this run only, leaving existing listeners alone."""
    with socket.socket() as probe:
        if probe.connect_ex((HOST, port)) == 0:
            raise RuntimeError(f"Fixture port {port} already in use")
    proc = subprocess.Popen(["node", script, *args], cwd=ROOT)
    try:
        for _ in range(60):
            if proc.poll() is not None:
                raise RuntimeError(f"{script} exited early")
            with socket.socket() as probe:
                probe.settimeout(.2)
                if probe.connect_ex((HOST, port)) == 0:
                    break
            time.sleep(.1)
        else:
            raise RuntimeError(f"Timed out starting {script}")
        yield
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=10)


def test_ui(tmp):
    # Validate the actual extension in this EXE, not an old dist/ copy.
    extension = tmp / "DOM-Bridge"
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(f"http://{HOST}:18176/DOM-Bridge.zip", timeout=5) as response:
        with zipfile.ZipFile(io.BytesIO(response.read())) as archive:
            archive.extractall(extension)
    env = dict(os.environ, BACCARAT_EXTENSION=str(extension))
    for script in ("ui-copy.cjs", "wallet-sync.cjs", "wifi.cjs"):
        run("node", "desktop/tests/"+script, env=env, timeout=170)
    if "--fixtures" in sys.argv:
        mobile = "v79-mobile/tests/serve-checks.mjs"
        with (
            fixture_server("desktop/tests/serve.mjs", 8183, "--test-port"),
            fixture_server(mobile, 8181),
            fixture_server(mobile, 8182, "8182", "--source"),
        ):
            run("node", "desktop/tests/check.cjs", env=env, timeout=210)


def test(tmp):
    os.environ.pop("KEY_DOMAIN", None)
    prepare(tmp / "authority")
    from django.core.management import call_command
    from django.core.wsgi import get_wsgi_application
    from django.db import connections
    from django.contrib.auth.models import User
    from django.utils import timezone
    from portal import service
    from portal.models import License
    call_command("migrate", interactive=False, verbosity=0)
    service.bootstrap()
    key = service.issue(User.objects.get(is_superuser=True), "Test", 30)
    lic = License.objects.get()
    modulus = service.signer().public_key().public_numbers().n.to_bytes(384, "big")
    public = tmp / "public.bin"
    public.write_bytes(modulus)
    identity = hashlib.sha256(modulus).hexdigest()[:24]
    assert modulus != (ROOT / "desktop/license-public.bin").read_bytes()
    parent = Path(os.environ["LOCALAPPDATA"]) / "Baccarat" / "Licenses"
    folder = parent / identity
    assert not folder.exists()
    mode = "normal"
    app = get_wsgi_application()

    def handler(env, start):
        if mode == "offline":
            start("503 Service Unavailable", [("Content-Length","0")])
            return [b""]
        return app(env, start)

    server = create_server(handler, host=HOST, port=0)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    exe = tmp / "Baccarat.exe"
    helper = tmp / "test.exe"
    serve = [str(exe), "--serve", "--test-port"]
    def check(action, success, code=key):
        r = subprocess.run([helper, exe, action], input=(code+"\n").encode(), timeout=20,
                           capture_output=True)
        assert r.returncode == (0 if success else 2), (action, r.returncode, r.stderr[:400])

    try:
        with socket.socket() as sock:
            assert sock.connect_ex((HOST,18176)) != 0, "Test port is in use"
        run("powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "RemoteSigned",
            "-File", "desktop/build.ps1", "-OutputDirectory", tmp, "-LicensePublicKey", public,
            "-LicenseServer", "http://127.0.0.1:" + str(server.effective_port))
        run(Path(os.environ["WINDIR"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe",
            "/nologo", "/codepage:65001", "/out:" + str(helper),
            "/reference:System.Drawing.dll", "/reference:System.Windows.Forms.dll", ROOT / "desktop/tests/ActivationCheck.cs")
        assert subprocess.run(serve, timeout=12).returncode == 2
        assert subprocess.run([exe, "--tray"],timeout=12).returncode == 2
        check("activate", False, "bad")
        check("activate", False, "BCR" + "-AAAAA"*5)
        mode = "offline"
        check("activate", False)
        mode = "normal"
        check("ui", True)
        lic.refresh_from_db()
        assert lic.activated and lic.machine
        device = lic.machine
        end = lic.expires
        assert key.encode() not in (folder / "license.dat").read_bytes()
        check("verify", True)
        mode = "offline"
        check("verify", True)
        mode = "normal"
        print("PASS signed first activation in Windows form, stored key, offline lease, no-key block",flush=True)
        original = service.lease
        for change in ("signature", "nonce", "device", "date"):
            def faulty(lic, now, machine, nonce):
                if change == "nonce":
                    nonce = "n" * 64
                if change == "device":
                    machine = "x" * 64
                if change == "date":
                    now -= timedelta(days=2)
                data = original(lic, now, machine, nonce)
                if change == "signature":
                    data["signature"] = "A" * 512
                return data
            with patch.object(service,"lease",faulty):
                check("verify",False)
                mode = "offline"
                check("verify",False)
                mode = "normal"
            check("verify",True)
        lic.machine = "0"*64
        lic.save()
        check("verify",False)
        lic.machine = device
        lic.suspended = True
        lic.save()
        check("verify",False)
        assert subprocess.run(serve, timeout=12).returncode == 2
        mode = "offline"
        check("verify",False)
        mode = "normal"
        lic.suspended = False
        lic.expires = timezone.now()-timedelta(hours=1)
        lic.save()
        check("verify",False)
        lic.expires = end
        lic.save()
        check("verify",True)
        service.change(lic,"reset")
        check("verify",False)
        check("activate",True)
        lic.refresh_from_db()
        assert lic.expires == end
        print("PASS invalid signatures, nonce, device, stale lease, lock, expiry, reset and reactivation",flush=True)
        lic.expires = timezone.now() + timedelta(seconds=6)
        lic.save()
        proc = subprocess.Popen(serve)
        try:
            wait_for_service(proc)
            assert proc.wait(timeout=12) == 2
        finally:
            if proc.poll() is None:
                proc.terminate()
                proc.wait()
        print("PASS timed shutdown at signed expiration",flush=True)
        lic.expires = end
        lic.save()
        if "--fallback" in sys.argv:
            # Exercise the actual listener on a machine with the original port occupied.
            with socket.socket() as occupied:
                try:
                    occupied.bind((HOST,8176))
                    occupied.listen()
                except OSError:
                    pass
                proc = subprocess.Popen([exe,"--serve"])
                try:
                    wait_for_service(proc, "http://127.0.0.1:8177/tool.html")
                    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
                    with opener.open("http://127.0.0.1:8177/desktop/wifi-host.js",timeout=3) as res:
                        assert b'"8177"' in res.read()
                    print("PASS licensed fallback port 8177 and Wi-Fi controls",flush=True)
                finally:
                    if proc.poll() is None:
                        proc.terminate()
                        proc.wait()
        if "--ui" in sys.argv:
            proc = subprocess.Popen(serve)
            try:
                wait_for_service(proc)
                test_ui(tmp)
            finally:
                if proc.poll() is None:
                    proc.terminate()
                    proc.wait()
    finally:
        server.task_dispatcher.shutdown()
        server.close()
        connections.close_all()
        if folder.exists() and folder.resolve().parent == parent.resolve() and folder.name == identity:
            for name in ("license.dat", "device.dat"):
                (folder / name).unlink(missing_ok=True)
            folder.rmdir()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as root:
        test(Path(root))
