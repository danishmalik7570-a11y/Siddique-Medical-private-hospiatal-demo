"""
DRF Serializers for Users, Roles, Permissions, Login, and Audit History.
"""

from rest_framework import serializers
from apps.accounts.models import LoginHistory, Permission, Role, User


class PermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permission
        fields = ["id", "module", "action", "description"]


class PermissionPairInputSerializer(serializers.Serializer):
    module = serializers.CharField(max_length=40)
    action = serializers.CharField(max_length=20)


class RoleSerializer(serializers.ModelSerializer):
    permissions_matrix = serializers.SerializerMethodField()
    user_count = serializers.SerializerMethodField()

    class Meta:
        model = Role
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "is_system",
            "is_super_admin",
            "is_active",
            "permissions_matrix",
            "user_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_system", "is_super_admin", "created_at", "updated_at"]

    def get_permissions_matrix(self, obj: Role) -> dict:
        return obj.get_permissions_matrix()

    def get_user_count(self, obj: Role) -> int:
        return obj.users.filter(is_deleted=False).count()


class RoleWriteSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=80)
    slug = serializers.SlugField(max_length=80, required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    is_active = serializers.BooleanField(required=False, default=True)
    permissions = PermissionPairInputSerializer(many=True, required=False)


class RolePermissionsSyncSerializer(serializers.Serializer):
    permissions = PermissionPairInputSerializer(many=True)


class RoleSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Role
        fields = ["id", "name", "slug", "is_super_admin"]


class UserSerializer(serializers.ModelSerializer):
    role_detail = RoleSummarySerializer(source="role", read_only=True)
    is_locked = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "full_name",
            "phone",
            "role",
            "role_detail",
            "is_active",
            "is_locked",
            "failed_login_attempts",
            "locked_until",
            "last_login",
            "must_change_password",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "failed_login_attempts",
            "locked_until",
            "last_login",
            "created_at",
            "updated_at",
        ]


class UserCreateSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=64)
    email = serializers.EmailField(required=False, allow_null=True, allow_blank=True)
    full_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=25, required=False, allow_blank=True, default="")
    role = serializers.PrimaryKeyRelatedField(queryset=Role.objects.filter(is_active=True))
    password = serializers.CharField(write_only=True, min_length=10)
    is_active = serializers.BooleanField(required=False, default=True)
    must_change_password = serializers.BooleanField(required=False, default=False)

    def validate_username(self, value: str) -> str:
        normalized = value.strip().lower()
        if User.all_objects.filter(username=normalized).exists():
            raise serializers.ValidationError("This username is already taken.")
        return normalized


class UserUpdateSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False, allow_null=True, allow_blank=True)
    full_name = serializers.CharField(max_length=150, required=False)
    phone = serializers.CharField(max_length=25, required=False, allow_blank=True)
    role = serializers.PrimaryKeyRelatedField(
        queryset=Role.objects.filter(is_active=True),
        required=False,
    )
    password = serializers.CharField(write_only=True, min_length=10, required=False)
    is_active = serializers.BooleanField(required=False)
    must_change_password = serializers.BooleanField(required=False)


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=64)
    password = serializers.CharField(write_only=True)


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField(required=False, allow_blank=True)


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=10)


class ImpersonateRoleSerializer(serializers.Serializer):
    role_id = serializers.UUIDField()


class LoginHistorySerializer(serializers.ModelSerializer):
    user_full_name = serializers.CharField(source="user.full_name", read_only=True)
    impersonated_role_name = serializers.CharField(
        source="impersonated_role.name", read_only=True
    )

    class Meta:
        model = LoginHistory
        fields = [
            "id",
            "user",
            "user_full_name",
            "attempted_username",
            "ip_address",
            "user_agent",
            "success",
            "failure_reason",
            "impersonated_role",
            "impersonated_role_name",
            "created_at",
        ]

