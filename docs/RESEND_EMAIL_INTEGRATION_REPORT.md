# OoruNodi — Resend Email Integration & Verification Report

**Project:** OoruNodi — Smart Local Tourism Business Portal  
**Founder:** Chinmaya Handi  
**Domain:** `oorunodi.online`  
**Email Provider:** Resend (Official Python SDK `resend==2.57.1` + Supabase Custom SMTP target)  
**Test Recipient:** `chnmhandi@gmail.com`  
**Environment:** Local Development (`http://localhost:3000`, `http://localhost:8000`)  
**Website Language:** English Only  
**Phase:** Phase 3.1 — Email Integration  
**Report Date:** 2026-12-12  

---

## Overall Integration Status Summary

| Area | Status | Notes |
| --- | --- | --- |
| Resend Sending Domain (`oorunodi.online`) | **PASS** | Verified in Resend (`ap-northeast-1`, sending enabled, open/click tracking disabled) |
| Backend Resend API Configuration | **PASS** | `RESEND_API_KEY` active server-side (`integrations_configured.resend = true`) |
| 8 `[TEST]` Template Previews via Resend | **PASS** | All 8 emails accepted & confirmed `last_event: delivered` in Resend logs |
| Supabase `email_events` & `email_delivery_logs` Tables | **PASS** | Present and accessible via service role in live Supabase |
| Auth Signup / Token / Callback / Password-Changed Code | **PASS** | Tested callback error handling, open-redirect guard, and unauth `401` enforcement |
| Supabase Custom SMTP (`smtp.resend.com:465`) | **BLOCKED** | Live signup probe did **not** appear in Resend `Emails.list()` — Supabase Dashboard Custom SMTP still needs manual activation |
| Live Supabase SMTP Verification & Recovery Inbox Flow | **BLOCKED** | Waiting for manual Supabase Dashboard Custom SMTP activation |
| Live Existing Account Logins (Tourist / Business / Admin MFA) | **NOT TESTED** | Passwords for existing user accounts not modified or prompted; RBAC/MFA verified via automated `pytest` |

*(Per policy: integration is reported honestly with **BLOCKED** remaining dashboard configuration rather than falsely marked complete until live Supabase Custom SMTP routing is switched on.)*

---

## 1. Previous vs. New Email Delivery Configuration

