# OoruNodi (ಊರು ನೋಡಿ) — Smart Local Tourism Business Portal

**Tagline:** Explore Local. Discover More.  
**Initial Geographical Scope:** Karnataka, India  
**Developer:** Chinmaya Handi  
**Current Status:** Phase 2 of 10 — Database, Cloud Storage & Authentication

---

## Project Overview

OoruNodi connects travelers across Karnataka with verified local stays, tourist guides, cultural activities, local cuisine, adventure operators, transportation, handicrafts, and rural tourism experiences.

- **Phase 1 (Complete):** Monorepo setup, Karnataka-inspired UI/UX design system, preserved Karnataka map branding, responsive layouts, reusable UI component library, FastAPI v1 foundation, and live health check integration.
- **Phase 2 (Complete — Local Implementation):** Normalized 49-table Supabase PostgreSQL schema & migrations, Row Level Security (RLS), Supabase Auth + SSR session management, Tourist/Business Owner/Admin (MFA-enforced) portals, Cloudinary media & private `authenticated` document storage, RBAC APIs, security tests, and architecture documentation ([docs/phase-2-architecture.md](docs/phase-2-architecture.md)).

> **Scope Note:** Full business category onboarding forms, service publishing workflows, booking engine, Razorpay checkout, QR tickets, and AI trip planning belong to Phases 3+.

---

## Technology Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Radix UI primitives, Lucide React, `@supabase/ssr`, `@supabase/supabase-js`, Vitest, React Testing Library
- **Backend:** FastAPI, Uvicorn, Pydantic v2, Pydantic Settings, `supabase`, `cloudinary`, `pyjwt[crypto]`, `python-multipart`, Pytest, HTTPX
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
```

Never place `SUPABASE_SERVICE_ROLE_KEY` or `CLOUDINARY_API_SECRET` in `frontend/.env.local` or browser code.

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

### 3. Supabase Migrations & Admin Provisioning
See [docs/phase-2-architecture.md](docs/phase-2-architecture.md) for SQL migration execution order, RLS verification, and one-time server-side administrator provisioning (`backend/scripts/provision_admin.py`).

---

## API Endpoint Summary

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/` | Public | Root API metadata |
| `GET` | `/health`, `/api/v1/health` | Public | Safe service & integration readiness check |
| `GET` | `/api/v1/auth/me`, `/api/v1/auth/session` | Authenticated | Verified user identity, DB roles & AAL |
| `GET`, `PATCH` | `/api/v1/users/me` | Authenticated | Read/update safe profile & language fields |
| `GET`, `PATCH` | `/api/v1/tourists/me` | Tourist | Read/update tourist profile metadata |
| `GET` | `/api/v1/businesses/me`, `/onboarding-status` | Business Owner | Owned businesses & onboarding status |
| `GET` | `/api/v1/admin/me`, `/access-check` | Admin + MFA (`aal2`) | Verified admin identity & audit-logged check |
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
