"""Exercise the packaged Windows app directly without a key server."""
from contextlib import contextmanager
import io
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[2]
DIST = Path(os.getenv("BACCARAT_DIST", ROOT / "dist")).resolve()
HOST = "127.0.0.1"
HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def run(*cmd, **kwargs):
    return subprocess.run(cmd, cwd=ROOT, check=True, **kwargs)


@contextmanager
def server(port, *cmd, **kwargs):
    """Only stop processes created for this test."""
    with socket.socket() as probe:
        if probe.connect_ex((HOST, port)) == 0:
            raise RuntimeError(f"Port {port} already in use")
    proc = subprocess.Popen(cmd, cwd=ROOT, **kwargs)
    try:
        for _ in range(100):
            if proc.poll() is not None:
                raise RuntimeError(f"{cmd[0]} exited early with code {proc.returncode}")
            with socket.socket() as probe:
                probe.settimeout(.2)
                if probe.connect_ex((HOST, port)) == 0:
                    break
            time.sleep(.1)
        else:
            raise RuntimeError(f"Timed out starting {cmd[0]}")
        yield f"http://{HOST}:{port}"
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=10)


def check_pages(origin):
    for path in ("/", "/tool.html", "/index.html", "/mobile/", "/mobile/index.html"):
        with HTTP.open(origin + path, timeout=5) as response:
            page = response.read()
            assert b'src="session-status.js"' in page and b"license-status.js" not in page, path
    for path in ("/session-status.js", "/mobile/session-status.js"):
        with HTTP.open(origin + path, timeout=5) as response:
            assert response.read() == (ROOT / "desktop/session-status.js").read_bytes()


def test_ui(tmp, origin):
    # Validate the actual extension in this EXE, not an old dist/ copy.
    extension = tmp / "DOM-Bridge"
    with HTTP.open(origin + "/DOM-Bridge.zip", timeout=5) as response:
        with zipfile.ZipFile(io.BytesIO(response.read())) as archive:
            archive.extractall(extension)
    env = dict(os.environ, BACCARAT_EXTENSION=str(extension))
    if env.get("CHROMIUM_PROFILE_BINARY"):
        run("node", "desktop/tests/tab-sources.cjs", env=env, timeout=120)
    for script in ("ui-copy.cjs", "wallet-sync.cjs", "home-parity.cjs", "wifi.cjs"):
        run("node", "desktop/tests/" + script, env=env, timeout=170)
    if "--fixtures" in sys.argv:
        mobile = "v79-mobile/tests/serve-checks.mjs"
        with (
            server(8183, "node", "desktop/tests/serve.mjs", "--test-port"),
            server(8181, "node", mobile),
            server(8182, "node", mobile, "8182", "--source"),
        ):
            run("node", "desktop/tests/check.cjs", env=env, timeout=210)


def test(tmp):
    exe = DIST / "Baccarat.exe"
    env = dict(os.environ, LOCALAPPDATA=str(tmp))
    serve = (exe, "--serve", "--test-port")
    with server(18176, *serve, env=env) as origin:
        check_pages(origin)
        run(*serve, env=env, timeout=10)
        check_pages(origin)
        print("PASS desktop startup and second launch without activation", flush=True)
        if "--ui" in sys.argv:
            test_ui(tmp, origin)
    if "--fallback" in sys.argv:
        with socket.socket() as occupied:
            occupied.bind((HOST, 8176))
            occupied.listen()
            with server(8177, exe, "--tray", env=env) as origin:
                check_pages(origin)
                with HTTP.open(origin + "/desktop/wifi-host.js", timeout=3) as response:
                    assert b'"8177"' in response.read()
                print("PASS tray startup, fallback port 8177 and Wi-Fi controls", flush=True)
    assert not (tmp / "Baccarat" / "Licenses").exists()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as root:
        test(Path(root))
