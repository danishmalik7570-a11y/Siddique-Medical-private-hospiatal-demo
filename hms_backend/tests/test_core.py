import pytest
from apps.accounts.models import Role
from apps.core.models import SequenceCounter
from apps.core.utils import format_pkr


@pytest.mark.django_db
def test_sequence_counter_per_year():
    mrn_1 = SequenceCounter.next_number("MRN", year=2026)
    mrn_2 = SequenceCounter.next_number("MRN", year=2026)
    mrn_next_year = SequenceCounter.next_number("MRN", year=2027)

    assert mrn_1 == "SMH-MRN-2026-000001"
    assert mrn_2 == "SMH-MRN-2026-000002"
    assert mrn_next_year == "SMH-MRN-2027-000001"


@pytest.mark.django_db
def test_base_model_soft_delete_and_restore():
    role = Role.objects.create(name="Temp Role", slug="temp_role")
    role_id = role.id

    role.delete()
    assert not Role.objects.filter(id=role_id).exists()
    assert Role.all_objects.filter(id=role_id, is_deleted=True).exists()

    deleted_role = Role.all_objects.get(id=role_id)
    deleted_role.restore()
    assert Role.objects.filter(id=role_id).exists()


@pytest.mark.django_db
def test_health_endpoint_envelope(api_client):
    response = api_client.get("/api/v1/core/health/")
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["errors"] is None
    assert body["data"]["currency"] == "PKR"
    assert body["data"]["hospital"] == "Siddique Medical Hospital"


def test_format_pkr():
    assert format_pkr(1500) == "PKR 1,500.00"

