"""
Management command to seed default HMS permissions, 10 hospital roles,
and an initial Super Admin account (with optional demo accounts per role).
"""

from django.core.management.base import BaseCommand
from apps.accounts.constants import DEFAULT_ROLES
from apps.accounts.models import Role, User
from apps.accounts.services import RBACService


class Command(BaseCommand):
    help = "Seed default HMS RBAC permissions, roles, and initial Super Admin user."

    def add_arguments(self, parser):
        parser.add_argument(
            "--with-demo-users",
            action="store_true",
            help="Create one demo user for each of the 10 default hospital roles.",
        )
        parser.add_argument(
            "--superadmin-password",
            type=str,
            default="Smh@Admin2026!",
            help="Password for the seeded superadmin account (default: Smh@Admin2026!).",
        )

    def handle(self, *args, **options):
        summary = RBACService.seed_permissions_and_roles()
        self.stdout.write(
            self.style.SUCCESS(
                f"RBAC seeded: {summary['permissions_total']} permissions "
                f"({summary['permissions_created']} created), "
                f"{summary['roles_created']} roles created."
            )
        )

        super_role = Role.objects.get(slug="super_admin")
        password = options["superadmin_password"]

        if not User.all_objects.filter(username="superadmin").exists():
            User.objects.create_superuser(
                username="superadmin",
                password=password,
                full_name="Hospital Super Admin",
                email="superadmin@siddiquemedical.pk",
                role=super_role,
            )
            self.stdout.write(
                self.style.SUCCESS(
                    "Created Super Admin account: username='superadmin'"
                )
            )
        else:
            self.stdout.write("Super Admin account 'superadmin' already exists.")

        if options["with_demo_users"]:
            for role_def in DEFAULT_ROLES:
                slug = role_def["slug"]
                if slug == "super_admin":
                    continue
                role = Role.objects.get(slug=slug)
                username = f"demo_{slug}"
                if not User.all_objects.filter(username=username).exists():
                    User.objects.create_user(
                        username=username,
                        password=password,
                        full_name=f"Demo {role_def['name']}",
                        email=f"{username}@siddiquemedical.pk",
                        role=role,
                    )
                    self.stdout.write(f"  Created demo user: {username} ({role.name})")

