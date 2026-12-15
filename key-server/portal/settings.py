import os
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
DATA = Path(os.environ["KEY_HOME"]).resolve()
SECRET_KEY = (DATA / "secret").read_text(encoding="ascii").strip()
if len(SECRET_KEY) < 60:
    raise RuntimeError("Khóa máy chủ không hợp lệ.")
DOMAIN = os.environ.get("KEY_DOMAIN", "")
ALLOWED_HOSTS = [DOMAIN] if DOMAIN else ["127.0.0.1"]

INSTALLED_APPS = [
    "django.contrib.auth", "django.contrib.contenttypes", "django.contrib.sessions",
    "django.contrib.messages", "portal",
]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware", "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware", "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware", "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware", "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "portal.views.headers",
]
ROOT_URLCONF = "portal.urls"
TEMPLATES = [{
    "BACKEND": "django.template.backends.django.DjangoTemplates",
    "APP_DIRS": True,
    "OPTIONS": {"context_processors": [
        "django.template.context_processors.request",
        "django.contrib.auth.context_processors.auth",
        "django.contrib.messages.context_processors.messages",
    ]},
}]
WHITENOISE_ROOT = BASE / "public"
WHITENOISE_MAX_AGE = 0
DATABASES = {"default": {
    "ENGINE": "django.db.backends.sqlite3",
    "NAME": DATA / "keys.sqlite3",
    "OPTIONS": {"transaction_mode": "IMMEDIATE", "timeout": 10},
}}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
LANGUAGE_CODE = "vi"
TIME_ZONE = "Asia/Ho_Chi_Minh"
USE_TZ = True
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation." + name, "OPTIONS": options}
    for name, options in [
        ("UserAttributeSimilarityValidator", {}),
        ("MinimumLengthValidator", {"min_length": 15}),
        ("CommonPasswordValidator", {}),
        ("NumericPasswordValidator", {}),
    ]
]
LOGIN_URL = "/login/"
SESSION_COOKIE_NAME = "bcr_key_session"
CSRF_COOKIE_NAME = "bcr_key_csrf"
SESSION_COOKIE_AGE = 8 * 3600
SESSION_COOKIE_HTTPONLY = CSRF_COOKIE_HTTPONLY = True
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = bool(DOMAIN)
SESSION_COOKIE_SAMESITE = CSRF_COOKIE_SAMESITE = "Strict"
SECURE_REFERRER_POLICY = "same-origin"
SECURE_SSL_REDIRECT = bool(DOMAIN)
SECURE_HSTS_SECONDS = 3600 if DOMAIN else 0
if DOMAIN:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
DATA_UPLOAD_MAX_MEMORY_SIZE = 16384
DATA_UPLOAD_MAX_NUMBER_FIELDS = 16
MESSAGE_STORAGE = "django.contrib.messages.storage.session.SessionStorage"
