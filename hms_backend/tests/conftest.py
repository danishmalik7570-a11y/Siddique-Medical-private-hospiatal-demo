import pytest
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.accounts.services import RBACService


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def seeded_rbac(db):
    RBACService.seed_permissions_and_roles()
    return Role.objects.all()


@pytest.fixture
def superadmin_user(seeded_rbac):
    role = Role.objects.get(slug="super_admin")
    return User.objects.create_superuser(
        username="superadmin",
        password="Smh@Admin2026!",
        full_name="Hospital Super Admin",
        role=role,
    )


@pytest.fixture
def receptionist_user(seeded_rbac):
    role = Role.objects.get(slug="receptionist")
    return User.objects.create_user(
        username="reception1",
        password="Smh@Staff2026!",
        full_name="Front Desk Receptionist",
        role=role,
    )

