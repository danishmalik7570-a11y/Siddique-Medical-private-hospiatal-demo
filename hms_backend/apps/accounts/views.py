"""
API Views and ViewSets for Authentication, User Management, RBAC Roles, and Login Audit.
"""

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenRefreshView

from apps.accounts.models import LoginHistory, Permission, Role, User
from apps.accounts.serializers import (
    ChangePasswordSerializer,
    ImpersonateRoleSerializer,
    LoginHistorySerializer,
    LoginSerializer,
    LogoutSerializer,
    PermissionSerializer,
    RolePermissionsSyncSerializer,
    RoleSerializer,
    RoleWriteSerializer,
    UserCreateSerializer,
    UserSerializer,
    UserUpdateSerializer,
)
from apps.accounts.services import AuthService, RBACService, UserService
from apps.core.mixins import AuditUserViewSetMixin, StandardResponseMixin
from apps.core.permissions import HasModulePermission, IsSuperAdmin


class LoginView(StandardResponseMixin, APIView):
    """Authenticate hospital user and return JWT access/refresh tokens + RBAC profile."""

    permission_classes = [AllowAny]
    throttle_scope = "login"
    serializer_class = LoginSerializer

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = AuthService.authenticate_and_issue_tokens(
            username=serializer.validated_data["username"],
            password=serializer.validated_data["password"],
            request=request,
        )
        return self.success_response(
            data=result,
            message="Logged in successfully.",
        )


class TokenRefreshEnvelopeView(TokenRefreshView):
    """SimpleJWT token refresh endpoint wrapped by StandardJSONRenderer."""

    permission_classes = [AllowAny]


class LogoutView(StandardResponseMixin, APIView):
    """Blacklist the refresh token to terminate the user session."""

    permission_classes = [IsAuthenticated]
    serializer_class = LogoutSerializer

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        AuthService.logout(serializer.validated_data.get("refresh", ""))
        return self.success_response(message="Logged out successfully.")


class MeView(StandardResponseMixin, APIView):
    """Return the authenticated user's profile, effective role, and permissions matrix."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        impersonated_role = getattr(request, "impersonated_role", None)
        profile = AuthService.build_user_profile(
            request.user, impersonated_role=impersonated_role
        )
        return self.success_response(data=profile, message="Profile retrieved.")


class ChangePasswordView(StandardResponseMixin, APIView):
    """Allow an authenticated user to change their password."""

    permission_classes = [IsAuthenticated]
    serializer_class = ChangePasswordSerializer

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        AuthService.change_password(
            user=request.user,
            old_password=serializer.validated_data["old_password"],
            new_password=serializer.validated_data["new_password"],
        )
        return self.success_response(message="Password updated successfully.")


class ImpersonateRoleView(StandardResponseMixin, APIView):
    """Allow Super Admin to preview the HMS as any active role."""

    permission_classes = [IsAuthenticated, IsSuperAdmin]
    serializer_class = ImpersonateRoleSerializer

    def post(self, request):
        serializer = ImpersonateRoleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = AuthService.impersonate_role(
            user=request.user,
            role_id=str(serializer.validated_data["role_id"]),
            request=request,
        )
        return self.success_response(
            data=result,
            message=f"Now previewing role: {result['user']['effective_role']['name']}.",
        )


class StopImpersonationView(StandardResponseMixin, APIView):
    """Exit Super Admin role preview and restore full Super Admin JWT."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        result = AuthService.stop_impersonation(request.user)
        return self.success_response(
            data=result,
            message="Role impersonation ended. Super Admin view restored.",
        )


class PermissionListViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only catalog of all module/action permissions."""

    queryset = Permission.objects.all()
    serializer_class = PermissionSerializer
    permission_classes = [IsAuthenticated, HasModulePermission]
    permission_module = "admin"
    pagination_class = None


class RoleViewSet(StandardResponseMixin, AuditUserViewSetMixin, viewsets.ModelViewSet):
    """CRUD and permission-matrix synchronization for dynamic RBAC roles."""

    queryset = Role.objects.prefetch_related("permissions").all()
    permission_classes = [IsAuthenticated, HasModulePermission]
    permission_module = "admin"
    permission_action_map = {
        "matrix": "view",
        "sync_permissions": "edit",
    }
    search_fields = ["name", "slug", "description"]
    filterset_fields = ["is_active", "is_system"]
    ordering_fields = ["name", "created_at"]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return RoleWriteSerializer
        return RoleSerializer

    def create(self, request, *args, **kwargs):
        serializer = RoleWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        role = RBACService.create_role(
            name=data["name"],
            slug=data.get("slug", ""),
            description=data.get("description", ""),
            is_active=data.get("is_active", True),
            permission_pairs=data.get("permissions"),
            actor=request.user,
        )
        return self.success_response(
            data=RoleSerializer(role).data,
            message="Role created successfully.",
            status_code=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        role = self.get_object()
        serializer = RoleWriteSerializer(data=request.data, partial=kwargs.get("partial", False))
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if "name" in data:
            role.name = data["name"].strip()
        if "description" in data:
            role.description = data["description"]
        if "is_active" in data and not role.is_super_admin:
            role.is_active = data["is_active"]
        role.updated_by = request.user
        role.save()

        if "permissions" in data:
            RBACService.sync_role_permissions(role, data["permissions"])

        return self.success_response(
            data=RoleSerializer(role).data,
            message="Role updated successfully.",
        )

    def destroy(self, request, *args, **kwargs):
        role = self.get_object()
        RBACService.delete_role(role)
        return self.success_response(message="Role deleted successfully.")

    @action(detail=False, methods=["get"])
    def matrix(self, request):
        """Return module/action definitions alongside all roles and their permissions."""
        roles = RoleSerializer(self.get_queryset(), many=True).data
        return self.success_response(
            data={
                "metadata": RBACService.get_matrix_metadata(),
                "roles": roles,
            },
            message="Permission matrix retrieved.",
        )

    @action(detail=True, methods=["post"], url_path="sync-permissions")
    def sync_permissions(self, request, pk=None):
        role = self.get_object()
        serializer = RolePermissionsSyncSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        RBACService.sync_role_permissions(role, serializer.validated_data["permissions"])
        return self.success_response(
            data=RoleSerializer(role).data,
            message="Role permissions synchronized.",
        )


class UserViewSet(StandardResponseMixin, viewsets.ModelViewSet):
    """CRUD and security actions for hospital user accounts."""

    queryset = User.objects.select_related("role").all()
    permission_classes = [IsAuthenticated, HasModulePermission]
    permission_module = "admin"
    permission_action_map = {
        "unlock": "edit",
    }
    search_fields = ["username", "full_name", "email", "phone"]
    filterset_fields = ["is_active", "role"]
    ordering_fields = ["full_name", "username", "created_at"]

    def get_serializer_class(self):
        if self.action == "create":
            return UserCreateSerializer
        if self.action in ("update", "partial_update"):
            return UserUpdateSerializer
        return UserSerializer

    def create(self, request, *args, **kwargs):
        serializer = UserCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = UserService.create_user(serializer.validated_data, actor=request.user)
        return self.success_response(
            data=UserSerializer(user).data,
            message="User created successfully.",
            status_code=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        target_user = self.get_object()
        serializer = UserUpdateSerializer(
            data=request.data,
            partial=kwargs.get("partial", False),
        )
        serializer.is_valid(raise_exception=True)
        user = UserService.update_user(
            target_user, serializer.validated_data, actor=request.user
        )
        return self.success_response(
            data=UserSerializer(user).data,
            message="User updated successfully.",
        )

    def destroy(self, request, *args, **kwargs):
        target_user = self.get_object()
        UserService.soft_delete_user(target_user, actor=request.user)
        return self.success_response(message="User deactivated and archived.")

    @action(detail=True, methods=["post"])
    def unlock(self, request, pk=None):
        target_user = self.get_object()
        UserService.unlock_user(target_user, actor=request.user)
        return self.success_response(
            data=UserSerializer(target_user).data,
            message="User account unlocked.",
        )


class LoginHistoryViewSet(viewsets.ReadOnlyModelViewSet):
    """Super Admin audit viewer for login attempts and role impersonations."""

    queryset = LoginHistory.objects.select_related("user", "impersonated_role").all()
    serializer_class = LoginHistorySerializer
    permission_classes = [IsAuthenticated, IsSuperAdmin]
    search_fields = ["attempted_username", "ip_address", "failure_reason"]
    filterset_fields = ["success", "user"]
    ordering_fields = ["created_at"]

