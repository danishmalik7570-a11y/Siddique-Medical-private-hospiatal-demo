from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from simple_history.admin import SimpleHistoryAdmin

from apps.accounts.models import LoginHistory, Permission, Role, User


@admin.register(Permission)
class PermissionAdmin(admin.ModelAdmin):
    list_display = ("module", "action", "description")
    list_filter = ("module", "action")
    search_fields = ("module", "action", "description")


@admin.register(Role)
class RoleAdmin(SimpleHistoryAdmin):
    list_display = ("name", "slug", "is_system", "is_super_admin", "is_active")
    list_filter = ("is_system", "is_super_admin", "is_active")
    search_fields = ("name", "slug")
    filter_horizontal = ("permissions",)


@admin.register(User)
class UserAdmin(BaseUserAdmin, SimpleHistoryAdmin):
    list_display = ("username", "full_name", "role", "is_active", "is_staff", "locked_until")
    list_filter = ("is_active", "is_staff", "role")
    search_fields = ("username", "full_name", "email", "phone")
    ordering = ("username",)
    fieldsets = (
        (None, {"fields": ("username", "password")}),
        ("Profile", {"fields": ("full_name", "email", "phone", "role")}),
        ("Security", {"fields": ("is_active", "is_staff", "is_superuser", "must_change_password", "failed_login_attempts", "locked_until")}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("username", "full_name", "email", "role", "password1", "password2"),
            },
        ),
    )


@admin.register(LoginHistory)
class LoginHistoryAdmin(admin.ModelAdmin):
    list_display = ("attempted_username", "success", "ip_address", "impersonated_role", "created_at")
    list_filter = ("success", "created_at")
    search_fields = ("attempted_username", "ip_address", "failure_reason")
    readonly_fields = ("user", "attempted_username", "ip_address", "user_agent", "success", "failure_reason", "impersonated_role", "created_at")

