"""
Management command to seed demo RBAC roles, permissions, Super Admin, and 9 role demo users.
"""

from django.core.management import call_command
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Seed demo database with RBAC permissions, 10 roles, superadmin, and demo users."

    def add_arguments(self, parser):
        parser.add_argument(
            "--superadmin-password",
            type=str,
            default="Smh@Admin2026!",
            help="Password for seeded superadmin and demo accounts (default: Smh@Admin2026!).",
        )

    def handle(self, *args, **options):
        call_command(
            "seed_rbac",
            with_demo_users=True,
            superadmin_password=options["superadmin_password"],
            stdout=self.stdout,
            stderr=self.stderr,
        )

