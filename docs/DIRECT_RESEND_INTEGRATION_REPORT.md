# OoruNodi — Direct Resend API Integration & Verification Report

**Project:** OoruNodi — Smart Local Tourism Business Portal  
**Developer:** Chinmaya Handi  
**Verified Sending Domain:** `oorunodi.online`  
**Email Delivery Provider:** Resend (Official Python SDK `resend==2.57.1` managed directly by FastAPI)  
**Environment:** Local Development (`http://localhost:3000`, `http://localhost:8000`)  
**Website Language:** English Only  
**Report Date:** 2026-12-12  

---

## 1. Final Authentication & Email Architecture

- **Next.js (`frontend`):** Collects registration, resend-verification, and forgot-password requests and forwards them to FastAPI (`POST /api/v1/auth/register`, `POST /api/v1/auth/resend-verification`, `POST /api/v1/auth/forgot-password`). Preserves Supabase `signInWithPassword`, `signOut`, `refreshSession`, `verifyOtp`, and Admin TOTP MFA (`aal2`). Future deployment: **Vercel** (`https://oorunodi.online`).
- **FastAPI (`backend`):** Validates inputs, enforces per-IP and per-account abuse rate limits + optional Turnstile CAPTCHA, calls Supabase Auth Admin `generate_link()` to obtain cryptographic tokens, renders OoruNodi HTML + plain-text templates, and sends directly via the official Resend Python SDK (`EmailService`). Future deployment: **Render**.
- **Supabase PostgreSQL & Auth:** Stores users, profiles, roles, RLS policies, `email_events`, and `email_delivery_logs`; generates and verifies cryptographic `hashed_token` links via `/auth/callback`. **No Supabase Custom SMTP, Send Email Auth Hook, or Edge Functions are used.**
- **Cloudinary:** Hosts the OoruNodi Karnataka map brand logo (`https://res.cloudinary.com/dbq1w6izr/image/upload/w_120,c_limit,q_auto/v1797008156/oorunodi/system/branding/oorunodi-karnataka-map.png`).

---

## 2. Updated Backend API Endpoints

