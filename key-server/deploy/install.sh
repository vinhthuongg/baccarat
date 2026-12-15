set -o pipefail
cd /opt/baccarat-keys/app
base=/var/lib/baccarat-keys
unit=/etc/systemd/system/baccarat-keys.service
conf=/etc/nginx/conf.d/baccarat-keys-https.conf
test -d "$base"
test -r "$base/keys.sqlite3"
test -z "$(ss -H -lnt '( sport = :9443 )')"
test ! -e "$conf"
test ! -e "$unit"
app() {
    runuser -u baccarat-keys -- env KEY_HOME="$base" KEY_DOMAIN="$HOST" PYTHONDONTWRITEBYTECODE=1 /opt/baccarat-keys/venv/bin/python start.py manage "$@"
}
app migrate --no-input --verbosity 0
app check --deploy
app shell --verbosity 0 -c 'from portal.models import License, User; print("Migrated users and keys", User.objects.count(), License.objects.count(), License.objects.exclude(activated=None).count())'
install -m 0644 "$STAGE/.deploy/baccarat-keys.service" "$unit"
systemctl daemon-reload
systemctl enable --now baccarat-keys
probe="http://127.0.0.1:8791/api/v1/public-key/"
for attempt in $(seq 1 25); do
    if curl --max-time 2 -fs -H "Host: $HOST:9443" -H 'X-Forwarded-Proto: https' "$probe" | cmp -s - "$base/public.pem"; then break; fi
    sleep 1
done
systemctl is-active baccarat-keys
curl -fsS -H "Host: $HOST:9443" -H 'X-Forwarded-Proto: https' "$probe" | cmp - "$base/public.pem"
echo 'Loopback service verified'
install -m 0644 "$STAGE/.deploy/https.conf" "$conf"
if ! nginx -t || ! systemctl reload nginx; then
    mv -T "$conf" "$STAGE/rejected.conf"
    exit 1
fi
sleep 2
curl --noproxy '*' --resolve "$HOST:9443:127.0.0.1" -fsS "https://$HOST:9443/api/v1/public-key/" | cmp - "$base/public.pem"
echo "TLS endpoint and original signing identity verified"
systemctl is-active nginx
systemctl is-enabled baccarat-keys
ss -lnt '( sport = :8791 or sport = :9443 )'
