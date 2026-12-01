from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.accounts.views import (
    ChangePasswordView,
    ImpersonateRoleView,
    LoginHistoryViewSet,
    LoginView,
    LogoutView,
    MeView,
    PermissionListViewSet,
    RoleViewSet,
    StopImpersonationView,
    TokenRefreshEnvelopeView,
    UserViewSet,
)

app_name = "accounts"

router = DefaultRouter()
router.register("roles", RoleViewSet, basename="role")
router.register("permissions", PermissionListViewSet, basename="permission")
router.register("users", UserViewSet, basename="user")
router.register("login-history", LoginHistoryViewSet, basename="login-history")

urlpatterns = [
    path("auth/login/", LoginView.as_view(), name="login"),
    path("auth/refresh/", TokenRefreshEnvelopeView.as_view(), name="token-refresh"),
    path("auth/logout/", LogoutView.as_view(), name="logout"),
    path("auth/me/", MeView.as_view(), name="me"),
    path("auth/change-password/", ChangePasswordView.as_view(), name="change-password"),
    path("auth/impersonate-role/", ImpersonateRoleView.as_view(), name="impersonate-role"),
    path("auth/stop-impersonation/", StopImpersonationView.as_view(), name="stop-impersonation"),
    path("", include(router.urls)),
]

