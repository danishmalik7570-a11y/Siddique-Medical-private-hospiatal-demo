"""
Shared utility helpers for IP extraction, Pakistani formatting, and upload checks.
"""

from decimal import Decimal
from pathlib import Path
from typing import Iterable, Optional
from django.core.exceptions import ValidationError


def get_client_ip(request) -> Optional[str]:
    """Extract the client's IPv4/IPv6 address respecting proxy headers."""
    if request is None:
        return None
    x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if x_forwarded_for:
        return x_forwarded_for.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def format_pkr(amount: Decimal | int | float) -> str:
    """Format currency amounts in Pakistani Rupees (PKR)."""
    value = Decimal(str(amount or 0))
    return f"PKR {value:,.2f}"


def format_date_pk(dt) -> str:
    """Format date/datetime in DD-MM-YYYY format."""
    if dt is None:
        return ""
    return dt.strftime("%d-%m-%Y")


def validate_file_upload(
    file_obj,
    allowed_extensions: Iterable[str] = (".jpg", ".jpeg", ".png", ".pdf"),
    max_size_mb: int = 5,
) -> None:
    """Validate uploaded file extension and size limit."""
    if not file_obj:
        return
    ext = Path(file_obj.name).suffix.lower()
    allowed = {e.lower() for e in allowed_extensions}
    if ext not in allowed:
        raise ValidationError(
            f"Unsupported file extension '{ext}'. Allowed: {', '.join(sorted(allowed))}."
        )
    max_bytes = max_size_mb * 1024 * 1024
    if file_obj.size > max_bytes:
        raise ValidationError(f"File exceeds maximum allowed size of {max_size_mb} MB.")