| Method | Endpoint | Auth / Guard | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Public + Rate-limited + Optional CAPTCHA | Creates unconfirmed `tourist`/`business_owner` via `generate_link(type="signup")` and sends `auth@oorunodi.online` verification email via Resend (`409` on duplicate/unconfirmed accounts; rejects `admin` role `422`) |
| `POST` | `/api/v1/auth/resend-verification` | Public + Rate-limited + Optional CAPTCHA | Resends `type="signup"` (`password=""`, preserves user's password) verification email ONLY for `pending_verification` accounts with enumeration-safe `200` response |
| `POST` | `/api/v1/auth/forgot-password` | Public + Rate-limited + Optional CAPTCHA | Generates `generate_link(type="recovery")` and dispatches `Reset your OoruNodi password` via Resend with enumeration-safe `200` response |
| `POST` | `/api/v1/auth/change-email` | Authenticated JWT | Generates `email_change_current` & `email_change_new` tokens and sends double-confirm Resend emails |
| `POST` | `/api/v1/auth/welcome` | Authenticated JWT | Dispatches one-time `welcome_tourist` or `welcome_business` email (`welcome@oorunodi.online`) after verification using `welcome:<user_id>` idempotency |
| `POST` | `/api/v1/auth/password-changed` | Authenticated JWT | Dispatches `Your OoruNodi password has been updated` (`security@oorunodi.online`) only after verified password recovery update |
| `POST` | `/api/v1/admin/invitations` | Admin + MFA (`aal2`) + Rate-limited | Generates `generate_link(type="invite")` and sends invitation via Resend without emailing passwords |
| `GET` / `POST` | `/api/v1/admin/email/status`, `/test`, `/process-pending` | Admin + MFA (`aal2`) | Resend domain check, MFA-gated admin test, and pending outbox job recovery |

---

## 3. Premium Email Templates & Dynamic Recipient Fix

- **Hardcoded Recipient Cleanup Completed:**
  - Removed `EMAIL_TEST_RECIPIENT` from [config.py](file:///d:/OoruNodi/backend/app/core/config.py), [conftest.py](file:///d:/OoruNodi/backend/tests/conftest.py), [backend/.env.example](file:///d:/OoruNodi/backend/.env.example), and `backend/.env`.
  - Updated [send_test_emails.py](file:///d:/OoruNodi/backend/scripts/send_test_emails.py) to require explicit `--to` and `--name` CLI parameters (removed static `"Chinmaya"` names).
  - Verified zero `TEST_EMAIL`, `DEFAULT_RECIPIENT`, `onboarding@resend.dev`, or hardcoded developer addresses inside `backend/app/` and `frontend/src/`.
- **Implemented English-Only Templates ([base.html](file:///d:/OoruNodi/backend/app/templates/emails/base.html), [welcome_tourist.html](file:///d:/OoruNodi/backend/app/templates/emails/welcome_tourist.html), [welcome_business.html](file:///d:/OoruNodi/backend/app/templates/emails/welcome_business.html), [notification.html](file:///d:/OoruNodi/backend/app/templates/emails/notification.html), [email_templates.py](file:///d:/OoruNodi/backend/app/services/email_templates.py)):**
  - Email verification (`Verify your email address | OoruNodi`, Heading: `Your journey begins here.`, includes user's full name, registered email, `Tourist Account` / `Business Partner Account`, and callback verification link)
  - Tourist welcome (`Welcome to OoruNodi, your journey starts here!`)
  - Business owner welcome (`Welcome to OoruNodi Business`, clarifies onboarding is separate from business approval)
  - Password recovery (`Reset your OoruNodi password`)
  - Password changed security notification (`Your OoruNodi password has been updated`)
  - Email address change (`Confirm your new OoruNodi email address`)
  - Authorized administrator invitation (`Your OoruNodi administrator invitation`)
  - Dormant Phase 4, 5, 7, and 8 business/service/booking/payment/support templates

---

## 4. Actual Live Email Testing & Resend Delivery Results

All actual application emails below were sent dynamically to the intended user addresses through FastAPI + Resend SDK and confirmed **`delivered`** in Resend's `Emails.list()` API (zero default Supabase emails sent):

| Recipient | Workflow Tested | Sender | Subject | Resend Message ID | Resend Status |
| --- | --- | --- | --- | --- | --- |
| `chinmayahandi2007@gmail.com` | Live browser Forgot Password (`/forgot-password`) | `OoruNodi <auth@oorunodi.online>` | `Reset your OoruNodi password` | Logged (`10:03:07 UTC`) | **`delivered`** |
| `chinmayahandi2007@gmail.com` | Live post-verification Welcome (`/auth/welcome`) | `OoruNodi <welcome@oorunodi.online>` | `Welcome to OoruNodi, your journey starts here!` | Logged (`10:03:30 UTC`) | **`delivered`** |
| `chinmayahandi2007@gmail.com` | Live Password Changed Alert (`/auth/password-changed`) | `OoruNodi <security@oorunodi.online>` | `Your OoruNodi password has been updated` | Logged (`10:04:24 UTC`) | **`delivered`** |
| `chnmhandi@gmail.com` | FastAPI Password Recovery (`chnmhandi@gmail.com` password untouched) | `OoruNodi <auth@oorunodi.online>` | `Reset your OoruNodi password` | `01a269bd-9bae-7650-a93d-0b66d45a290a` | **`delivered`** |
| `chnmhandi+touristlive20261212@gmail.com` | Tourist Signup (`Live Test Tourist`) | `OoruNodi <auth@oorunodi.online>` | `Verify your email address \| OoruNodi` | `01a269bd-a581-7cbe-910d-a176646dab01` | **`delivered`** |
| `chnmhandi+touristlive20261212@gmail.com` | Verification Resend (`signup` link preserving password) | `OoruNodi <auth@oorunodi.online>` | `Verify your email address \| OoruNodi` | `01a269bd-b03d-70a5-9592-5f5b36ef1229` | **`delivered`** |
| `chnmhandi+touristlive20261212@gmail.com` | Tourist Welcome after `/auth/callback` verification | `OoruNodi <welcome@oorunodi.online>` | `Welcome to OoruNodi, your journey starts here!` | `01a269bd-cf4d-7c17-8793-d6c58c1b82d9` | **`delivered`** |
| `chnmhandi+touristlive20261212@gmail.com` | Tourist Forgot Password & `/reset-password` callback | `OoruNodi <auth@oorunodi.online>` | `Reset your OoruNodi password` | `01a269bd-f85e-784c-8b47-0516be449d40` | **`delivered`** |
| `chnmhandi+bizlive20261212@gmail.com` | Business Owner Signup (`Live Test Business`) | `OoruNodi <auth@oorunodi.online>` | `Verify your email address \| OoruNodi` | `01a269be-2b04-77a3-b790-c82d987b3991` | **`delivered`** |
| `chnmhandi+bizlive20261212@gmail.com` | Business Owner Welcome after `/auth/callback` verification | `OoruNodi <welcome@oorunodi.online>` | `Welcome to OoruNodi Business` | `01a269be-373b-75cc-b947-2fa643d179ba` | **`delivered`** |

> **Recipient Scope Note:** Verified personalized names (`Live Test Tourist`, `Live Test Business`), exact callback links, login with original password after verification resend, and duplicate welcome prevention (`1` welcome email per verified user). Both temporary `+touristlive20261212` / `+bizlive20261212` test accounts were cleaned up afterward; all existing accounts (`chnmhandi@gmail.com`, `chinmayahandi2007@gmail.com`, `handichinmaya@gmail.com`, `roopahandi55@gmail.com`) remain intact. No unsolicited emails were sent to uninvolved external inboxes.

---

## 5. Automated Test & Security Verification Results

- **Backend Automated Tests (`pytest -v`):** **PASS** (`33/33` passed in `1.27s` with all real Resend SDK network calls blocked by an autouse pytest fixture — covers zero automatic emails on startup/health/retries, `ENABLE_MANUAL_TEST_EMAILS=false` default `403`, dynamic recipients, empty/CRLF rejection, `role=admin` rejection `422`, unconfirmed duplicate overwrite protection `409`, rate limits `429`, invalid Resend API key & timeout handling, token redaction in `email_events`, JWT `ES256` JWKS, RBAC & admin MFA `aal2`, RLS migrations, and public API).
- **Frontend Checks (`tsc.cmd --noEmit`, `eslint.cmd .`, `vitest run`, `pnpm.cmd run build`):** **PASS** (`0` TS/ESLint errors, `15/15` Vitest passed, `42` routes compiled cleanly).
- **Zero Automatic Test/Startup/Refresh Emails Verified:**
  - Removed automatic `_recover_outbox` thread from [main.py](file:///d:/OoruNodi/backend/app/main.py) `lifespan()` so server starts/restarts never dispatch emails automatically.
  - Removed automatic `triggerWelcomeEmail` call from [use-auth.tsx](file:///d:/OoruNodi/frontend/src/hooks/use-auth.tsx) so refreshing the website or opening dashboards never triggers emails (post-verification welcome remains scheduled solely on actual verification in [callback/route.ts](file:///d:/OoruNodi/frontend/src/app/auth/callback/route.ts)).
  - Disabled manual test utilities by default via `ENABLE_MANUAL_TEST_EMAILS=false` (`403 MANUAL_TEST_EMAILS_DISABLED` on `POST /api/v1/admin/email/test`, plus `--authorize-test-send` CLI guard in [send_test_emails.py](file:///d:/OoruNodi/backend/scripts/send_test_emails.py)) and excluded synthetic/test jobs from retries and outbox recovery (`0` pending test jobs in `email_events`).
- **Supabase Default Email & Edge Function Cleanup:**
  - Removed obsolete `supabase/functions/send-email/`, `supabase/templates/`, `frontend/tests/send-email-hook.test.ts`, and `docs/RESEND_SEND_EMAIL_HOOK.md`.
  - Probed `https://ntkcvmtmhilxyqytobkg.supabase.co/functions/v1/send-email` -> `404 NOT_FOUND` (no Edge Function or Send Email Auth Hook deployed).
  - Updated [auth.service.ts](file:///d:/OoruNodi/frontend/src/services/auth.service.ts) and [RoleRegistrationForm.tsx](file:///d:/OoruNodi/frontend/src/components/auth/RoleRegistrationForm.tsx) so zero reachable frontend workflows call `supabase.auth.signUp()`, `resetPasswordForEmail()`, `resend()`, or OTP mailers.
  - Note: Authenticated Supabase client `updateUser({ email })` (not currently exposed in UI) should route via `POST /api/v1/auth/change-email` whenever profile email-editing UI is added.
- **Administrator Login & MFA Verification:** Admin login/MFA TOTP (`aal2`) enforcement verified via automated `test_security_rbac.py` (**PASS**); interactive browser sign-in with Chinmaya's admin credentials **NOT TESTED** to avoid touching existing admin password/credentials.

---

## 6. Files Created & Modified

- **Created:** [auth.py (schemas)](file:///d:/OoruNodi/backend/app/schemas/auth.py), [auth_email_service.py](file:///d:/OoruNodi/backend/app/services/auth_email_service.py), [DIRECT_RESEND_INTEGRATION_REPORT.md](file:///d:/OoruNodi/docs/DIRECT_RESEND_INTEGRATION_REPORT.md)
- **Modified:** [config.py](file:///d:/OoruNodi/backend/app/core/config.py), [rate_limit.py](file:///d:/OoruNodi/backend/app/core/rate_limit.py), [supabase.py](file:///d:/OoruNodi/backend/app/integrations/supabase.py), [email_repository.py](file:///d:/OoruNodi/backend/app/repositories/email_repository.py), [email_service.py](file:///d:/OoruNodi/backend/app/services/email_service.py), [auth.py (v1 API)](file:///d:/OoruNodi/backend/app/api/v1/auth.py), [admin.py](file:///d:/OoruNodi/backend/app/api/v1/admin.py), [backend/.env.example](file:///d:/OoruNodi/backend/.env.example), `backend/.env` (untracked), [send_test_emails.py](file:///d:/OoruNodi/backend/scripts/send_test_emails.py), [conftest.py](file:///d:/OoruNodi/backend/tests/conftest.py), [test_email_service.py](file:///d:/OoruNodi/backend/tests/test_email_service.py), [auth.service.ts](file:///d:/OoruNodi/frontend/src/services/auth.service.ts), [RoleRegistrationForm.tsx](file:///d:/OoruNodi/frontend/src/components/auth/RoleRegistrationForm.tsx), [forgot-password/page.tsx](file:///d:/OoruNodi/frontend/src/app/(auth)/forgot-password/page.tsx), [tsconfig.json](file:///d:/OoruNodi/frontend/tsconfig.json), [config.toml](file:///d:/OoruNodi/supabase/config.toml), [RESEND_EMAIL_INTEGRATION.md](file:///d:/OoruNodi/docs/RESEND_EMAIL_INTEGRATION.md)
- **Removed:** `supabase/functions/send-email/*`, `supabase/templates/*`, `frontend/tests/send-email-hook.test.ts`, `docs/RESEND_SEND_EMAIL_HOOK.md`

---

## 7. Remaining Manual Steps

1. Confirm in **Supabase Dashboard -> Authentication -> Hooks** that **Send Email Hook** remains disabled (and **Custom SMTP** remains disabled).
2. Keep **Authentication -> Providers -> Email** enabled (with Confirm Email ON) so `generate_link()` and `verifyOtp()` continue working.
3. For future production deployment on **Render** & **Vercel**, set `APP_PUBLIC_URL=https://oorunodi.online`, `RESEND_API_KEY`, `SUPABASE_*`, and `CLOUDINARY_*` in Render and `NEXT_PUBLIC_*` variables in Vercel.
