import json
import secrets
import re
from datetime import timedelta

from django.conf import settings
from django.contrib import messages
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth.decorators import login_required
from django.contrib.auth.forms import PasswordChangeForm, SetPasswordForm
from django.contrib.auth.models import User
from django.core.cache import cache
from django.core.exceptions import PermissionDenied
from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.utils.cache import add_never_cache_headers
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST, require_http_methods

from . import service
from .models import Event, Invitation, License


def headers(get_response):
    def middleware(request):
        response = get_response(request)
        add_never_cache_headers(response)
        response["Content-Security-Policy"] = (
            "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; "
            "form-action 'self'; object-src 'none'"
        )
        return response
    return middleware


def limited(request, group, limit, interval=60):
    key = service.digest(group, request.META.get("REMOTE_ADDR", ""))
    if cache.add(key, 1, interval):
        return False
    try:
        return cache.incr(key) > limit
    except ValueError:
        return False


def owner_pending():
    owner = User.objects.filter(is_superuser=True).first()
    return owner and not owner.has_usable_password()


@require_http_methods(["GET", "POST"])
def sign_in(request):
    if request.user.is_authenticated:
        return redirect("/")
    if owner_pending():
        return redirect("/setup/superadmin/")
    error = ""
    if request.method == "POST":
        name = request.POST.get("username", "").lower().strip()
        if limited(request, "login", 12):
            error = "Đã thử quá nhiều lần. Vui lòng chờ một phút."
        else:
            user = authenticate(request, username=name[:32], password=request.POST.get("password", ""))
            if user and user.is_staff:
                login(request, user)
                Event.objects.create(actor=user, action="Đăng nhập")
                return redirect("/")
            error = "Tên đăng nhập hoặc mật khẩu không đúng, hoặc tài khoản đã bị khóa."
    return render(request, "auth.html", {"title": "Đăng nhập", "error": error, "auth_page": True})


@require_POST
def sign_out(request):
    logout(request)
    return redirect("/login/")


@require_http_methods(["GET", "POST"])
def setup(request, name):
    error = ""
    if request.method == "POST":
        if limited(request, "setup", 12):
            error = "Vui lòng chờ một phút trước khi thử lại."
        else:
            with transaction.atomic():
                invitation = Invitation.objects.select_for_update().select_related("user").filter(
                    user__username=name, user__is_active=True, expires__gt=timezone.now(),
                    digest=service.digest("invite", request.POST.get("token", "").strip())
                ).first()
                if not invitation or invitation.user.has_usable_password():
                    error = "Mã không hợp lệ hoặc đã hết hạn. Hãy yêu cầu mã mới."
                else:
                    user = invitation.user
                    form = SetPasswordForm(user, request.POST)
                    if form.is_valid():
                        form.save()
                        invitation.delete()
                        Event.objects.create(actor=user, action="Đặt mật khẩu")
                        if user.is_superuser:
                            (settings.DATA / "setup.txt").unlink(missing_ok=True)
                        logout(request)
                        messages.success(request, f"Đã đặt mật khẩu. Đăng nhập bằng tài khoản {name}.")
                        return redirect("/login/")
                    error = next(iter(form.errors.values()))[0]
    return render(request, "auth.html", {"title": "Đặt mật khẩu", "name": name, "error": error,
                                         "auth_page": True, "local": not settings.DOMAIN})


@login_required
@require_http_methods(["GET", "POST"])
def password(request):
    error = ""
    if request.method == "POST":
        form = PasswordChangeForm(request.user, request.POST)
        if limited(request, "password", 10):
            error = "Vui lòng chờ một phút trước khi thử lại."
        elif form.is_valid():
            user = form.save()
            update_session_auth_hash(request, user)
            Event.objects.create(actor=user, action="Đổi mật khẩu")
            messages.success(request, "Đã đổi mật khẩu.")
            return redirect("/")
        else:
            error = next(iter(form.errors.values()))[0]
    return render(request, "auth.html", {"title": "Đổi mật khẩu", "change": True, "error": error, "auth_page": True})


def visible(user):
    if not user.is_staff:
        raise PermissionDenied
    base = License.objects.select_related("issuer")
    return base if user.is_superuser else base.filter(issuer=user)


@login_required
@require_GET
def dashboard(request):
    base = visible(request.user)
    now = timezone.now()
    unlocked = Q(suspended=False)
    filters = {
        "new": unlocked & Q(activated__isnull=True),
        "active": unlocked & Q(activated__isnull=False) & (Q(expires__isnull=True) | Q(expires__gt=now)),
        "expired": unlocked & Q(expires__lte=now),
        "locked": Q(suspended=True),
    }
    counts = base.aggregate(total=Count("id"), **{k: Count("id", filter=v) for k, v in filters.items()})
    state = request.GET.get("state", "")
    if state in filters:
        base = base.filter(filters[state])
    else:
        state = ""
    query = request.GET.get("q", "").strip()[:80]
    if query:
        base = base.filter(Q(customer__icontains=query) | Q(suffix__icontains=query) |
                           Q(issuer__username__icontains=query))
    page = Paginator(base.order_by("-id"), 15).get_page(request.GET.get("page"))
    return render(request, "dashboard.html", {
        "title": "Quản lý key", "tab": "keys", "counts": counts, "page": page,
        "q": query, "state": state, "terms": service.TERMS,
        "pending": request.user.is_superuser and User.objects.filter(
            username="admin", is_active=True, password__startswith="!").exists(),
    })


