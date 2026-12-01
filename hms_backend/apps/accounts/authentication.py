"""
JWT authentication backend supporting Super Admin role-impersonation preview.
"""

from rest_framework_simplejwt.authentication import JWTAuthentication
from apps.accounts.models import Role


class ImpersonatingJWTAuthentication(JWTAuthentication):
    """
    Extends SimpleJWT authentication to resolve an optional `impersonated_role_id`
    token claim when the authenticated user is a Super Admin.
    """

    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None

        user, validated_token = result
        request.impersonated_role = None

        impersonated_role_id = validated_token.get("impersonated_role_id")
        if impersonated_role_id and user.is_super_admin_user:
            role = Role.objects.filter(
                id=impersonated_role_id,
                is_active=True,
            ).first()
            if role is not None:
                request.impersonated_role = role

        return user, validated_token

