# OoruNodi (ಊರು ನೋಡಿ) — Smart Local Tourism Business Portal

**Tagline:** Explore Local. Discover More.  
**Initial Geographical Scope:** Karnataka, India  
**Developer:** Chinmaya Handi  
**Current Status:** Phase 3 of 10 — Public Website & Karnataka Tourism Discovery

---

## Project Overview

OoruNodi connects travelers across Karnataka with verified local stays, tourist guides, cultural activities, local cuisine, adventure operators, transportation, handicrafts, and rural tourism experiences.

- **Phase 1 (Complete):** Monorepo setup, Karnataka-inspired UI/UX design system, preserved Karnataka map branding, responsive layouts, reusable UI component library, FastAPI v1 foundation, and live health check integration.
- **Phase 2 (Complete):** Normalized Supabase PostgreSQL schema & migrations, Row Level Security (RLS), Supabase Auth + SSR session management (`ES256` JWKS verification), Tourist/Business Owner/Admin (MFA-enforced) portals, Cloudinary media & private `authenticated` document storage, RBAC APIs, and architecture documentation ([docs/phase-2-architecture.md](docs/phase-2-architecture.md)).
- **Phase 3 (Complete):** Public Karnataka tourism website (Homepage, 31-district Explore Karnataka directory, pilot destinations including Mysuru, Hampi inside Vijayanagara district, and Kodagu, 8 independent service category pages, verified business directory, Culture & Heritage, Festivals & Events with Asia/Kolkata timezone formatting, global English/Kannada search, interactive Leaflet/OpenStreetMap view, About/Contact/FAQ/Privacy/Terms, SEO `sitemap.xml` & `robots.txt`), 22 public FastAPI read endpoints + contact inquiry API, and Cloudinary public visuals ([docs/PHASE_3_IMPLEMENTATION_REPORT.md](docs/PHASE_3_IMPLEMENTATION_REPORT.md)).

> **Scope Note:** Full business category onboarding forms (Phase 4), service publishing workflows (Phase 5), booking engine, Razorpay checkout & QR tickets (Phase 7), and AI trip planning (Phase 8) belong to later phases.

---

## Technology Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Radix UI primitives, Lucide React, Leaflet (OpenStreetMap), `@supabase/ssr`, `@supabase/supabase-js`, Vitest, React Testing Library
- **Backend:** FastAPI, Uvicorn, Pydantic v2, Pydantic Settings, `supabase`, `cloudinary`, `resend`, `pyjwt[crypto]`, `email-validator`, `python-multipart`, Pytest, HTTPX
- **Database & Storage:** Supabase PostgreSQL (RLS + SQL migrations) and Cloudinary (public optimized media + private `authenticated` business verification documents)

---

## Folder Structure

```text
OoruNodi/
├── frontend/                  # Next.js 15 App Router, SSR Auth, UI Design System
├── backend/                   # FastAPI v1 APIs, JWT/RBAC/MFA security, Cloudinary & Supabase clients
│   └── scripts/               # Server-side one-time admin provisioning CLI
├── supabase/
│   ├── migrations/            # Ordered SQL schema, indexes, constraints & RLS migrations
│   ├── tests/                 # SQL RLS verification queries
│   ├── seed.sql               # Safe Karnataka, 8 categories & language seed data
│   └── config.toml
├── docs/
│   └── phase-2-architecture.md # ER diagram, RLS matrix, security & storage documentation
├── .github/workflows/ci.yml   # SQL migration, frontend & backend CI workflows
├── .gitignore
└── README.md
```

---

## Environment Configuration

Copy the safe `.env.example` templates before starting locally. Real environment files are excluded by `.gitignore`.

### Frontend (`frontend/.env.local`)
```env
NEXT_PUBLIC_APP_NAME=OoruNodi
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=
```

### Backend (`backend/.env`)
```env
APP_NAME=OoruNodi
APP_ENV=development
APP_VERSION=0.2.0
DEBUG=true
FRONTEND_URL=http://localhost:3000
API_V1_PREFIX=/api/v1
LOG_LEVEL=INFO
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CLOUDINARY_ROOT_FOLDER=oorunodi
MAX_PROFILE_IMAGE_SIZE_MB=5
MAX_SERVICE_IMAGE_SIZE_MB=10
MAX_DOCUMENT_SIZE_MB=10
# Transactional Email (Resend - Server-side only; see docs/RESEND_EMAIL_INTEGRATION.md)
RESEND_API_KEY=
RESEND_SENDING_DOMAIN=mail.oorunodi.online
EMAIL_ENABLED=true
APP_PUBLIC_URL=http://localhost:3000
```

