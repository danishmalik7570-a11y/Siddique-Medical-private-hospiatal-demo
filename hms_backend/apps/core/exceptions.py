"""
Centralized exception handling returning the standard API error envelope.
"""

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from rest_framework.views import exception_handler


class BusinessRuleError(APIException):
    """Raised by domain services when a business rule is violated."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "A business rule prevented this operation."
    default_code = "business_rule_error"


def standard_exception_handler(exc, context):
    """Convert DRF and Django validation errors into the standard envelope."""
    if isinstance(exc, DjangoValidationError):
        detail = exc.message_dict if hasattr(exc, "message_dict") else exc.messages
        return Response(
            {
                "success": False,
                "message": "Validation failed.",
                "data": None,
                "errors": detail,
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    response = exception_handler(exc, context)
    if response is None:
        return None

    data = response.data
    message = "Request failed."
    if isinstance(data, dict) and "detail" in data:
        message = str(data["detail"])
    elif isinstance(data, list) and data:
        message = str(data[0])

    response.data = {
        "success": False,
        "message": message,
        "data": None,
        "errors": data,
    }
    return response

