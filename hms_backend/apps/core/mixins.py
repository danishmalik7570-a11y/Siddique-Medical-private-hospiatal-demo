"""
Reusable ViewSet mixins for standard response formatting and audit attribution.
"""

from rest_framework import status
from rest_framework.response import Response


class StandardResponseMixin:
    """Helper methods for returning uniform enveloped responses from views."""

    def success_response(
        self,
        data=None,
        message: str = "OK",
        status_code: int = status.HTTP_200_OK,
    ) -> Response:
        return Response(
            {
                "success": True,
                "message": message,
                "data": data,
                "errors": None,
            },
            status=status_code,
        )

    def error_response(
        self,
        message: str = "Request failed.",
        errors=None,
        status_code: int = status.HTTP_400_BAD_REQUEST,
    ) -> Response:
        return Response(
            {
                "success": False,
                "message": message,
                "data": None,
                "errors": errors,
            },
            status=status_code,
        )


class AuditUserViewSetMixin:
    """Automatically binds created_by / updated_by during serializer.save()."""

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user, updated_by=self.request.user)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)

