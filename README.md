# Siddique Medical Hospital — HMS

Full-stack Hospital Management System (HMS) with a **Django REST Framework** backend (`hms_backend/`) and a **static HTML/CSS/JS** frontend (`hms_frontend/`), configured for both **Vercel** serverless deployment and local/Docker development.

---

## Project Structure

```text
.
├── api/
│   └── index.py               # Vercel WSGI entrypoint (config.settings.prod)
├── hms_backend/               # Django 5.1.6 + DRF API & Admin
│   ├── apps/
│   │   ├── accounts/          # Auth (JWT), RBAC roles & permissions, seed_rbac / seed_demo
│   │   └── core/              # Core hospital endpoints, middleware, pagination, health
│   ├── config/
│   │   ├── settings/          # base.py, dev.py, prod.py
│   │   ├── asgi.py
│   │   ├── urls.py
│   │   └── wsgi.py
│   ├── docker-compose.yml
│   ├── Dockerfile
│   ├── manage.py
│   └── requirements.txt       # Full dependencies (Docker / local dev)
├── hms_frontend/              # Static HTML/CSS/JS UI
│   ├── assets/
│   ├── components/
│   ├── pages/
│   ├── dashboard.html
│   └── index.html
├── .python-version            # Pinned to 3.12 for Vercel
├── build_files.sh             # Vercel build: collectstatic, migrate, seed_demo
├── requirements.txt           # Slimmed Vercel production dependencies
├── vercel.env.template        # Reference list of Vercel environment variables (gitignored)
└── vercel.json                # Vercel routing & build configuration
```

---

## Key Features & Endpoints

- **Frontend**: Static HTML/CSS/JS app calling `/api/v1` on the same domain.
- **API v1**:
  - `GET/POST /api/v1/accounts/...` — JWT authentication, RBAC roles/permissions, user management
  - `GET/POST /api/v1/core/...` — Core hospital endpoints & health check
- **API Docs & Admin**:
  - `/api/docs/` — Swagger UI
  - `/api/redoc/` — ReDoc
  - `/api/schema/` — OpenAPI 3 schema
  - `/admin/` — Django Admin

---

## Deploying to Vercel

1. **Provision PostgreSQL**: Create a PostgreSQL database (e.g., Neon, Supabase, or Vercel Postgres) and copy its `DATABASE_URL`.
2. **Import Repository on Vercel**: Connect this GitHub repository in Vercel.
3. **Configure Environment Variables** (Project → Settings → Environment Variables):
   - `DJANGO_SETTINGS_MODULE=config.settings.prod`
   - `SECRET_KEY` — Generate with:
     ```powershell
     python -c "import secrets; print(secrets.token_urlsafe(50))"
     ```
   - `DATABASE_URL` — PostgreSQL connection string with `?sslmode=require`
   - `ALLOWED_HOSTS=.vercel.app`
   - `CORS_ALLOWED_ORIGINS=https://your-project.vercel.app`
   - `CSRF_TRUSTED_ORIGINS=https://your-project.vercel.app,https://*.vercel.app`
   - `TIME_ZONE=Asia/Karachi`
   - `DEBUG=False`
   - `DEMO_PASSWORD` — Password for seeded `superadmin` and `demo_*` accounts
   - `USE_LOCAL_MEMORY=True` *(optional; auto-enabled when `REDIS_URL` is unset)*
4. **Deploy**: Vercel runs `build_files.sh` (`collectstatic`, `migrate`, and `seed_demo`) and serves `hms_frontend/` alongside `api/index.py`.

> **Note:** Vercel serverless functions do not run persistent WebSockets (`channels`/`daphne`), background workers (`celery`), or native `WeasyPrint` PDF rendering. For those features, deploy `hms_backend/` using `hms_backend/docker-compose.yml`.

---

## What Works in the Demo / What Does Not

### What Works
- **Authentication & RBAC**: Full JWT login, token refresh, role-based sidebar/menu filtering, and Super Admin role impersonation via `/api/v1/accounts/`.
- **Admin Users & Roles**: Live PostgreSQL-backed CRUD for users, role permission matrix, account unlock, and login history.
- **OPD, IPD, Lab, Radiology, Pharmacy, Billing, HR, ID Cards, Reports**: Interactive workflows backed by browser `localStorage` (`hms-data.js`) with realistic Pakistani sample data and PKR pricing.
- **Live Polling**: OPD Queue, OPD TV Display, and IPD Bed Map poll every 10 seconds (paused automatically when the browser tab is hidden).
- **Printing / Save as PDF**: Browser `window.print()` with `print.css` (A4 & 80mm thermal receipt modes; demo banner is hidden when printing).
- **Photo Preview**: Staff ID card photo selection previews in-browser via `FileReader` (2 MB limit).

### What Does Not Work in the Serverless Demo
- **Persistent File Uploads**: Photos and files are not saved to the server (Vercel filesystem is ephemeral).
- **Real-Time WebSockets & Background Jobs**: No `ws://`/`wss://` push or Celery background tasks.
- **Server-Side PDF Generation**: `WeasyPrint` is excluded on Vercel; use the browser's Print / Save as PDF dialog.
- **Cross-Device Persistence for Clinical Demo Modules**: Modules powered by `hms-data.js` store edits in your browser's `localStorage` rather than PostgreSQL.

---

## Local Development

### Backend (`hms_backend/`)
By default, `config.settings.dev` uses SQLite (`db.sqlite3`) and in-memory cache (`USE_SQLITE=True`, `USE_LOCAL_MEMORY=True`).

```powershell
cd hms_backend
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

### Frontend (`hms_frontend/`)
Serve `hms_frontend/` with a static server (e.g., VS Code Live Server on port `5500`, which automatically targets `http://localhost:8000/api/v1`).

---

## Demo Accounts

Running `python hms_backend/manage.py seed_demo` seeds RBAC permissions, 10 hospital roles, `superadmin`, and 9 `demo_*` role accounts.

- **Password**: Value of `DEMO_PASSWORD` environment variable (defaults to `Smh@Admin2026!` if unset).
- **Quick Sign-In**: Available directly on `index.html`.

