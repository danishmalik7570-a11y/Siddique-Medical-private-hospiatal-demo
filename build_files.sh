#!/usr/bin/env bash
set -euo pipefail

export DJANGO_SETTINGS_MODULE="${DJANGO_SETTINGS_MODULE:-config.settings.prod}"

# Ensure Python dependencies are available in the build environment
if ! python3 -c "import django" >/dev/null 2>&1; then
  python3 -m pip install --no-cache-dir -r requirements.txt
fi

# Collect static files for WhiteNoise (Django Admin, DRF, Swagger UI)
python3 hms_backend/manage.py collectstatic --noinput --clear

# Run migrations and seed demo RBAC/users when a database is configured
if [ -n "${DATABASE_URL:-}" ] || [ -n "${POSTGRES_HOST:-}" ]; then
  python3 hms_backend/manage.py migrate --noinput
  python3 hms_backend/manage.py seed_demo
else
  echo "Skipping migrate/seed_demo: DATABASE_URL and POSTGRES_HOST are not set."
fi

