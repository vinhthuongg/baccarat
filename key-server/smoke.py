"""Run browser and transfer checks only in a disposable store."""
import os
import secrets
import sqlite3
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

from start import prepare, backup, restore, BASE


def main():
    from waitress import create_server
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        home = root / "server"
        os.environ.pop("KEY_DOMAIN", None)
        prepare(home)
        from django.core.wsgi import get_wsgi_application
        from django.core.management import call_command
        from django.db import connections
        from portal.service import bootstrap
        call_command("migrate", interactive=False, verbosity=0)
        bootstrap()
        server = create_server(get_wsgi_application(), host="127.0.0.1", port=18791)
        thread = threading.Thread(target=server.run, daemon=True)
        thread.start()
        try:
            subprocess.run(["node", str(BASE / "tests/ui.cjs")], check=True, timeout=100)
            dest = root / "test.bkr"
            password = secrets.token_urlsafe(32)
            backup(home, dest, password)
            target = root / "vps"
            try:
                restore(target, dest, "wrong")
            except SystemExit:
                pass
            else:
                raise AssertionError("wrong password accepted")
            restore(target, dest, password)
            for part in ("secret", "signing.pem"):
                assert (home / part).read_bytes() == (target / part).read_bytes()
            conn = sqlite3.connect(target / "keys.sqlite3")
            try:
                assert conn.execute("SELECT days FROM portal_license").fetchall() == [(60,)]
                assert conn.execute("SELECT count(*) FROM auth_user").fetchone() == (2,)
                assert conn.execute("SELECT count(*) FROM django_session").fetchone() == (0,)
            finally:
                conn.close()
            env = dict(os.environ, KEY_HOME=str(target))
            subprocess.run([sys.executable, "start.py", "manage", "check"], env=env, check=True)
            assert (target / "public.pem").read_bytes() == (home / "public.pem").read_bytes()
            print("PASS encrypted backup and restore, original public key preserved")
        finally:
            server.task_dispatcher.shutdown()
            server.close()
            connections.close_all()


if __name__ == "__main__":
    main()
