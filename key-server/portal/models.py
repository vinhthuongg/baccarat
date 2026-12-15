from django.contrib.auth.models import User
from django.db import models
from django.utils import timezone


class Invitation(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    digest = models.CharField(max_length=64, unique=True)
    expires = models.DateTimeField()


class License(models.Model):
    issuer = models.ForeignKey(User, on_delete=models.PROTECT)
    customer = models.CharField(max_length=80)
    digest = models.CharField(max_length=64, unique=True)
    suffix = models.CharField(max_length=5, db_index=True)
    days = models.PositiveIntegerField()  # 0 = perpetual
    created = models.DateTimeField(default=timezone.now)
    activated = models.DateTimeField(null=True)
    expires = models.DateTimeField(null=True)
    machine = models.CharField(max_length=64, blank=True)
    last_seen = models.DateTimeField(null=True)
    suspended = models.BooleanField(default=False)

    @property
    def status(self):
        if self.suspended:
            return "locked"
        if self.expires and self.expires <= timezone.now():
            return "expired"
        if not self.activated:
            return "new"
        return "active"

    @property
    def label(self):
        return {"new": "Chưa kích hoạt", "active": "Còn hạn",
                "expired": "Hết hạn", "locked": "Đã khóa"}[self.status]

    @property
    def term(self):
        return f"{self.days} ngày" if self.days else "Vĩnh viễn"


class Event(models.Model):
    at = models.DateTimeField(default=timezone.now)
    actor = models.ForeignKey(User, on_delete=models.PROTECT, null=True)
    license = models.ForeignKey(License, on_delete=models.PROTECT, null=True)
    action = models.CharField(max_length=160)
