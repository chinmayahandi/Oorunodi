# OoruNodi (ಊರು ನೋಡಿ) — Smart Local Tourism Business Portal

**Tagline:** Explore Local. Discover More.  
**Initial Geographical Scope:** Karnataka, India  
**Developer:** Chinmaya Handi  
**Current Status:** Phase 1 — Project Foundation and UI/UX Design System

---

## Project Overview

OoruNodi is a smart local tourism business portal connecting travelers with verified local stays, tourist guides, cultural performances, regional cuisine, adventure operators, transportation, traditional handicrafts, and rural tourism experiences across Karnataka.

Phase 1 establishes the complete monorepo infrastructure, Karnataka-inspired design system, responsive navigation and dashboard layout shells, reusable UI component library, FastAPI backend skeleton, health-check integration, automated tests, and CI workflow.

> **Scope Note:** Database persistence (Supabase), user authentication, business onboarding, media uploads (Cloudinary), bookings/payments (Razorpay), QR passes, and AI trip planning (Gemini) are intentionally reserved for Phases 2–4.

---

## Technology Stack

### Frontend
- **Framework:** Next.js 15 (App Router) + React 19
- **Language:** TypeScript (strict mode)
- **Styling:** Tailwind CSS v4 + semantic Karnataka design tokens
- **UI Primitives:** Radix UI (shadcn/ui architecture) + `class-variance-authority`
- **Icons:** Lucide React (`lucide-react`)
- **Code Quality:** ESLint (`eslint-config-next`), Prettier (`prettier-plugin-tailwindcss`)
- **Testing:** Vitest + React Testing Library + `jsdom`

### Backend
- **Framework:** FastAPI + Starlette
- **ASGI Server:** Uvicorn
- **Validation & Settings:** Pydantic v2 + Pydantic Settings
- **Testing:** Pytest + HTTPX (`TestClient`)

---

## Folder Structure

```text
OoruNodi/
├── frontend/
│   ├── public/
│   │   ├── branding/               # Approved Karnataka map artwork & scaled PNGs
│   │   ├── images/
│   │   └── icons/                  # Favicon & PWA icons
│   ├── src/
│   │   ├── app/
│   │   │   ├── (public)/           # Public portal shell, home & dev design-system showcase
│   │   │   ├── (auth)/             # Phase 2 auth UI placeholders (/login, /register)
│   │   │   ├── tourist/            # Tourist dashboard layout foundation
│   │   │   ├── business/           # Business owner dashboard layout foundation
│   │   │   ├── admin/              # Administrator console layout foundation
│   │   │   ├── layout.tsx          # Root fonts, metadata, providers & toaster
│   │   │   ├── loading.tsx         # Global loading screen
│   │   │   ├── error.tsx           # Global error boundary
│   │   │   ├── not-found.tsx       # Branded 404 page
│   │   │   ├── manifest.ts         # Web app manifest
│   │   │   └── globals.css         # Karnataka semantic color & motion tokens
│   │   ├── components/
│   │   │   ├── ui/                 # Reusable accessible UI primitives
│   │   │   ├── common/             # Containers, headings, health badge, card templates
│   │   │   ├── layout/             # Navbar, Footer, DashboardShell
│   │   │   ├── branding/           # OoruNodiBrand logo + typography lockup
│   │   │   └── design-system/      # Development-only interactive showcase
│   │   ├── config/                 # Validated public env & navigation configs
│   │   ├── constants/              # Brand palette & 8 service categories
│   │   ├── hooks/                  # Locale, toast, and backend health hooks
│   │   ├── lib/                    # Tailwind merge & formatting utilities
│   │   ├── services/               # Centralized ApiClient, health service & auth stub
│   │   ├── types/                  # Strict TypeScript domain & API contracts
│   │   └── utils/                  # Safe development logger with key redaction
│   ├── tests/                      # Vitest + React Testing Library suite
│   ├── .env.example
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── api/v1/                 # Versioned v1 API router & health endpoint
│   │   ├── core/                   # Settings, structured logging, global exceptions
│   │   ├── middleware/             # Request ID & HTTP access logging middleware
│   │   ├── models/                 # Reserved for Phase 2+ ORM/domain models
│   │   ├── schemas/                # Standardized APIResponse, ErrorResponse & health schemas
│   │   ├── services/               # Reserved for Phase 2+ business services
│   │   ├── repositories/           # Reserved for Phase 2+ data access layer
│   │   ├── utils/                  # Standardized response builders
│   │   └── main.py                 # FastAPI app factory, CORS & root routes
│   ├── tests/                      # Pytest endpoint & exception sanitization suite
│   ├── pyproject.toml
│   ├── requirements.txt
│   └── .env.example
├── .github/workflows/ci.yml        # GitHub Actions CI checks
├── .gitignore
└── README.md
```

