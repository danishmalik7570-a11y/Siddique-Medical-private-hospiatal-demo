"""
Core domain services (health diagnostics and sequence generation).
"""

from django.conf import settings
from django.core.cache import cache
from django.db import connection
from django.utils import timezone


class HealthCheckService:
    """Checks database and cache connectivity for system monitoring."""

    @staticmethod
    def check() -> dict:
        db_ok = False
        cache_ok = False

        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                db_ok = True
        except Exception:
            db_ok = False

        try:
            cache.set("smh_health_ping", "ok", timeout=10)
            cache_ok = cache.get("smh_health_ping") == "ok"
        except Exception:
            cache_ok = False

        return {
            "status": "healthy" if (db_ok and cache_ok) else "degraded",
            "hospital": settings.HOSPITAL_NAME,
            "hospital_code": settings.HOSPITAL_CODE,
            "currency": settings.DEFAULT_CURRENCY,
            "timezone": settings.TIME_ZONE,
            "server_time": timezone.localtime().strftime("%d-%m-%Y %H:%M:%S"),
            "services": {
                "database": "up" if db_ok else "down",
                "cache": "up" if cache_ok else "down",
            },
        }

