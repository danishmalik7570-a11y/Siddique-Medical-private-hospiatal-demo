"""
Business logic services for authentication, RBAC management, and user lifecycle.
All non-trivial logic lives here rather than in views.
"""

from datetime import timedelta
from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import status
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.constants import ACTIONS, DEFAULT_ROLES, MODULES
from apps.accounts.models import LoginHistory, Permission, Role, User
from apps.core.exceptions import BusinessRuleError
from apps.core.utils import get_client_ip


class RBACService:
    """Manages Permissions, Roles, and seeding of default hospital RBAC."""

    @staticmethod
    @transaction.atomic
    def seed_permissions_and_roles() -> dict:
        """
        Idempotently ensure all (module, action) Permission records exist
        and seed the 10 default hospital roles.
        """
        created_perms = 0
        perm_map: dict[tuple[str, str], Permission] = {}

        for module_code, module_label in MODULES:
            for action_code, action_label in ACTIONS:
                perm, created = Permission.all_objects.get_or_create(
                    module=module_code,
                    action=action_code,
                    defaults={
                        "description": f"{action_label} access on {module_label}",
                        "is_deleted": False,
                    },
                )
                if perm.is_deleted:
                    perm.is_deleted = False
                    perm.save(update_fields=["is_deleted", "updated_at"])
                if created:
                    created_perms += 1
                perm_map[(module_code, action_code)] = perm

        created_roles = 0
        for role_def in DEFAULT_ROLES:
            role, created = Role.all_objects.get_or_create(
                slug=role_def["slug"],
                defaults={
                    "name": role_def["name"],
                    "description": role_def["description"],
                    "is_system": role_def["is_system"],
                    "is_super_admin": role_def["is_super_admin"],
                    "is_active": True,
                    "is_deleted": False,
                },
            )
            if role.is_deleted:
                role.is_deleted = False
                role.is_active = True
                role.save(update_fields=["is_deleted", "is_active", "updated_at"])

            if created:
                created_roles += 1
                desired_perms = []
                for mod_code, action_list in role_def["permissions"].items():
                    for act_code in action_list:
                        if (mod_code, act_code) in perm_map:
                            desired_perms.append(perm_map[(mod_code, act_code)])
                role.permissions.set(desired_perms)

        return {
            "permissions_total": len(perm_map),
            "permissions_created": created_perms,
            "roles_created": created_roles,
        }

    @staticmethod
    @transaction.atomic
    def create_role(
        *,
        name: str,
        description: str = "",
        slug: str = "",
        is_active: bool = True,
        permission_pairs: list[dict] | None = None,
        actor: User | None = None,
    ) -> Role:
        computed_slug = slugify(slug or name).replace("-", "_")
        if Role.all_objects.filter(slug=computed_slug).exists():
            raise BusinessRuleError(f"Role with slug '{computed_slug}' already exists.")
        if Role.all_objects.filter(name__iexact=name).exists():
            raise BusinessRuleError(f"Role with name '{name}' already exists.")

        role = Role(
            name=name.strip(),
            slug=computed_slug,
            description=description,
            is_system=False,
            is_super_admin=False,
            is_active=is_active,
            created_by=actor,
            updated_by=actor,
        )
        role.save()

        if permission_pairs is not None:
            RBACService.sync_role_permissions(role, permission_pairs)

        return role

    @staticmethod
    @transaction.atomic
    def sync_role_permissions(role: Role, permission_pairs: list[dict]) -> Role:
        """Replace a role's permissions from a list of {'module': ..., 'action': ...}."""
        if role.is_super_admin:
            # Super Admin always retains full permissions
            all_perms = Permission.objects.all()
            role.permissions.set(all_perms)
            return role

        perms_to_assign = []
        for item in permission_pairs:
            module = item.get("module")
            action = item.get("action")
            perm = Permission.objects.filter(module=module, action=action).first()
            if perm is None:
                raise BusinessRuleError(
                    f"Invalid permission '{module}:{action}'."
                )
            perms_to_assign.append(perm)

        role.permissions.set(perms_to_assign)
        return role

    @staticmethod
    @transaction.atomic
    def delete_role(role: Role) -> None:
        if role.is_super_admin or role.is_system:
            raise BusinessRuleError("System and Super Admin roles cannot be deleted.")
        if role.users.filter(is_deleted=False).exists():
            raise BusinessRuleError(
                "Cannot delete a role assigned to active users. Reassign users first."
            )
        role.delete()

    @staticmethod
    def get_matrix_metadata() -> dict:
        return {
            "modules": [{"code": code, "label": label} for code, label in MODULES],
            "actions": [{"code": code, "label": label} for code, label in ACTIONS],
        }


