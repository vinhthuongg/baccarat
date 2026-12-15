set -o pipefail
systemctl is-enabled baccarat-keys
systemctl is-active baccarat-keys nginx
ss -lnt '( sport = :8791 or sport = :9443 )'
nginx -t
openssl x509 -in "/etc/letsencrypt/live/$HOST/fullchain.pem" -noout -enddate -checkip "$HOST"
systemctl list-timers --all --no-pager | grep -Ei '(acme|certbot|cert.*renew|renew.*cert)' | cut -c 1-170 || true
curl -fsS --noproxy '*' --resolve "$HOST:9443:127.0.0.1" "https://$HOST:9443/api/v1/public-key/" | cmp - /var/lib/baccarat-keys/public.pem
echo 'TLS public key check passed'
cd /opt/baccarat-keys/app
runuser -u baccarat-keys -- env KEY_HOME=/var/lib/baccarat-keys KEY_DOMAIN="$HOST" PYTHONDONTWRITEBYTECODE=1 /opt/baccarat-keys/venv/bin/python start.py manage shell --verbosity 0 -c 'from portal.models import License, User; print("Accounts, licenses, activated", User.objects.count(), License.objects.count(), License.objects.exclude(activated=None).count())'
