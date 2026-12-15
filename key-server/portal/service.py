import hashlib
import hmac
import json
import secrets
from base64 import urlsafe_b64encode
from datetime import timedelta
from functools import lru_cache

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from django.conf import settings
from django.contrib.auth.models import User
from django.db import transaction
from django.utils import timezone

from .models import Event, Invitation, License

TERMS = (1, 7, 30, 90, 365, 0)
ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def digest(kind, value):
    return hmac.new(settings.SECRET_KEY.encode(), (kind + ":" + value).encode(), "sha256").hexdigest()


def invite(user):
    token = secrets.token_urlsafe(32)
    Invitation.objects.update_or_create(user=user, defaults={
        "digest": digest("invite", token), "expires": timezone.now() + timedelta(minutes=30)
    })
    return token


@transaction.atomic
def bootstrap():
    if not User.objects.exists():
        User.objects.create_user("superadmin", is_superuser=True, is_staff=True)
        User.objects.create_user("admin", is_staff=True)
    owner = User.objects.get(is_superuser=True)
    if owner.has_usable_password():
        return None
    code = settings.DATA / "setup.txt"
    if code.exists():
        token = code.read_text(encoding="ascii").strip()
        if Invitation.objects.filter(user=owner, digest=digest("invite", token),
                                     expires__gt=timezone.now() + timedelta(minutes=2)).exists():
            return token
    token = invite(owner)
    code.write_text(token, encoding="ascii")
    return token


@transaction.atomic
def issue(actor, customer, days):
    code = "BCR-" + "-".join("".join(secrets.choice(ALPHABET) for _ in range(5)) for _ in range(5))
    lic = License.objects.create(issuer=actor, customer=customer, days=days,
                                 digest=digest("key", code), suffix=code[-5:])
    Event.objects.create(actor=actor, license=lic, action=f"Cấp key · {lic.term}")
    return code


def change(lic, action, days=None):
    if action == "lock" and not lic.suspended:
        lic.suspended = True
        message = "Khóa key"
    elif action == "unlock" and lic.suspended:
        lic.suspended = False
        message = "Mở khóa key"
    elif action == "reset" and lic.machine:
        lic.machine, lic.last_seen = "", None
        message = "Gỡ liên kết máy"
    elif action == "extend" and lic.days and days in TERMS and days > 0 and lic.days + days <= 36500:
        lic.days += days
        if lic.expires:
            lic.expires = max(timezone.now(), lic.expires) + timedelta(days=days)
        message = f"Gia hạn {days} ngày"
    else:
        return None
    lic.save()
    return message


@lru_cache(maxsize=1)
def signer():
    return serialization.load_pem_private_key((settings.DATA / "signing.pem").read_bytes(), None)


def b64(data):
    return urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def lease(lic, now, machine, nonce):
    until = now + timedelta(hours=24)
    if lic.expires:
        until = min(until, lic.expires)
    payload = {
        "v": 1, "product": "baccarat", "id": lic.pk,
        "device": hashlib.sha256(machine.encode()).hexdigest(), "nonce": nonce,
        "iat": int(now.timestamp()), "exp": int(until.timestamp()),
        "license_exp": int(lic.expires.timestamp()) if lic.expires else None,
    }
    data = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    signature = signer().sign(data, padding.PSS(mgf=padding.MGF1(hashes.SHA256()), salt_length=32),
                              hashes.SHA256())
    return {"ok": True, "payload": b64(data), "signature": b64(signature)}


@transaction.atomic
def check(code, machine, nonce, activate):
    # Serialize the first binding with other activations and administrative changes.
    lic = License.objects.select_for_update().filter(digest=digest("key", code)).first()
    if not lic:
        return "invalid"
    if lic.status in ("locked", "expired"):
        return lic.status
    binding = digest("machine", machine)
    now = timezone.now()
    if not lic.machine:
        if not activate:
            return "activation_required"
        if not lic.activated:
            lic.activated = now
            if lic.days:
                lic.expires = now + timedelta(days=lic.days)
        lic.machine = binding
        Event.objects.create(license=lic, action="Liên kết máy")
    elif not hmac.compare_digest(lic.machine, binding):
        return "wrong_device"
    if not lic.last_seen or lic.last_seen < now - timedelta(seconds=30):
        lic.last_seen = now
        lic.save()
    return lease(lic, now, machine, nonce)
