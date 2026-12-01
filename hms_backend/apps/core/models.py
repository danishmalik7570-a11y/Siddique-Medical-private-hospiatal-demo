"""
Core abstract models, soft-delete managers, and per-year atomic sequence generator.
Every domain model in Siddique Medical Hospital HMS inherits from BaseModel.
"""

import uuid
from django.conf import settings
from django.db import models, transaction
from django.utils import timezone

from apps.core.middleware import get_current_user


class SoftDeleteQuerySet(models.QuerySet):
    """QuerySet supporting soft-delete and bulk restore."""

    def delete(self):
        return super().update(is_deleted=True, updated_at=timezone.now())

    def hard_delete(self):
        return super().delete()

    def alive(self):
        return self.filter(is_deleted=False)

    def deleted(self):
        return self.filter(is_deleted=True)


class SoftDeleteManager(models.Manager):
    """Default manager that excludes soft-deleted records."""

    def get_queryset(self):
        return SoftDeleteQuerySet(self.model, using=self._db).filter(is_deleted=False)


class AllObjectsManager(models.Manager):
    """Unfiltered manager including soft-deleted records for audit/recovery."""

    def get_queryset(self):
        return SoftDeleteQuerySet(self.model, using=self._db)


class BaseModel(models.Model):
    """
    Abstract base model enforced across all HMS entities:
    - UUID primary key
    - Audit timestamps and user attribution (created_by / updated_by)
    - Soft delete flag (is_deleted)
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="%(app_label)s_%(class)s_created",
        editable=False,
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="%(app_label)s_%(class)s_updated",
        editable=False,
    )
    is_deleted = models.BooleanField(default=False, db_index=True)

    objects = SoftDeleteManager()
    all_objects = AllObjectsManager()

    class Meta:
        abstract = True
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        user = get_current_user()
        if user is not None:
            if self._state.adding and not self.created_by_id:
                self.created_by = user
            self.updated_by = user
        super().save(*args, **kwargs)

    def delete(self, using=None, keep_parents=False):
        """Perform a soft delete by marking is_deleted=True."""
        self.is_deleted = True
        user = get_current_user()
        update_fields = ["is_deleted", "updated_at"]
        if user is not None:
            self.updated_by = user
            update_fields.append("updated_by")
        self.save(update_fields=update_fields)

    def restore(self):
        """Restore a soft-deleted record."""
        self.is_deleted = False
        self.save(update_fields=["is_deleted", "updated_at", "updated_by"])

    def hard_delete(self, using=None, keep_parents=False):
        """Permanently remove the record from the database."""
        return super().delete(using=using, keep_parents=keep_parents)


class SequenceCounter(models.Model):
    """
    Stores per-year atomic counters for auto-numbering documents:
    MRN (SMH-2026-000001), Invoices, Lab Orders, Admissions, Staff IDs.
    """

    prefix = models.CharField(max_length=20)
    year = models.PositiveIntegerField()
    last_value = models.PositiveIntegerField(default=0)

    class Meta:
        unique_together = ("prefix", "year")
        indexes = [
            models.Index(fields=["prefix", "year"]),
        ]
        verbose_name = "Sequence Counter"
        verbose_name_plural = "Sequence Counters"

    def __str__(self) -> str:
        return f"{self.prefix}-{self.year}: {self.last_value}"

    @classmethod
    def next_number(
        cls,
        prefix: str,
        year: int | None = None,
        padding: int = 6,
        include_hospital_code: bool = True,
    ) -> str:
        """
        Atomically increments and returns a formatted sequence string,
        e.g., SMH-2026-000001 or INV-2026-000001.
        """
        target_year = year or timezone.localdate().year
        with transaction.atomic():
            counter, _ = cls.objects.select_for_update().get_or_create(
                prefix=prefix,
                year=target_year,
                defaults={"last_value": 0},
            )
            counter.last_value += 1
            counter.save(update_fields=["last_value"])
            seq_part = str(counter.last_value).zfill(padding)

        if include_hospital_code and prefix != settings.HOSPITAL_CODE:
            return f"{settings.HOSPITAL_CODE}-{prefix}-{target_year}-{seq_part}"
        return f"{prefix}-{target_year}-{seq_part}"

