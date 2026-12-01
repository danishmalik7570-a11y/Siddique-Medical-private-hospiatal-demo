import pytest
from django.core.exceptions import ValidationError
from django.contrib.auth.password_validation import validate_password

from apps.accounts.models import LoginHistory, Role, User
from apps.accounts.services import RBACService
from apps.core.exceptions import BusinessRuleError


@pytest.mark.django_db
def test_seed_rbac_creates_10_default_roles(seeded_rbac):
    assert Role.objects.count() == 10
    super_role = Role.objects.get(slug="super_admin")
    assert super_role.is_super_admin is True
    assert super_role.is_system is True


def test_password_uses_argon2(superadmin_user):
    pytest.importorskip("argon2")
    assert superadmin_user.password.startswith("argon2")


def test_strong_password_policy():
    with pytest.raises(ValidationError):
        validate_password("weakpass")
    validate_password("StrongPass@2026")


@pytest.mark.django_db
def test_jwt_login_and_lockout(api_client, receptionist_user):
    # 5 failed attempts trigger lockout
    for _ in range(5):
        resp = api_client.post(
            "/api/v1/accounts/auth/login/",
            {"username": "reception1", "password": "WrongPassword!1"},
            format="json",
        )
        assert resp.status_code == 401

    receptionist_user.refresh_from_db()
    assert receptionist_user.is_locked is True

    # Even valid password fails while locked
    resp = api_client.post(
        "/api/v1/accounts/auth/login/",
        {"username": "reception1", "password": "Smh@Staff2026!"},
        format="json",
    )
    assert resp.status_code == 401
    assert "locked" in resp.json()["message"].lower()

    assert LoginHistory.objects.filter(
        attempted_username="reception1", success=False
    ).count() == 6


@pytest.mark.django_db
def test_rbac_enforcement_and_impersonation(api_client, superadmin_user, receptionist_user):
    # Receptionist cannot view /api/v1/accounts/users/ (admin module)
    rec_login = api_client.post(
        "/api/v1/accounts/auth/login/",
        {"username": "reception1", "password": "Smh@Staff2026!"},
        format="json",
    ).json()["data"]

    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {rec_login['access']}")
    denied_resp = api_client.get("/api/v1/accounts/users/")
    assert denied_resp.status_code == 403

    # Super Admin can view users
    admin_login = api_client.post(
        "/api/v1/accounts/auth/login/",
        {"username": "superadmin", "password": "Smh@Admin2026!"},
        format="json",
    ).json()["data"]

    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_login['access']}")
    ok_resp = api_client.get("/api/v1/accounts/users/")
    assert ok_resp.status_code == 200
    assert ok_resp.json()["success"] is True

    # Super Admin impersonating Receptionist gets 403 on admin endpoints
    rec_role = Role.objects.get(slug="receptionist")
    imp_resp = api_client.post(
        "/api/v1/accounts/auth/impersonate-role/",
        {"role_id": str(rec_role.id)},
        format="json",
    )
    assert imp_resp.status_code == 200
    imp_access = imp_resp.json()["data"]["access"]

    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {imp_access}")
    assert api_client.get("/api/v1/accounts/users/").status_code == 403

    # Stop impersonation restores Super Admin access
    stop_resp = api_client.post("/api/v1/accounts/auth/stop-impersonation/", {}, format="json")
    assert stop_resp.status_code == 200
    restored_access = stop_resp.json()["data"]["access"]
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {restored_access}")
    assert api_client.get("/api/v1/accounts/users/").status_code == 200


@pytest.mark.django_db
def test_super_admin_role_cannot_be_deleted(seeded_rbac):
    super_role = Role.objects.get(slug="super_admin")
    with pytest.raises(BusinessRuleError):
        RBACService.delete_role(super_role)
