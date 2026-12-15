set -o pipefail
base=/opt/baccarat-keys
cert=/etc/letsencrypt/live/$HOST
test -r "$cert/fullchain.pem" && test -r "$cert/privkey.pem" || exit 10
openssl x509 -in "$cert/fullchain.pem" -noout -enddate -issuer -checkip "$HOST"
openssl x509 -in "$cert/fullchain.pem" -noout -checkend 0
openssl verify -verify_ip "$HOST" -untrusted "$cert/chain.pem" "$cert/cert.pem"
systemctl list-timers --all --no-pager | grep -Ei '(acme|certbot|cert.*renew|renew.*cert)' | cut -c 1-170 || true
test -z "$(ss -H -lnt '( sport = :8791 or sport = :9443 )')" || { echo "One of the service ports is already occupied"; exit 11; }
test ! -e /etc/nginx/conf.d/baccarat-keys-https.conf
test ! -e /etc/systemd/system/baccarat-keys.service
test ! -e /var/lib/baccarat-keys
test ! -e "$base/app"
if ! id baccarat-keys >/dev/null 2>&1; then
    useradd --system --user-group --home-dir /var/lib/baccarat-keys --no-create-home --shell /usr/sbin/nologin baccarat-keys
fi
test "$(getent passwd baccarat-keys | cut -d: -f6,7)" = /var/lib/baccarat-keys:/usr/sbin/nologin
python3 -m venv "$base/venv"
"$base/venv/bin/python" -m pip install --disable-pip-version-check --only-binary=:all: --retries 2 -q -r "$STAGE/requirements.txt"
"$base/venv/bin/python" -m pip check
chmod 0755 "$STAGE"
cd "$STAGE"
runuser -u baccarat-keys -- env PYTHONDONTWRITEBYTECODE=1 "$base/venv/bin/python" -c 'import django,cryptography,waitress,whitenoise;print("Django",django.get_version())'
mv -T "$STAGE" "$base/app"
echo 'Code installed, ports 8791 and 9443 free'
