from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from apps.core.mixins import StandardResponseMixin
from apps.core.serializers import HealthStatusSerializer
from apps.core.services import HealthCheckService


class HealthCheckView(StandardResponseMixin, APIView):
    """Public health check endpoint for Docker/Nginx and dashboard monitoring."""

    permission_classes = [AllowAny]
    serializer_class = HealthStatusSerializer

    def get(self, request):
        health_data = HealthCheckService.check()
        return self.success_response(
            data=health_data,
            message="System health check completed.",
        )

