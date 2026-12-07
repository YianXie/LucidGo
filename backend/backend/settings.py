import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent


# Load environment variables

load_dotenv()


ENVIRONMENT = os.getenv("ENVIRONMENT", "production")


# Project Settings

if ENVIRONMENT == "development":
    SECRET_KEY = os.environ.get(
        "SECRET_KEY", "django-insecure-dev-fallback-key-do-not-use-in-production"
    )
else:
    SECRET_KEY = os.environ.get("SECRET_KEY")  # type: ignore
    if not SECRET_KEY:
        raise RuntimeError(
            "SECRET_KEY environment variable must be set in non-development environments."
        )


if ENVIRONMENT == "development":
    DEBUG = True
else:
    DEBUG = False

ALLOWED_HOSTS = [
    "localhost",
    "127.0.0.1",
    "api.lucidgo.org",
    "lucidgo-backend.onrender.com",
]


# REST Framework Settings

REST_FRAMEWORK = {
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.AllowAny",
    ],
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    # Per-user (or per-IP when logged out) limits on the LucidTree proxy.
    # LucidTree exempts this backend from its own per-IP limit when
    # LUCIDTREE_SERVICE_KEY is set, so these are the limits users actually
    # get. Analyze All sends one /analyze/ request per position, and the
    # frontend waits and retries when it gets a 429.
    "DEFAULT_THROTTLE_RATES": {
        "analyze": os.getenv("ANALYZE_RATE", "600/min"),
        "winrate": os.getenv("WINRATE_RATE", "60/min"),
    },
    # Reverse proxies in front of this app (Render adds one). DRF takes the
    # client IP from that position in X-Forwarded-For rather than trusting
    # the whole header, which a client could fill with anything.
    "NUM_PROXIES": int(os.getenv("NUM_PROXIES", "1")),
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
}


# Installed Apps Settings

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework_simplejwt",
    "api",
    "auth",
    "corsheaders",
]

USE_X_FORWARDED_HOST = True

# Middleware Settings

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
]

STORAGES = {
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
    },
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}

ROOT_URLCONF = "backend.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "backend.wsgi.application"


# Database Settings

if ENVIRONMENT == "development":
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }
else:
    import dj_database_url

    DATABASE_URL = os.getenv("DATABASE_URL")
    if DATABASE_URL is None:
        raise RuntimeError("DATABASE_URL environment variable must be set")

    DATABASES = {
        "default": dj_database_url.parse(  # type: ignore
            DATABASE_URL,
            conn_max_age=600,
            conn_health_checks=True,
        )
    }


# Authentication Settings

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]


# Internationalization

LANGUAGE_CODE = "en-us"

TIME_ZONE = "Asia/Singapore"

USE_I18N = True

USE_TZ = True


# Static Files Settings

STATIC_URL = "/static/"

STATIC_ROOT = BASE_DIR / "staticfiles"

STATICFILES_DIRS = [
    BASE_DIR / "static",
]


# CORS/CSRF Settings

CORS_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://api.lucidgo.org",
    "https://www.lucidgo.org",
    "https://lucidgo-backend.onrender.com",
]

CORS_ALLOW_CREDENTIALS = True

# Let the frontend read how long to wait after a 429.
CORS_EXPOSE_HEADERS = ["Retry-After"]

CSRF_TRUSTED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://*.lucidgo.org",
    "https://lucidgo-backend.onrender.com",
]


# Security Settings

if ENVIRONMENT == "production":
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True


# File Upload Settings

FILE_UPLOAD_HANDLERS = [
    "django.core.files.uploadhandler.MemoryFileUploadHandler",
    "django.core.files.uploadhandler.TemporaryFileUploadHandler",
]

DATA_UPLOAD_MAX_MEMORY_SIZE = 1024 * 1024 * 10
FILE_UPLOAD_MAX_MEMORY_SIZE = 1024 * 1024 * 10

# API Settings

API_ENDPOINT = os.getenv("API_ENDPOINT")
if API_ENDPOINT is None:
    raise RuntimeError("API_ENDPOINT environment variable must be set")

API_TIMEOUT = int(os.getenv("API_TIMEOUT", "30"))  # in seconds

# Shared secret sent to LucidTree in X-LucidTree-Service-Key so it doesn't
# apply its per-IP rate limit to this backend. Must match LucidTree's
# LUCIDTREE_SERVICE_KEY. Empty: not sent.
LUCIDTREE_SERVICE_KEY = os.getenv("LUCIDTREE_SERVICE_KEY", "")
