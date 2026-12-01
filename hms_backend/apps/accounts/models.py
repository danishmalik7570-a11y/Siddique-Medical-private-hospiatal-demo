"""
Custom User, Role, Permission, and LoginHistory models for Siddique Medical Hospital.
"""

from django.contrib.auth.models import (
    AbstractBaseUser,
    BaseUserManager,
    PermissionsMixin,
)
from django.db import models
from django.utils import timezone
from simple_history.models import HistoricalRecords

from apps.accounts.constants import ACTIONS, MODULES
from apps.core.models import BaseModel


class Permission(BaseModel):
    """Granular permission representing an action on a specific HMS module."""

    module = models.CharField(max_length=40, choices=MODULES, db_index=True)
    action = models.CharField(max_length=20, choices=ACTIONS, db_index=True)
    description = models.CharField(max_length=255, blank=True)

    class Meta:
        unique_together = ("module", "action")
        ordering = ["module", "action"]
        indexes = [
            models.Index(fields=["module", "action"]),
        ]
        verbose_name = "Permission"
        verbose_name_plural = "Permissions"

    def __str__(self) -> str:
        return f"{self.module}:{self.action}"


class Role(BaseModel):
    """Dynamic role holding many module permissions."""

    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=80, unique=True)
    description = models.TextField(blank=True)
    is_system = models.BooleanField(
        default=False,
        help_text="System roles cannot be deleted.",
    )
    is_super_admin = models.BooleanField(
        default=False,
        help_text="Grants unrestricted access to all HMS modules and audit logs.",
    )
    is_active = models.BooleanField(default=True, db_index=True)
    permissions = models.ManyToManyField(
        Permission,
        blank=True,
        related_name="roles",
    )

    history = HistoricalRecords()

    class Meta:
        ordering = ["name"]
        verbose_name = "Role"
        verbose_name_plural = "Roles"

    def __str__(self) -> str:
        return self.name

    def has_module_permission(self, module: str, action: str) -> bool:
        if not self.is_active or self.is_deleted:
            return False
        if self.is_super_admin:
            return True
        return self.permissions.filter(
            module=module,
            action=action,
            is_deleted=False,
        ).exists()

    def get_permissions_matrix(self) -> dict[str, list[str]]:
        """Return a dict mapping module -> list of granted action codes."""
        if self.is_super_admin:
            from apps.accounts.constants import ACTION_CODES, MODULE_CODES

            return {m: list(ACTION_CODES) for m in MODULE_CODES}

        matrix: dict[str, list[str]] = {}
        for perm in self.permissions.filter(is_deleted=False):
            matrix.setdefault(perm.module, []).append(perm.action)
        return matrix


class UserManager(BaseUserManager):
    """Custom manager for the hospital User model."""

    def __init__(self, exclude_deleted: bool = True):
        super().__init__()
        self.exclude_deleted = exclude_deleted

    def get_queryset(self):
        qs = super().get_queryset()
        if self.exclude_deleted:
            return qs.filter(is_deleted=False)
        return qs

    def create_user(
        self,
        username: str,
        password: str | None = None,
        full_name: str = "",
        **extra_fields,
    ):
        if not username:
            raise ValueError("Username is required.")
        username = username.strip().lower()
        email = extra_fields.pop("email", None)
        if email:
            email = self.normalize_email(email)

        user = self.model(
            username=username,
            email=email,
            full_name=full_name or username,
            **extra_fields,
        )
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(
        self,
        username: str,
        password: str,
        full_name: str = "Super Admin",
        **extra_fields,
    ):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")

        role = extra_fields.get("role")
        if role is None:
            role, _ = Role.all_objects.get_or_create(
                slug="super_admin",
                defaults={
                    "name": "Super Admin",
                    "description": "Full unrestricted system administrator.",
                    "is_system": True,
                    "is_super_admin": True,
                    "is_active": True,
                    "is_deleted": False,
                },
            )
            extra_fields["role"] = role

        return self.create_user(
            username=username,
            password=password,
            full_name=full_name,
            **extra_fields,
        )


class User(AbstractBaseUser, PermissionsMixin, BaseModel):
    """
    Custom hospital user authenticating via username with Argon2 password hashing,
    account lockout tracking, and dynamic Role-based permissions.
    """

    username = models.CharField(max_length=64, unique=True, db_index=True)
    email = models.EmailField(unique=True, null=True, blank=True)
    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=25, blank=True, db_index=True)
    role = models.ForeignKey(
        Role,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="users",
    )

    is_active = models.BooleanField(default=True, db_index=True)
    is_staff = models.BooleanField(default=False)

    # Lockout & security tracking
    failed_login_attempts = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    last_password_change = models.DateTimeField(null=True, blank=True)
    must_change_password = models.BooleanField(default=False)

    objects = UserManager(exclude_deleted=True)
    all_objects = UserManager(exclude_deleted=False)

    history = HistoricalRecords(excluded_fields=["password"])

    USERNAME_FIELD = "username"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        ordering = ["full_name", "username"]
        verbose_name = "User"
        verbose_name_plural = "Users"

    def __str__(self) -> str:
        return f"{self.full_name} ({self.username})"

    @property
    def is_locked(self) -> bool:
        return bool(self.locked_until and self.locked_until > timezone.now())

    @property
    def is_super_admin_user(self) -> bool:
        return bool(
            self.is_superuser
            or (self.role and self.role.is_super_admin and self.role.is_active)
        )

    def has_module_permission(self, module: str, action: str) -> bool:
        if not self.is_active or self.is_deleted:
            return False
        if self.is_superuser:
            return True
        if not self.role:
            return False
        return self.role.has_module_permission(module, action)


class LoginHistory(BaseModel):
    """Audit record for every authentication attempt (success, failure, lockout)."""

    user = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="login_history",
    )
    attempted_username = models.CharField(max_length=64, db_index=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=512, blank=True)
    success = models.BooleanField(default=False, db_index=True)
    failure_reason = models.CharField(max_length=255, blank=True)
    impersonated_role = models.ForeignKey(
        Role,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="impersonation_logs",
    )

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["attempted_username", "created_at"]),
            models.Index(fields=["success", "created_at"]),
        ]
        verbose_name = "Login History"
        verbose_name_plural = "Login History"

    def __str__(self) -> str:
        status_label = "SUCCESS" if self.success else "FAILED"
        return f"{self.attempted_username} [{status_label}] @ {self.created_at:%d-%m-%Y %H:%M}"
