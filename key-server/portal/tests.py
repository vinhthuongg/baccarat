import base64
import json
import secrets
from datetime import timedelta
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase, Client
from django.utils import timezone
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding

from . import service
from .models import Event, Invitation, License


class PortalTests(TestCase):
    def setUp(self):
        cache.clear()
        self.token = service.bootstrap()
        self.owner = User.objects.get(is_superuser=True)
        self.admin = User.objects.get(username="admin")
        self.password = secrets.token_urlsafe(22)
        self.setup_data = dict(token=self.token, new_password1=self.password, new_password2=self.password)
        self.client.force_login(self.owner)

    def test_initial_setup(self):
        self.assertEqual(User.objects.count(), 2)
        self.assertFalse(self.admin.has_usable_password())
        self.assertFalse(self.owner.has_usable_password())
        self.client.logout()
        self.assertRedirects(self.client.get("/login/"), "/setup/superadmin/")
        self.assertEqual(self.client.post("/setup/admin/", self.setup_data).status_code, 200)
        self.client.post("/setup/superadmin/", dict(self.setup_data, token="bad"))
        self.owner.refresh_from_db()
        self.assertFalse(self.owner.has_usable_password())
        self.assertRedirects(self.client.post("/setup/superadmin/", self.setup_data), "/login/")
        self.assertFalse((settings.DATA / "setup.txt").exists())
        self.assertEqual(self.client.post("/setup/superadmin/", self.setup_data).status_code, 200)
        self.assertIsNone(service.bootstrap())
        self.assertTrue(self.client.login(username="superadmin", password=self.password))
        self.assertContains(self.client.get("/"), "Chưa có key nào")

    def test_expired_invite(self):
        Invitation.objects.update(expires=timezone.now() - timedelta(seconds=1))
        self.assertContains(self.client.post("/setup/superadmin/", self.setup_data), "hết hạn")
        self.assertNotEqual(service.bootstrap(), self.token)

    def test_issuing(self):
        res = self.client.post("/keys/issue/", {"customer": "Bình", "days": 30}, follow=True)
        code = res.context["value"]
        lic = License.objects.get()
        self.assertRegex(code, r"^BCR(-[A-Z2-9]{5}){5}$")
        self.assertNotIn(code, str(lic.__dict__))
        self.assertIsNone(lic.expires)
        self.assertNotContains(self.client.get("/"), code)
        self.assertEqual(self.client.get(res.redirect_chain[-1][0]).status_code, 302)
        self.assertEqual(License.objects.count(), 1)
        self.assertContains(self.client.get("/?q=" + code[-5:]), "Bình")
        self.assertNotContains(self.client.get("/?state=expired"), "Bình")
        self.assertNotContains(self.client.get("/activity/"), code)

    def test_permissions(self):
        service.issue(self.owner, "Hidden", 1)
        pk = License.objects.get().pk
        self.client.force_login(self.admin)
        self.assertNotContains(self.client.get("/"), "Hidden")
        self.assertNotContains(self.client.get("/activity/"), "Hidden")
        self.assertEqual(self.client.get("/accounts/").status_code, 403)
        self.assertEqual(self.client.post("/accounts/", {"action": "disable", "username": "superadmin"}).status_code, 403)
        for method in ("lock", "extend", "reset"):
            self.assertEqual(self.client.post(f"/keys/{pk}/", {"action": method, "days": "1"}).status_code, 404)
        self.client.post("/keys/issue/", {"customer": "Visible", "days": "7"})
        self.assertContains(self.client.get("/"), "Visible")
        self.client.force_login(self.owner)
        self.assertContains(self.client.get("/"), "Visible")
        self.assertEqual(self.client.post("/accounts/", {"action": "disable", "username": "superadmin"}).status_code, 404)
        self.client.post("/accounts/", {"action": "create", "username": "new_agent", "is_superuser": "1"})
        self.assertFalse(User.objects.get(username="new_agent").is_superuser)

    def test_account_disable_and_reset(self):
        self.admin.set_password(self.password)
        self.admin.save()
        agent = Client()
        agent.force_login(self.admin)
        for act in ["disable", "enable"]:
            self.client.post("/accounts/", {"username": "admin", "action": act})
        self.assertEqual(agent.get("/").status_code, 302)
        self.assertFalse(agent.login(username="admin", password=self.password))
        r = self.client.post("/accounts/", {"username": "admin", "action": "invite"}, follow=True)
        token = r.context["value"].split("#")[-1]
        self.assertEqual(agent.post("/setup/admin/", dict(self.setup_data, token=token)).status_code, 302)
        self.assertTrue(agent.login(username="admin", password=self.password))
        self.client.post("/accounts/", {"username": "admin", "action": "reset"})
        self.assertEqual(agent.get("/").status_code, 302)

    def test_request_guards(self):
        agent = Client(enforce_csrf_checks=True)
        agent.force_login(self.admin)
        self.assertEqual(agent.post("/keys/issue/", {"customer": "x", "days": 1}).status_code, 403)
        self.assertEqual(self.client.get("/keys/issue/").status_code, 405)
        self.assertEqual(self.client.get("/", HTTP_HOST="foreign.invalid").status_code, 400)
        self.assertEqual(self.client.get("/api/v1/activate/").status_code, 405)
        self.assertEqual(self.client.post("/api/v1/activate/", {}).status_code, 400)
        self.assertEqual(self.client.get("/signing.pem").status_code, 404)
        for field in ("customer", "days"):
            self.client.post("/keys/issue/", {"customer":"x", "days":"1", field:""})
        self.assertFalse(License.objects.exists())

    def post(self, code, device="device-id-123456789", op="activate"):
        return self.client.post(f"/api/v1/{op}/", dict(key=code, device=device, nonce="nonce-1234567890"),
                                content_type="application/json").json()

    def test_signed_activation(self):
        code = service.issue(self.admin, "ONE", 7)
        self.assertEqual(self.post(code, op="verify")["error"], "activation_required")
        r = self.post(code)
        public = serialization.load_pem_public_key(self.client.get("/api/v1/public-key/").content)
        scheme = padding.PSS(mgf=padding.MGF1(hashes.SHA256()), salt_length=32)
        payload, sig = [base64.urlsafe_b64decode(r[k] + "==") for k in ["payload", "signature"]]
        public.verify(sig, payload, scheme, hashes.SHA256())
        with self.assertRaises(InvalidSignature):
            public.verify(sig, payload + b"x", scheme, hashes.SHA256())
        data = json.loads(payload)
        self.assertEqual(data["exp"] - data["iat"], 86400)
        self.assertEqual(data["license_exp"] - data["iat"], 7 * 86400)
        self.assertEqual(data["nonce"], "nonce-1234567890")
        self.assertTrue(self.post(code, op="verify")["ok"])
        self.assertTrue(self.post(code)["ok"])
        self.assertEqual(Event.objects.filter(actor=None).count(), 1)
        self.assertEqual(self.post(code, "second-machine-222")["error"], "wrong_device")
        self.assertEqual(self.post(code, "bad")["error"], "bad_request")
        self.assertNotIn("device-id", License.objects.get().machine)

    def test_lock_reset_extend_and_expiry(self):
        code = service.issue(self.admin, "TWO", 1)
        self.post(code)
        lic = License.objects.get()
        path = f"/keys/{lic.pk}/"
        self.client.post(path, {"action": "lock"})
        self.assertEqual(self.post(code, op="verify")["error"], "locked")
        self.client.post(path, {"action": "unlock"})
        self.client.post(path, {"action": "reset"})
        self.assertEqual(self.post(code, op="verify")["error"], "activation_required")
        self.assertTrue(self.post(code, "second-machine-222")["ok"])
        self.assertEqual(License.objects.get().expires, lic.expires)
        future = lic.expires + timedelta(days=1)
        with patch("django.utils.timezone.now", return_value=future):
            self.assertEqual(self.post(code)["error"], "expired")
            # The original eight-hour login session expired along with the license.
            self.assertIn("/login/", self.client.post(path, {"action": "extend", "days": "30"}).url)
            self.client.force_login(self.owner)
            self.assertEqual(self.client.post(path, {"action": "extend", "days": "30"}).url, "/")
            self.assertEqual(License.objects.get().expires, future + timedelta(days=30))
            self.assertTrue(self.post(code, "second-machine-222")["ok"])

    def test_lifetime(self):
        code = service.issue(self.owner, "THREE", 0)
        self.assertTrue(self.post(code)["ok"])
        self.assertIsNone(License.objects.get().expires)
        self.assertEqual(self.post("BCR" + "-AAAAA"*5)["error"], "invalid")
