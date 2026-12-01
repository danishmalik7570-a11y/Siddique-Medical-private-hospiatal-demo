"""
Production settings for Siddique Medical Hospital HMS (LAN / HTTPS / Vercel deployment).
"""

import os
from urllib.parse import parse_qs, unquote, urlparse

from .base import *  # noqa: F401, F403

DEBUG = False

# Allow .vercel.app domains automatically when running on Vercel or when ALLOWED_HOSTS is not overridden
_allowed_hosts = list(ALLOWED_HOSTS)  # noqa: F405
if os.environ.get("VERCEL") or ".vercel.app" not in _allowed_hosts:
    if ".vercel.app" not in _allowed_hosts:
        _allowed_hosts.append(".vercel.app")
_vercel_url = os.environ.get("VERCEL_URL", "").strip()
if _vercel_url and _vercel_url not in _allowed_hosts:
    _allowed_hosts.append(_vercel_url)
ALLOWED_HOSTS = _allowed_hosts

# Automatically trust Vercel deployment origins for CORS & CSRF
if _vercel_url:
    _vercel_origin = f"https://{_vercel_url}"
    if _vercel_origin not in CORS_ALLOWED_ORIGINS:  # noqa: F405
        CORS_ALLOWED_ORIGINS.append(_vercel_origin)  # noqa: F405
    if _vercel_origin not in CSRF_TRUSTED_ORIGINS:  # noqa: F405
        CSRF_TRUSTED_ORIGINS.append(_vercel_origin)  # noqa: F405

if "https://*.vercel.app" not in CSRF_TRUSTED_ORIGINS:  # noqa: F405
    CSRF_TRUSTED_ORIGINS.append("https://*.vercel.app")  # noqa: F405

# Database: support DATABASE_URL (Neon / Supabase / Vercel Postgres) with POSTGRES_* fallback
_database_url = os.environ.get("DATABASE_URL", "").strip()
if _database_url:
    _parsed = urlparse(_database_url)
    _query = parse_qs(_parsed.query)
    _db_options = {}
    if "sslmode" in _query and _query["sslmode"]:
        _db_options["sslmode"] = _query["sslmode"][0]
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": unquote(_parsed.path.lstrip("/")),
            "USER": unquote(_parsed.username or ""),
            "PASSWORD": unquote(_parsed.password or ""),
            "HOST": _parsed.hostname or "",
            "PORT": str(_parsed.port or 5432),
            "CONN_MAX_AGE": env.int("DB_CONN_MAX_AGE", default=0),  # noqa: F405
            **({"OPTIONS": _db_options} if _db_options else {}),
        }
    }
elif os.environ.get("VERCEL"):
    # Serverless functions should not hold idle DB connections unless using a pooler
    DATABASES["default"]["CONN_MAX_AGE"] = env.int("DB_CONN_MAX_AGE", default=0)  # noqa: F405

# Cache & Channels: fall back to LocMemCache when REDIS_URL is not configured or USE_LOCAL_MEMORY=True
_redis_url = os.environ.get("REDIS_URL", "").strip()
_use_local_memory = env.bool("USE_LOCAL_MEMORY", default=not bool(_redis_url))  # noqa: F405
if _use_local_memory:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "smh-prod-locmem",
        }
    }
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels.layers.InMemoryChannelLayer",
        }
    }

# Security hardening
SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=False)  # noqa: F405
SESSION_COOKIE_SECURE = env.bool("SESSION_COOKIE_SECURE", default=True)  # noqa: F405
CSRF_COOKIE_SECURE = env.bool("CSRF_COOKIE_SECURE", default=True)  # noqa: F405
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "SAMEORIGIN"
SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=31536000)  # noqa: F405
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

STORAGES = {
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
    },
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}
