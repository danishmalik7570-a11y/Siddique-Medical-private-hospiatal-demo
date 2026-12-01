from django.contrib import admin
from apps.core.models import SequenceCounter


@admin.register(SequenceCounter)
class SequenceCounterAdmin(admin.ModelAdmin):
    list_display = ("prefix", "year", "last_value")
    list_filter = ("year", "prefix")
    search_fields = ("prefix",)

