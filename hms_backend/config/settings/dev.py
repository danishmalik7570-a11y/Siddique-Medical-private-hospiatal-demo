"""
Development settings for Siddique Medical Hospital HMS.
Defaults to SQLite3 (db.sqlite3) and local in-memory cache/channels for fast
zero-dependency startup. Set USE_SQLITE=False and USE_LOCAL_MEMORY=False
(automatically set in Docker Compose) to use PostgreSQL and Redis.
"""

import importlib.util
from .base import *  # noqa: F401, F403

DEBUG = True

if importlib.util.find_spec("argon2") is None:
    PASSWORD_HASHERS = [
        "django.contrib.auth.hashers.PBKDF2PasswordHasher",
        "django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher",
    ]

if env.bool("USE_SQLITE", default=True):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

if env.bool("USE_LOCAL_MEMORY", default=True):
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "smh-dev-cache",
        }
    }
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels.layers.InMemoryChannelLayer",
        }
    }

CORS_ALLOW_ALL_ORIGINS = env.bool("CORS_ALLOW_ALL_ORIGINS", default=True)
