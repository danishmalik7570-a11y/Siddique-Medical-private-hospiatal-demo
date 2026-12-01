"""
Management command to seed demo RBAC roles, permissions, Super Admin, and 9 role demo users.
"""

import os

from django.core.management import call_command
from django.core.management.base import BaseCommand

DEFAULT_DEMO_PASSWORD = "Smh@Admin2026!"


class Command(BaseCommand):
    help = "Seed demo database with RBAC permissions, 10 roles, superadmin, and demo users."

    def add_arguments(self, parser):
        parser.add_argument(
            "--superadmin-password",
            type=str,
            default=None,
            help="Password for seeded superadmin and demo accounts (defaults to DEMO_PASSWORD env var or Smh@Admin2026!).",
        )

    def handle(self, *args, **options):
        password = (
            options["superadmin_password"]
            or os.environ.get("DEMO_PASSWORD", "").strip()
            or DEFAULT_DEMO_PASSWORD
        )
        call_command(
            "seed_rbac",
            with_demo_users=True,
            superadmin_password=password,
            stdout=self.stdout,
            stderr=self.stderr,
        )