- **Previous Configuration:** Supabase built-in default auth mailer with no backend transactional SDK, no Resend credentials configured in `backend/.env`, no branded HTML templates in Supabase, and placeholder `mail.oorunodi.online` sender addresses.
- **New Resend Configuration (`backend/.env`):**
  - `EMAIL_PROVIDER=resend`
  - `EMAIL_ENABLED=true`
  - `EMAIL_WEBHOOKS_ENABLED=false` (public webhooks remain disabled in local phase)
  - `RESEND_FROM_NAME=OoruNodi`
  - `RESEND_SENDING_DOMAIN=oorunodi.online` (updated from unverified `mail.oorunodi.online` to match actual Resend dashboard verification)
  - `EMAIL_FROM_AUTH=auth@oorunodi.online`
  - `EMAIL_FROM_WELCOME=welcome@oorunodi.online`
  - `EMAIL_FROM_BUSINESS=business@oorunodi.online`
  - `EMAIL_FROM_BOOKINGS=bookings@oorunodi.online`
  - `EMAIL_FROM_PAYMENTS=payments@oorunodi.online`
  - `EMAIL_FROM_NOTIFICATIONS=notifications@oorunodi.online`
  - `EMAIL_FROM_SECURITY=security@oorunodi.online`
  - `EMAIL_BRAND_LOGO_URL=https://res.cloudinary.com/dbq1w6izr/image/upload/w_120,c_limit,q_auto/v1797008156/oorunodi/system/branding/oorunodi-karnataka-map.png`
  - `EMAIL_REPLY_TO=OoruNodi@gmail.com`
  - `EMAIL_TEST_RECIPIENT=chnmhandi@gmail.com` (dev script configuration only; production code never redirects real users' emails to the test recipient)

---

## 2. Verified Sending Domain & Backend Resend API Status

- **Resend `Domains.list()` Result:** **PASS**
  - Domain: `oorunodi.online` (`id: deac1cd2-c2c9-461d-b712-7047101aee1a`)
  - Verification Status: `verified`
  - Capabilities: `sending: enabled`, `receiving: disabled`
  - Link/Open Tracking: `open_tracking: False`, `click_tracking: False` (auth links protected against rewriting)
  - Region: `ap-northeast-1`
- **FastAPI Health (`GET /api/v1/health`):** **PASS** (`200 OK`, `integrations_configured = {"supabase": true, "cloudinary": true, "resend": true, "razorpay": false, "gemini": false}`).
- **Note on Subdomain (`mail.oorunodi.online`):** Only `oorunodi.online` is currently verified in Resend; `mail.oorunodi.online` is not registered/verified, so all sender identities were aligned cleanly to `@oorunodi.online`.

---

## 3. Supabase Custom SMTP Status — **BLOCKED (Manual Dashboard Action Required)**

A live signup probe (`chnmhandi+smtpprobe1@gmail.com`, cleaned up immediately afterward without modifying `chnmhandi@gmail.com`) succeeded in Supabase Auth (`SIGNUP_PROBE: True`), then checked `resend.Emails.list()` after 5 seconds: **`NEW_RESEND_EMAILS_AFTER_SIGNUP: []`**. This proves Supabase Auth is still sending via its built-in default mailer rather than Resend SMTP.

**Required Manual Steps in Supabase Dashboard:**
1. Open **Supabase Dashboard -> Authentication -> SMTP Settings -> Enable Custom SMTP**:
   - **Host:** `smtp.resend.com`
   - **Port:** `465`
   - **Username:** `resend`
   - **Password:** Your dedicated Resend **Sending-only** API key (recommended separate key for Supabase SMTP)
   - **Sender Name:** `OoruNodi`
   - **Sender Email:** `auth@oorunodi.online` (must use verified domain `oorunodi.online`)
2. Open **Supabase Dashboard -> Authentication -> URL Configuration**:
   - **Site URL:** `http://localhost:3000`
   - **Redirect URLs:** `http://localhost:3000/auth/callback`, `http://localhost:3000/reset-password`, `http://127.0.0.1:3000/auth/callback`, `http://127.0.0.1:3000/reset-password`
3. Open **Supabase Dashboard -> Authentication -> Email Templates** and paste:
   - **Confirm signup** (`Verify your email address | OoruNodi`): [confirmation.html](file:///d:/OoruNodi/supabase/templates/confirmation.html)
   - **Reset password** (`Reset your OoruNodi password`): [recovery.html](file:///d:/OoruNodi/supabase/templates/recovery.html)
   - **Change email address** (`Confirm your new OoruNodi email address`): [email_change.html](file:///d:/OoruNodi/supabase/templates/email_change.html)
   - **Invite user** (`Your OoruNodi administrator invitation`): [invitation.html](file:///d:/OoruNodi/supabase/templates/invitation.html)

---

## 4. Premium Templates Created

All templates follow the OoruNodi brand palette (`#064E3B`, `#126B45`, `#F5B700`, `#FFF9EF`, `#FFFFFF`, `#172B24`, `#64748B`), table-based responsive `600px` HTML + inline CSS + plain-text alternatives, English-only copy, zero dev metadata, and verified public HTTPS Cloudinary logo framing:

- **Supabase Auth Templates (`supabase/templates/`):**
  - `confirmation.html` — Subject: `Verify your email address | OoruNodi` / Heading: `Your journey begins here.` (`{{ .ConfirmationURL }}`)
  - `recovery.html` — Subject: `Reset your OoruNodi password` (`{{ .ConfirmationURL }}`)
  - `email_change.html` — Subject: `Confirm your new OoruNodi email address` (`{{ .ConfirmationURL }}`, `{{ .Email }}`, `{{ .NewEmail }}`)
  - `invitation.html` — Subject: `Your OoruNodi administrator invitation` (`{{ .ConfirmationURL }}`, zero passwords, MFA reminder)
- **FastAPI Transactional Templates (`backend/app/templates/emails/` + [email_templates.py](file:///d:/OoruNodi/backend/app/services/email_templates.py)):**
  - `base.html` — Shared header, heritage gold accent bar, medallion logo frame, responsive card container, and branded footer.
  - `welcome_tourist.html` — Subject: `Welcome to OoruNodi, your journey starts here!` (triggered idempotently after email verification only).
  - `welcome_business.html` — Subject: `Welcome to OoruNodi Business` (triggered idempotently after email verification; clarifies onboarding is separate from business approval).
  - `notification.html` — Shared layout powering `send_password_changed_email` (`Your OoruNodi password has been updated` via `security@oorunodi.online`) plus prepared dormant Phase 4, 5, 7, and 8 templates.
- **Magic Link / OTP:** Not added (`NOT APPLICABLE` — passwordless login is intentionally absent from OoruNodi's authentication configuration).

---

## 5. Actual Resend Test Email Previews & Delivery Logs (`chnmhandi@gmail.com`)

Executed sequentially via development-only script [send_test_emails.py](file:///d:/OoruNodi/backend/scripts/send_test_emails.py):

| # | Category | Sender | Subject | Resend Message ID | Submitted (UTC) | Provider Acceptance | Resend `last_event` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `notifications` | `OoruNodi <notifications@oorunodi.online>` | `[TEST] Resend connection check \| OoruNodi` | `01a26975-6c9f-7b10-a28f-6a549856f7f5` | `2026-12-12T08:53:49Z` | Accepted (`200`) | **`delivered`** |
| 2 | `welcome` | `OoruNodi <welcome@oorunodi.online>` | `[TEST] Welcome to OoruNodi, your journey starts here!` | `01a26975-76a0-78bb-8891-5f7f1dd03ccb` | `2026-12-12T08:53:51Z` | Accepted (`200`) | **`delivered`** |
| 3 | `welcome` | `OoruNodi <welcome@oorunodi.online>` | `[TEST] Welcome to OoruNodi Business` | `01a26975-81df-71b1-81b7-744ea26e8918` | `2026-12-12T08:53:53Z` | Accepted (`200`) | **`delivered`** |
| 4 | `auth` | `OoruNodi <auth@oorunodi.online>` | `[TEST] Verify your email address \| OoruNodi` | `01a26975-9293-7d02-9424-996fd25c27d1` | `2026-12-12T08:53:56Z` | Accepted (`200`) | **`delivered`** |
| 5 | `auth` | `OoruNodi <auth@oorunodi.online>` | `[TEST] Reset your OoruNodi password` | `01a26975-a1c2-7cb9-b20d-bfe6a952c3e9` | `2026-12-12T08:54:02Z` | Accepted (`200`) | **`delivered`** |
| 6 | `security` | `OoruNodi <security@oorunodi.online>` | `[TEST] Your OoruNodi password has been updated` | `01a26975-b8e9-74f1-bea8-f473b9b46156` | `2026-12-12T08:54:06Z` | Accepted (`200`) | **`delivered`** |
| 7 | `business` | `OoruNodi <business@oorunodi.online>` | `[TEST] [PREVIEW] Business approved on OoruNodi: Sample Malnad Stay` | `01a26975-c35b-79bc-b1f3-156a406d2151` | `2026-12-12T08:54:10Z` | Accepted (`200`) | **`delivered`** |
| 8 | `bookings` | `OoruNodi <bookings@oorunodi.online>` | `[TEST] [PREVIEW] Booking confirmed (PREVIEW-0001) \| OoruNodi` | `01a26975-d1cd-7b22-ab4e-9c7913fd08b0` | `2026-12-12T08:54:14Z` | Accepted (`200`) | **`delivered`** |

> Please confirm visual rendering of those 8 `[TEST]` messages inside your `chnmhandi@gmail.com` inbox on desktop and mobile.

---

## 6. Authentication Workflow, Security, Performance & Test Results

- **Authentication Workflow Checks:**
  - Auth Callback Invalid Link (`/auth/callback?token_hash=invalid_tok&type=signup`): **PASS** (`307 -> /verify-email?error=...`).
  - Open Redirect Guard (`/auth/callback?next=https://evil.example`): **PASS** (`307 -> /verify-email?error=...`).
  - Protected Route Isolation (`/tourist`, `/business`, `/admin`): **PASS** (`307 -> /login` or `/admin/login`).
  - Unauthenticated Auth Email Triggers (`/api/v1/auth/welcome`, `/api/v1/auth/password-changed`): **PASS** (`401`).
  - Resend SMTP Live Verification / Password Recovery Inbox Delivery / Existing Account Logins & Admin MFA UI: **BLOCKED / NOT TESTED** (blocked on Supabase Dashboard Custom SMTP toggle for real SMTP verification/recovery emails; existing user passwords untouched and not entered interactively).
- **Security & Duplicate Email Prevention:**
  - `backend/.env` excluded via `.gitignore`; `backend/.env.example` sanitized with empty secret placeholders; zero secrets in `frontend/src`.
  - Webhooks disabled locally (`EMAIL_WEBHOOKS_ENABLED=false` -> `POST /api/v1/webhooks/resend` returns `503`).
  - No unrestricted public email endpoint; admin email endpoints enforce `require_admin_with_mfa` (`401`/`403`) + `admin_rate_limiter`.
  - Duplicate welcome prevention (`welcome:<user_id>`) & CRLF header injection rejection verified in `test_email_service.py` (**PASS**).
- **Website Performance & Builds:**
  - Live homepage (`http://127.0.0.1:3000/`): **PASS** (`200 OK`, `92.4 ms`).
  - Live Hampi destination (`http://127.0.0.1:3000/destinations/hampi`): **PASS** (`200 OK`, `85.3 ms`).
  - Backend Tests (`pytest -v`): **PASS** (`31/31` passed in `1.34s`).
  - Frontend Checks (`tsc --noEmit`, `eslint .`, `vitest run`, `pnpm run build`): **PASS** (`0` TS/ESLint errors, `15/15` Vitest passed, `42` routes compiled).

---

## 7. Files Created & Modified in Phase 3.1

- **Created:** [send_test_emails.py](file:///d:/OoruNodi/backend/scripts/send_test_emails.py), [RESEND_EMAIL_INTEGRATION_REPORT.md](file:///d:/OoruNodi/docs/RESEND_EMAIL_INTEGRATION_REPORT.md) (plus Resend infrastructure files from commit `91ac028`).
- **Modified:** [config.py](file:///d:/OoruNodi/backend/app/core/config.py), [.env.example](file:///d:/OoruNodi/backend/.env.example), `backend/.env` (untracked), [auth.py](file:///d:/OoruNodi/backend/app/api/v1/auth.py), [webhooks.py](file:///d:/OoruNodi/backend/app/api/v1/webhooks.py), [email_templates.py](file:///d:/OoruNodi/backend/app/services/email_templates.py), [email_service.py](file:///d:/OoruNodi/backend/app/services/email_service.py), [base.html](file:///d:/OoruNodi/backend/app/templates/emails/base.html), [welcome_tourist.html](file:///d:/OoruNodi/backend/app/templates/emails/welcome_tourist.html), [welcome_business.html](file:///d:/OoruNodi/backend/app/templates/emails/welcome_business.html), [confirmation.html](file:///d:/OoruNodi/supabase/templates/confirmation.html), [recovery.html](file:///d:/OoruNodi/supabase/templates/recovery.html), [email_change.html](file:///d:/OoruNodi/supabase/templates/email_change.html), [invitation.html](file:///d:/OoruNodi/supabase/templates/invitation.html), [config.toml](file:///d:/OoruNodi/supabase/config.toml), [conftest.py](file:///d:/OoruNodi/backend/tests/conftest.py), [test_email_service.py](file:///d:/OoruNodi/backend/tests/test_email_service.py), [reset-password/page.tsx](file:///d:/OoruNodi/frontend/src/app/(auth)/reset-password/page.tsx), [auth.service.ts](file:///d:/OoruNodi/frontend/src/services/auth.service.ts), [RESEND_EMAIL_INTEGRATION.md](file:///d:/OoruNodi/docs/RESEND_EMAIL_INTEGRATION.md).
