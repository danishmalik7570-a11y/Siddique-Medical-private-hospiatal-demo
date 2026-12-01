"""
Thread-local request context middleware for populating created_by / updated_by
and capturing client IP metadata for audit logs.
"""

from threading import local
from typing import Optional

_thread_locals = local()


def get_current_user():
    """Return the authenticated user bound to the current thread, or None."""
    user = getattr(_thread_locals, "user", None)
    if user is not None and getattr(user, "is_authenticated", False):
        return user
    return None


def get_current_ip() -> Optional[str]:
    """Return the client IP address bound to the current thread, or None."""
    return getattr(_thread_locals, "ip_address", None)


def set_current_context(user=None, ip_address: Optional[str] = None) -> None:
    _thread_locals.user = user
    _thread_locals.ip_address = ip_address


def clear_current_context() -> None:
    _thread_locals.user = None
    _thread_locals.ip_address = None


class AuditContextMiddleware:
    """Captures request.user and client IP into thread-local storage per request."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        from apps.core.utils import get_client_ip

        set_current_context(
            user=getattr(request, "user", None),
            ip_address=get_client_ip(request),
        )
        try:
            response = self.get_response(request)
        finally:
            clear_current_context()
        return response