class AuthService:
    """Handles JWT authentication, lockout, login auditing, and role impersonation."""

    @staticmethod
    def build_user_profile(user: User, impersonated_role: Role | None = None) -> dict:
        effective_role = impersonated_role or user.role
        if impersonated_role is not None:
            effective_permissions = impersonated_role.get_permissions_matrix()
        elif user.is_superuser:
            from apps.accounts.constants import ACTION_CODES, MODULE_CODES

            effective_permissions = {m: list(ACTION_CODES) for m in MODULE_CODES}
        elif user.role:
            effective_permissions = user.role.get_permissions_matrix()
        else:
            effective_permissions = {}

        return {
            "id": str(user.id),
            "username": user.username,
            "email": user.email,
            "full_name": user.full_name,
            "phone": user.phone,
            "is_superuser": user.is_superuser,
            "is_super_admin": user.is_super_admin_user,
            "must_change_password": user.must_change_password,
            "role": (
                {
                    "id": str(user.role.id),
                    "name": user.role.name,
                    "slug": user.role.slug,
                    "is_super_admin": user.role.is_super_admin,
                }
                if user.role
                else None
            ),
            "effective_role": (
                {
                    "id": str(effective_role.id),
                    "name": effective_role.name,
                    "slug": effective_role.slug,
                    "is_super_admin": effective_role.is_super_admin,
                }
                if effective_role
                else None
            ),
            "is_impersonating": impersonated_role is not None,
            "permissions": effective_permissions,
        }

    @staticmethod
    def _record_login(
        *,
        user: User | None,
        username: str,
        request,
        success: bool,
        failure_reason: str = "",
        impersonated_role: Role | None = None,
    ) -> None:
        LoginHistory.objects.create(
            user=user,
            attempted_username=username,
            ip_address=get_client_ip(request),
            user_agent=(request.META.get("HTTP_USER_AGENT", "")[:500] if request else ""),
            success=success,
            failure_reason=failure_reason,
            impersonated_role=impersonated_role,
            created_by=user,
            updated_by=user,
        )

    @staticmethod
    def authenticate_and_issue_tokens(username: str, password: str, request=None) -> dict:
        normalized_username = (username or "").strip().lower()
        user = User.objects.select_related("role").filter(
            username=normalized_username
        ).first()

        if user is None:
            AuthService._record_login(
                user=None,
                username=normalized_username,
                request=request,
                success=False,
                failure_reason="Invalid credentials (unknown user).",
            )
            raise AuthenticationFailed("Invalid username or password.")

        if not user.is_active:
            AuthService._record_login(
                user=user,
                username=normalized_username,
                request=request,
                success=False,
                failure_reason="Account is deactivated.",
            )
            raise AuthenticationFailed(
                "This account is deactivated. Contact the Super Admin."
            )

        if user.is_locked:
            remaining_mins = max(
                1,
                int((user.locked_until - timezone.now()).total_seconds() // 60) + 1,
            )
            AuthService._record_login(
                user=user,
                username=normalized_username,
                request=request,
                success=False,
                failure_reason="Account locked due to failed attempts.",
            )
            raise AuthenticationFailed(
                f"Account temporarily locked. Try again in {remaining_mins} minute(s)."
            )

        if not user.check_password(password):
            user.failed_login_attempts += 1
            threshold = settings.ACCOUNT_LOCKOUT_THRESHOLD
            if user.failed_login_attempts >= threshold:
                user.locked_until = timezone.now() + timedelta(
                    minutes=settings.ACCOUNT_LOCKOUT_MINUTES
                )
            user.save(update_fields=["failed_login_attempts", "locked_until", "updated_at"])

            AuthService._record_login(
                user=user,
                username=normalized_username,
                request=request,
                success=False,
                failure_reason="Invalid password.",
            )
            if user.is_locked:
                raise AuthenticationFailed(
                    f"Too many failed attempts. Account locked for {settings.ACCOUNT_LOCKOUT_MINUTES} minutes."
                )
            raise AuthenticationFailed("Invalid username or password.")

        # Successful login: reset lockout counters
        user.failed_login_attempts = 0
        user.locked_until = None
        user.last_login = timezone.now()
        user.save(
            update_fields=[
                "failed_login_attempts",
                "locked_until",
                "last_login",
                "updated_at",
            ]
        )

        AuthService._record_login(
            user=user,
            username=normalized_username,
            request=request,
            success=True,
        )

        refresh = RefreshToken.for_user(user)
        return {
            "access": str(refresh.access_token),
            "refresh": str(refresh),
            "user": AuthService.build_user_profile(user),
        }

    @staticmethod
    def logout(refresh_token: str) -> None:
        if not refresh_token:
            return
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
        except TokenError as exc:
            raise BusinessRuleError("Invalid or expired refresh token.") from exc

    @staticmethod
    def impersonate_role(user: User, role_id: str, request=None) -> dict:
        if not user.is_super_admin_user:
            raise PermissionDenied("Only Super Admin can impersonate another role.")

        role = Role.objects.filter(id=role_id, is_active=True).first()
        if role is None:
            raise BusinessRuleError("Target role not found or inactive.")

        refresh = RefreshToken.for_user(user)
        refresh["impersonated_role_id"] = str(role.id)

        AuthService._record_login(
            user=user,
            username=user.username,
            request=request,
            success=True,
            failure_reason=f"Role impersonation view started: {role.name}",
            impersonated_role=role,
        )

        return {
            "access": str(refresh.access_token),
            "refresh": str(refresh),
            "user": AuthService.build_user_profile(user, impersonated_role=role),
        }

    @staticmethod
    def stop_impersonation(user: User) -> dict:
        if not user.is_super_admin_user:
            raise PermissionDenied("Only Super Admin can stop role impersonation.")
        refresh = RefreshToken.for_user(user)
        return {
            "access": str(refresh.access_token),
            "refresh": str(refresh),
            "user": AuthService.build_user_profile(user),
        }

    @staticmethod
    def change_password(user: User, old_password: str, new_password: str) -> None:
        if not user.check_password(old_password):
            raise BusinessRuleError("Current password is incorrect.")
        validate_password(new_password, user=user)
        user.set_password(new_password)
        user.last_password_change = timezone.now()
        user.must_change_password = False
        user.save(
            update_fields=[
                "password",
                "last_password_change",
                "must_change_password",
                "updated_at",
            ]
        )


class UserService:
    """Handles user creation, updates, unlock, and safe soft deletion."""

    @staticmethod
    @transaction.atomic
    def create_user(validated_data: dict, actor: User | None = None) -> User:
        password = validated_data.pop("password")
        username = validated_data["username"].strip().lower()
        email = validated_data.get("email") or None

        user = User(
            username=username,
            email=email,
            full_name=validated_data["full_name"],
            phone=validated_data.get("phone", ""),
            role=validated_data.get("role"),
            is_active=validated_data.get("is_active", True),
            must_change_password=validated_data.get("must_change_password", False),
            created_by=actor,
            updated_by=actor,
        )
        validate_password(password, user=user)
        user.set_password(password)
        user.last_password_change = timezone.now()
        user.save()
        return user

    @staticmethod
    @transaction.atomic
    def update_user(
        user: User,
        validated_data: dict,
        actor: User | None = None,
    ) -> User:
        password = validated_data.pop("password", None)
        for field, value in validated_data.items():
            setattr(user, field, value)
        if password:
            validate_password(password, user=user)
            user.set_password(password)
            user.last_password_change = timezone.now()
        if actor:
            user.updated_by = actor
        user.save()
        return user

    @staticmethod
    def unlock_user(user: User, actor: User | None = None) -> User:
        user.failed_login_attempts = 0
        user.locked_until = None
        if actor:
            user.updated_by = actor
        user.save(
            update_fields=[
                "failed_login_attempts",
                "locked_until",
                "updated_by",
                "updated_at",
            ]
        )
        return user

    @staticmethod
    def soft_delete_user(target_user: User, actor: User) -> None:
        if target_user.id == actor.id:
            raise BusinessRuleError("You cannot delete your own user account.")
        if target_user.is_superuser:
            raise BusinessRuleError("Protected superuser account cannot be deleted.")
        target_user.is_active = False
        target_user.save(update_fields=["is_active", "updated_at"])
        target_user.delete()