@login_required
@require_POST
def create_key(request):
    if not request.user.is_staff:
        raise PermissionDenied
    customer = request.POST.get("customer", "").strip()
    term = request.POST.get("days", "")
    if not 1 <= len(customer) <= 80 or term not in {str(d) for d in service.TERMS}:
        messages.error(request, "Nhập tên khách hàng và chọn thời hạn hợp lệ.")
        return redirect("/")
    code = service.issue(request.user, customer, int(term))
    return show_once(request, {"title": "Đã cấp key", "value": code, "customer": customer})


def show_once(request, payload):
    # Keep one-use secrets out of SQL sessions, URLs and access logs.
    token = secrets.token_hex(16)
    cache.set(service.digest("result", request.session.session_key + token), payload, 300)
    return redirect("/result/" + token + "/")


@login_required
@require_GET
def result(request, token):
    name = service.digest("result", request.session.session_key + token)
    payload = cache.get(name)
    if not payload or not cache.delete(name):
        return redirect("/")
    return render(request, "result.html", payload)


@login_required
@require_POST
@transaction.atomic
def manage_key(request, pk):
    lic = get_object_or_404(visible(request.user).select_for_update(), pk=pk)
    days = request.POST.get("days", "")
    days = int(days) if days in {str(d) for d in service.TERMS} else None
    result = service.change(lic, request.POST.get("action"), days)
    if result:
        Event.objects.create(license=lic, actor=request.user, action=result)
        messages.success(request, f"{result} · {lic.customer} · {lic.suffix}")
    else:
        messages.error(request, "Thao tác không phù hợp với trạng thái hiện tại của key.")
    return redirect("/")


@login_required
@require_http_methods(["GET", "POST"])
def accounts(request):
    if not request.user.is_superuser:
        raise PermissionDenied
    if request.method == "POST":
        with transaction.atomic():
            action = request.POST.get("action")
            if action == "create":
                name = request.POST.get("username", "").strip().lower()
                if not re.fullmatch(r"[a-z][a-z0-9_-]{2,31}", name) or User.objects.filter(username=name).exists():
                    messages.error(request, "Tên tài khoản không hợp lệ hoặc đã được sử dụng.")
                    return redirect("/accounts/")
                member = User.objects.create_user(name, is_staff=True)
                Event.objects.create(actor=request.user, action="Thêm quản trị viên · " + name)
            else:
                member = get_object_or_404(User.objects.select_for_update(), is_superuser=False,
                                           username=request.POST.get("username"))
            if action in ("create", "invite", "reset") and member.is_active:
                if action == "invite" and member.has_usable_password():
                    return HttpResponse(status=400)
                if action == "reset":
                    member.set_unusable_password()
                    member.save(update_fields=["password"])
                token = service.invite(member)
                Event.objects.create(actor=request.user, action="Cấp liên kết đặt mật khẩu · " + member.username)
                link = request.build_absolute_uri("/setup/" + member.username + "/") + "#" + token
                return show_once(request, {"title": "Liên kết đặt mật khẩu", "local": not settings.DOMAIN,
                              "value": link, "member": member.username})
            if action not in ("disable", "enable") or (action == "disable") != member.is_active:
                return HttpResponse(status=400)
            member.is_active = action == "enable"
            if not member.is_active:
                Invitation.objects.filter(user=member).delete()
                # Invalidate existing sessions even after a later re-enable.
                member.set_unusable_password()
            member.save()
            result = ("Mở khóa" if member.is_active else "Khóa") + " tài khoản · " + member.username
            Event.objects.create(actor=request.user, action=result)
            messages.success(request, result)
            return redirect("/accounts/")
    return render(request, "accounts.html", {"title": "Tài khoản", "tab": "accounts",
                  "members": User.objects.order_by("-is_superuser", "id").annotate(total=Count("license"))})


@login_required
@require_GET
def activity(request):
    events = Event.objects.select_related("actor", "license").order_by("-id")
    if not request.user.is_superuser:
        events = events.filter(Q(actor=request.user) | Q(actor=None, license__issuer=request.user))
    return render(request, "activity.html", {"title": "Nhật ký", "tab": "activity",
                  "page": Paginator(events, 25).get_page(request.GET.get("page"))})


@csrf_exempt
@require_POST
def validate(request, activate):
    def fail(reason, status=400):
        return JsonResponse({"ok": False, "error": reason}, status=status)

    if limited(request, "api", 600):
        return fail("rate_limited", 429)
    if request.content_type != "application/json" or len(request.body) > 1024:
        return fail("bad_request")
    try:
        body = json.loads(request.body.decode("utf-8"))
        if not isinstance(body, dict) or set(body) != {"key", "device", "nonce"}:
            return fail("bad_request")
        code, machine, nonce = body["key"].strip().upper(), body["device"], body["nonce"]
        if not re.fullmatch(r"BCR(?:-[A-Z2-9]{5}){5}", code) or not all(
                re.fullmatch(r"[a-zA-Z0-9_-]{16,128}", part) for part in (machine, nonce)):
            return fail("bad_request")
    except (ValueError, AttributeError, TypeError, RecursionError):
        return fail("bad_request")
    result = service.check(code, machine, nonce, activate)
    if isinstance(result, str):
        return fail(result, 403)
    return JsonResponse(result)


@require_GET
def public_key(request):
    return HttpResponse((settings.DATA / "public.pem").read_bytes(), content_type="text/plain")


@require_GET
def ready(request):
    challenge = request.GET.get("c", "")
    if settings.DOMAIN or not re.fullmatch("[0-9a-f]{32}", challenge):
        return HttpResponse(status=404)
    return HttpResponse(service.digest("ready", challenge), content_type="text/plain")
