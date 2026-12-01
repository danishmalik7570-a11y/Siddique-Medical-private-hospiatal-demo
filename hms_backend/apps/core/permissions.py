"""
Dynamic RBAC DRF Permission classes used across all HMS modules.
"""

from rest_framework.permissions import BasePermission


class IsSuperAdmin(BasePermission):
    """Allows access only to active Super Admin users (not impersonating)."""

    message = "Only a Super Admin can perform this action."

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not user.is_authenticated or not user.is_active:
            return False
        if getattr(request, "impersonated_role", None) is not None:
            return False
        return bool(user.is_superuser or (user.role and user.role.is_super_admin))


class HasModulePermission(BasePermission):
    """
    Enforces Role -> Permission(module, action) checks on APIView / ViewSets.

    Views define:
        permission_module = "patients"
        permission_action_map = {
            "list": "view",
            "retrieve": "view",
            "create": "create",
            "update": "edit",
            "partial_update": "edit",
            "destroy": "delete",
            "print_pdf": "print",
            "approve": "approve",
            "export": "export",
        }
    """

    DEFAULT_METHOD_ACTION_MAP = {
        "GET": "view",
        "HEAD": "view",
        "OPTIONS": "view",
        "POST": "create",
        "PUT": "edit",
        "PATCH": "edit",
        "DELETE": "delete",
    }

    DEFAULT_VIEWSET_ACTION_MAP = {
        "list": "view",
        "retrieve": "view",
        "create": "create",
        "update": "edit",
        "partial_update": "edit",
        "destroy": "delete",
    }

    message = "You do not have permission to perform this action."

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not user.is_authenticated or not user.is_active:
            return False

        module = getattr(view, "permission_module", None)
        if not module:
            return True

        # Determine required action
        action_map = {
            **self.DEFAULT_VIEWSET_ACTION_MAP,
            **getattr(view, "permission_action_map", {}),
        }
        view_action = getattr(view, "action", None)
        if view_action and view_action in action_map:
            required_action = action_map[view_action]
        elif hasattr(view, "permission_action"):
            required_action = getattr(view, "permission_action")
        else:
            required_action = self.DEFAULT_METHOD_ACTION_MAP.get(request.method, "view")

        # Check effective role (supports Super Admin role-impersonation view)
        impersonated_role = getattr(request, "impersonated_role", None)
        if impersonated_role is not None:
            return impersonated_role.has_module_permission(module, required_action)

        return user.has_module_permission(module, required_action)