Never place `SUPABASE_SERVICE_ROLE_KEY`, `CLOUDINARY_API_SECRET`, or `RESEND_API_KEY` in `frontend/.env.local` or browser code.

---

## Installation & Startup Commands

### 1. Backend (FastAPI)
```powershell
cd backend
uv venv .venv --python 3.14
uv pip install -r requirements.txt --python .venv\Scripts\python.exe
copy .env.example .env
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 2. Frontend (Next.js)
```powershell
cd frontend
pnpm install
copy .env.example .env.local
pnpm run dev
```

### 3. Supabase Migrations, Phase 3 Content Seed, Email Setup & Admin Provisioning
- Apply ordered SQL migrations in `supabase/migrations/` (including `202612110010_phase3_public_tourism_content.sql`, `202612110011_phase3_performance_indexes.sql`, and `202612110012_email_tracking_and_outbox.sql`) followed by `supabase/seed.sql` and `supabase/seed_phase3_karnataka.sql` in the Supabase SQL Editor.
- See [docs/RESEND_EMAIL_INTEGRATION.md](docs/RESEND_EMAIL_INTEGRATION.md) for Resend `mail.oorunodi.online` DNS verification, Supabase Custom SMTP setup, and local email testing without deployment.
- See [docs/phase-2-architecture.md](docs/phase-2-architecture.md) for RLS verification and one-time server-side administrator provisioning (`backend/scripts/provision_admin.py`).

---

## API Endpoint Summary

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/` | Public | Root API metadata |
| `GET` | `/health`, `/api/v1/health` | Public | Safe service & integration readiness check |
| `GET` | `/api/v1/public/home` | Public | Homepage curated categories, pilot districts, destinations, culture & events |
| `GET` | `/api/v1/public/states`, `/districts`, `/districts/{slug}` | Public | Karnataka state & 31-district master directory and detail views |
| `GET` | `/api/v1/public/taluks`, `/destinations`, `/destinations/{slug}` | Public | Geographical hierarchy & verified destination details |
| `GET` | `/api/v1/public/categories`, `/categories/{slug}`, `/services`, `/services/{slug}` | Public | 8 service categories & published verified service previews |
| `GET` | `/api/v1/public/businesses`, `/businesses/{slug}`, `/businesses/{slug}/services` | Public | Verified & published local business directory |
| `GET` | `/api/v1/public/culture`, `/events`, `/events/{slug}` | Public | Regional Karnataka culture highlights & festivals |
| `GET` | `/api/v1/public/search`, `/search/suggestions`, `/map/locations` | Public | Bilingual public search, autocomplete & Leaflet map coordinates |
| `POST` | `/api/v1/public/contact` | Public (Rate-limited) | Server-persisted public inquiry submission |
| `GET` | `/api/v1/auth/me`, `/api/v1/auth/session` | Authenticated | Verified user identity, DB roles & AAL |
| `POST` | `/api/v1/auth/welcome` | Authenticated | Idempotent one-time post-verification welcome email |
| `GET`, `PATCH` | `/api/v1/users/me` | Authenticated | Read/update safe profile & language fields |
| `GET`, `PATCH` | `/api/v1/tourists/me` | Tourist | Read/update tourist profile metadata |
| `GET` | `/api/v1/businesses/me`, `/onboarding-status` | Business Owner | Owned businesses & onboarding status |
| `GET` | `/api/v1/admin/me`, `/access-check` | Admin + MFA (`aal2`) | Verified admin identity & audit-logged check |
| `GET`, `POST` | `/api/v1/admin/email/status`, `/email/test`, `/email/process-pending` | Admin + MFA (`aal2`) | Resend domain status, controlled test send & outbox recovery |
| `POST` | `/api/v1/webhooks/resend` | Svix Signed Webhook | Idempotent Resend delivery status webhook receiver |
| `POST` | `/api/v1/storage/upload` | Role/Ownership checked | Upload image or private `authenticated` document |
| `GET` | `/api/v1/storage/assets/{asset_id}` | Owner or Admin MFA | Retrieve asset metadata |
| `POST` | `/api/v1/storage/assets/{asset_id}/access-url` | Owner or Admin MFA | Issue short-lived signed URL for private doc |

---

## Testing & Verification Commands

```powershell
# Backend tests (migrations, JWT/RBAC/MFA security, Cloudinary validation & health)
cd backend
.\.venv\Scripts\python.exe -m pytest

# Frontend checks & tests
cd frontend
pnpm run lint
pnpm run typecheck
pnpm run test
pnpm run build
```
