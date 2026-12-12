# OoruNodi — Production Deployment Configuration Report (Vercel & Render)

**Project:** OoruNodi — Smart Local Tourism Business Portal  
**Production Frontend Domain:** https://oorunodi.online  
**Production Backend URL:** https://oorunodi.onrender.com  
**Database & Auth:** Supabase (`https://ntkcvmtmhilxyqytobkg.supabase.co`)  
**Media Storage:** Cloudinary (`dbq1w6izr`)  
**Transactional Email:** Direct Resend API via FastAPI (`oorunodi.online`)  
**Report Date:** 2026-12-12

---

## 1. Files Updated

- [config.py](file:///d:/OoruNodi/backend/app/core/config.py): Added `ALLOWED_CORS_ORIGINS` (comma-separated explicit origins), automatic `https://oorunodi.online` + `https://www.oorunodi.online` inclusion in `APP_ENV=production`, strict rejection of `"*"` wildcard CORS origins, and production safeguard ensuring `APP_PUBLIC_URL` never defaults to `localhost` when `APP_ENV=production`.
- [backend/.env.example](file:///d:/OoruNodi/backend/.env.example): Added `ALLOWED_CORS_ORIGINS=` documentation while keeping zero secrets in tracked examples.
- [test_health.py](file:///d:/OoruNodi/backend/tests/test_health.py): Added `test_production_cors_supports_custom_and_vercel_origins_without_wildcards` verifying multi-origin CORS preflight with credentials and wildcard rejection.
- [env.ts](file:///d:/OoruNodi/frontend/src/config/env.ts): Added Vercel-aware defaults (`https://oorunodi.online` / `https://oorunodi.onrender.com/api/v1` or Vercel preview host) and safe `/api/v1` path normalization on `NEXT_PUBLIC_API_URL`, while preserving `http://localhost:3000` and `http://localhost:8000/api/v1` for local development.
- [frontend/.env.example](file:///d:/OoruNodi/frontend/.env.example): Documented local defaults and exact Vercel production values.
- [api-client.ts](file:///d:/OoruNodi/frontend/src/services/api-client.ts), [auth.service.ts](file:///d:/OoruNodi/frontend/src/services/auth.service.ts), [health.service.ts](file:///d:/OoruNodi/frontend/src/services/health.service.ts), [BackendHealthBadge.tsx](file:///d:/OoruNodi/frontend/src/components/common/BackendHealthBadge.tsx): Raised default API request timeout to `25000` ms (`30000` ms for auth endpoints) to tolerate Render Free cold starts without artificial keep-alive pings or duplicate mutation retries, and replaced local-only error wording with production-safe messaging.
- [VERCEL_DEPLOYMENT_CONFIGURATION.md](file:///d:/OoruNodi/docs/VERCEL_DEPLOYMENT_CONFIGURATION.md): Created this deployment configuration report.

---

## 2. Vercel Frontend Deployment Settings

No root `vercel.json` is needed; Vercel builds cleanly from the `frontend` workspace:

- **Frontend Root Directory:** `frontend`
- **Framework Preset:** `Next.js` (`next` `15.5.x`, App Router with SSR, middleware, and `/api/revalidate` — static `output: "export"` is **not** used)
- **Package Manager:** `pnpm` (`frontend/pnpm-lock.yaml`)
- **Node.js Version:** `22.x`
- **Install Command:** `pnpm install --frozen-lockfile`
- **Build Command:** `pnpm run build`
- **Cloudinary Image Configuration:** Verified `images.unoptimized: false`, AVIF/WebP formats, and `remotePatterns` allowing `https://res.cloudinary.com` in [next.config.ts](file:///d:/OoruNodi/frontend/next.config.ts).

---

## 3. Exact Vercel Environment Variables

Set these in **Vercel → Project Settings → Environment Variables** (`Production`, and update `NEXT_PUBLIC_APP_URL` if using `Preview` branches). Never add `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, or `CLOUDINARY_API_SECRET` to Vercel.

| Variable Name | Production Value |
| --- | --- |
| `NEXT_PUBLIC_APP_NAME` | `OoruNodi` |
| `NEXT_PUBLIC_APP_URL` | `https://oorunodi.online` |
| `NEXT_PUBLIC_API_URL` | `https://oorunodi.onrender.com/api/v1` |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://ntkcvmtmhilxyqytobkg.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Your project's Supabase Publishable key (`sb_publishable_...`, matching `frontend/.env.local`) |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | `dbq1w6izr` |

> **Preview / Temporary Vercel URL Note:** Before custom DNS cutover, you can temporarily test using Vercel's assigned `https://<your-vercel-app>.vercel.app` URL (just include that exact origin in Render's `ALLOWED_CORS_ORIGINS` and Supabase's Redirect URLs).

---

## 4. Required Render Environment Variable Updates (Backend)

Because `backend/app/core/config.py` changed and Render currently runs with `APP_ENV=development` and `FRONTEND_URL=http://localhost:3000`, **update these Render Environment Variables and redeploy Render** after pushing to GitHub:

| Variable Name | Required Production Value on Render |
| --- | --- |
| `APP_ENV` | `production` |
| `DEBUG` | `false` |
| `FRONTEND_URL` | `https://oorunodi.online` |
| `ALLOWED_CORS_ORIGINS` | `https://oorunodi.online,https://www.oorunodi.online` (append comma-separated exact `https://<your-project>.vercel.app` URL while testing temporary Vercel domain) |
| `APP_PUBLIC_URL` | `https://oorunodi.online` |
| `PRODUCTION_APP_URL` | `https://oorunodi.online` |
| `RESEND_SENDING_DOMAIN` | `oorunodi.online` |
| `EMAIL_ENABLED` | `true` |
| `ENABLE_MANUAL_TEST_EMAILS` | `false` |

Keep existing server-side credentials unchanged in Render (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM_*`, `EMAIL_REPLY_TO`, `EMAIL_BRAND_LOGO_URL`).

---

## 5. Exact Supabase Authentication URL Configuration

In **Supabase Dashboard → Authentication → URL Configuration**:

- **Site URL:** `https://oorunodi.online`
- **Additional Redirect URLs:**
  - `https://oorunodi.online/auth/callback`
  - `https://www.oorunodi.online/auth/callback`
  - `https://<your-temporary-vercel-domain>.vercel.app/auth/callback` (add once Vercel assigns the preview/default URL, and remove after custom domain cutover if no longer needed)
  - `http://localhost:3000/auth/callback` (keep only while running local development tests)

Confirm **Authentication → Providers → Email** (`Confirm Email` ON) remains enabled and **Custom SMTP** / **Send Email Auth Hook** remain disabled.

---

## 6. Verification Results

- **Frontend TypeScript, Lint & Tests:** `tsc --noEmit` (**0 errors**), `eslint .` (**0 errors**), `vitest run` (**15/15 passed**).
- **Frontend Production Build (Vercel Target):** `pnpm run build` with `NEXT_PUBLIC_APP_URL=https://oorunodi.online` and `NEXT_PUBLIC_API_URL=https://oorunodi.onrender.com/api/v1` succeeded in `21s` across all `42` routes (`robots.txt` confirmed `Sitemap: https://oorunodi.online/sitemap.xml`).
- **Backend Regression Tests (`pytest -v`):** **34/34 passed** in `1.53s` (with real Resend network calls blocked in pytest; includes new multi-origin production CORS & credential preflight verification).
- **Live Render Backend Connectivity:**
  - `GET https://oorunodi.onrender.com/api/v1/health` → **`200 OK`**, `status: "healthy"`, `supabase: "connected"`, `cloudinary: "connected"`, `environment: "development"` (pre-redeploy).
  - `GET https://oorunodi.onrender.com/api/v1/public/home` → **`200 OK`**, returned all `6` homepage sections.
- **CORS Verification:**
  - Updated FastAPI `CORSMiddleware` logic verified locally (`200 OK` preflight + `Access-Control-Allow-Credentials: true` for `https://oorunodi.online`, `https://www.oorunodi.online`, and explicit `vercel.app` origins; untrusted origins rejected `400`).
  - Live `OPTIONS https://oorunodi.onrender.com/api/v1/auth/me` with `Origin: https://oorunodi.online` currently returned **`400`** because Render has not yet redeployed the updated code and still uses `FRONTEND_URL=http://localhost:3000`.
- **Git & Secrets Check:** Verified `backend/.env` and `frontend/.env.local` are excluded by `.gitignore` (`git check-ignore`). Local commit prepared on `main` (`fix: configure OoruNodi production frontend and Render API integration`); **not pushed** automatically per instructions awaiting your push authorization.

---

## 7. Remaining Manual Deployment Steps

1. Authorize pushing the committed `main` changes to GitHub (`git push origin main`).
2. Update the Render environment variables listed in Section 4 (`APP_ENV=production`, `DEBUG=false`, `FRONTEND_URL`, `ALLOWED_CORS_ORIGINS`, `APP_PUBLIC_URL`) and **redeploy Render** so `https://oorunodi.onrender.com` accepts CORS from `https://oorunodi.online` and sends production Resend links.
3. Import the repository in **Vercel** (`Root Directory: frontend`, `pnpm`, Node `22.x`), add the Section 3 environment variables, and deploy.
4. Once Vercel provides its deployment URL (and after attaching `oorunodi.online` + `www.oorunodi.online`), add the exact Vercel origin to Render's `ALLOWED_CORS_ORIGINS` (redeploying if edited) and add the exact `/auth/callback` URLs in **Supabase → Authentication → URL Configuration**.
5. Smoke-test `https://oorunodi.online` login, tourist/business registration verification email link, password reset, admin MFA, and `https://oorunodi.onrender.com/api/v1/health` CORS preflight after Render + Vercel deploy completes.