---

## Environment Configuration

Copy the safe example templates before running locally. Real `.env` and `.env.local` files are excluded via `.gitignore`.

### Frontend (`frontend/.env.local`)
```env
NEXT_PUBLIC_APP_NAME=OoruNodi
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
```

### Backend (`backend/.env`)
```env
APP_NAME=OoruNodi
APP_VERSION=0.1.0
APP_ENV=development
DEBUG=true
FRONTEND_URL=http://localhost:3000
API_V1_PREFIX=/api/v1
LOG_LEVEL=INFO
```

Future server-side integration variables (`SUPABASE_*`, `CLOUDINARY_*`, `RAZORPAY_*`, `GEMINI_API_KEY`) are pre-modeled in `backend/app/core/config.py` using `SecretStr` and optional fields, and remain disconnected in Phase 1.

---

## Installation & Startup Commands

### 1. Backend (FastAPI)

```powershell
cd backend
uv venv .venv --python 3.14
uv pip install -r requirements.txt --python .venv\Scripts\python.exe
copy .env.example .env
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 0.0.0.0 --port 8000
```

- API Root: `http://localhost:8000/`
- Health Check (v1): `http://localhost:8000/api/v1/health`
- Swagger UI Docs: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

### 2. Frontend (Next.js)

```powershell
cd frontend
pnpm install
copy .env.example .env.local
pnpm run dev
```

- Public Portal: `http://localhost:3000/`
- Development Design System Showcase: `http://localhost:3000/design-system`
- Dashboard Layout Previews: `/tourist`, `/business`, `/admin`

---

## API Endpoint Documentation (Phase 1)

All responses use a standardized JSON envelope (`success`, `message`, `data` or `error`, and `meta` containing `request_id`, `timestamp`, and `version`) plus the `X-Request-ID` response header.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Root API metadata, version, regional scope, and documentation URLs |
| `GET` | `/health` | Convenience root health probe |
| `GET` | `/api/v1/health` | Versioned service health status & future integration readiness flags |
| `GET` | `/docs` | Interactive Swagger UI documentation (disabled in production mode) |

---

## Testing & Verification Commands

### Backend Tests
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest
```

### Frontend Checks
```powershell
cd frontend
pnpm run lint
pnpm run typecheck
pnpm run test
pnpm run build
```

---

## Phase 1 Completion Status

- [x] Monorepo directory structure and `.gitignore` protection
- [x] Approved Karnataka map logo preserved without distortion or overlaid text
- [x] Karnataka semantic color palette, Kannada font support (`Noto Sans Kannada`), and reduced-motion accessibility
- [x] Public Navbar (with 8 service categories dropdown & `EN / ಕನ್ನಡ` toggle), Footer, and Tourist/Business/Admin dashboard shells
- [x] Reusable UI component library + development-only `/design-system` showcase
- [x] FastAPI backend with `/api/v1` routing, Swagger docs, CORS, structured logging, and global exception handling
- [x] Live frontend-to-backend `/api/v1/health` integration
- [x] Automated backend (`pytest`), frontend (`vitest`), lint, typecheck, production build, and GitHub CI workflow
