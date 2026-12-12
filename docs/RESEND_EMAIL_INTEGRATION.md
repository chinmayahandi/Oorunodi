# OoruNodi — Resend Transactional Email & Supabase Custom SMTP Guide

**Project:** OoruNodi — Smart Local Tourism Business Portal  
**Developer:** Chinmaya Handi  
**Domain:** `oorunodi.online`  
**Verified Sending Domain:** `oorunodi.online` (`status: verified`, region `ap-northeast-1`)  
**Website Language:** English Only  

---

## 1. Local Development Domain Architecture

OoruNodi operates locally without requiring cloud deployment of the frontend or backend:

| Purpose | Local Development | Future Production |
| --- | --- | --- |
| Main Website | `http://localhost:3000` | `https://oorunodi.online` (`www.oorunodi.online`) |
| Backend API | `http://localhost:8000` | `https://api.oorunodi.online` |
| Email Sending Domain | `mail.oorunodi.online` | `mail.oorunodi.online` |

> **Important:** Do not enable production domain redirection while developing locally. Keep `APP_PUBLIC_URL=http://localhost:3000` and Supabase `Site URL` set to `http://localhost:3000`.

---

## 2. Adding & Verifying `mail.oorunodi.online` in Resend

1. Sign in to the [Resend Dashboard](https://resend.com/domains) and select **Add Domain**.
2. Enter the dedicated sending subdomain **`mail.oorunodi.online`** (preferred region closest to your Supabase region, e.g., Mumbai / Tokyo / EU / US).
3. Resend will generate exact DNS verification records in your dashboard (**DKIM** `TXT` record, **SPF** `MX`/`TXT` record under `send.mail` or `mail`, and optional **DMARC** `TXT` record under `_dmarc.mail`).
4. Copy the **exact DNS record names and values displayed in your Resend Dashboard** into your DNS provider for `oorunodi.online` (never invent or hardcode DNS values from templates).
5. Wait for propagation and click **Verify DNS Records** in Resend until status shows **`Verified`**.

> **Outbound Sending Identities Only:** All `@mail.oorunodi.online` addresses are outbound sending identities. Inbound email reception (receiving replies) requires separate MX/inbound routing setup. Configure `EMAIL_REPLY_TO` in `backend/.env` if you want replies routed to a monitored mailbox.

---

## 3. Configured OoruNodi Sender Identities

| Purpose | Sender Header | Environment Variable |
| --- | --- | --- |
| Authentication (Supabase SMTP) | `OoruNodi <auth@oorunodi.online>` | `EMAIL_FROM_AUTH` |
| Post-Verification Welcome | `OoruNodi <welcome@oorunodi.online>` | `EMAIL_FROM_WELCOME` |
| Business Notifications | `OoruNodi <business@oorunodi.online>` | `EMAIL_FROM_BUSINESS` |
| Booking Notifications | `OoruNodi <bookings@oorunodi.online>` | `EMAIL_FROM_BOOKINGS` |
| Payment Notifications | `OoruNodi <payments@oorunodi.online>` | `EMAIL_FROM_PAYMENTS` |
| General Notifications | `OoruNodi <notifications@oorunodi.online>` | `EMAIL_FROM_NOTIFICATIONS` |
| Security Alerts | `OoruNodi <security@oorunodi.online>` | `EMAIL_FROM_SECURITY` |

---

## 4. API Keys & Environment Configuration

Create **two separate restricted Sending Access API keys** inside Resend (**API Keys -> Create API Key -> Permission: Sending access**, restricted to `mail.oorunodi.online`):
1. **Key 1 (FastAPI Backend):** Stored strictly in `backend/.env` as `RESEND_API_KEY`.
2. **Key 2 (Supabase Custom SMTP):** Pasted only inside **Supabase Dashboard -> Authentication -> SMTP Settings -> Password**.

Add these variables to `backend/.env` (never expose any Resend keys via `NEXT_PUBLIC_*` or commit `.env` to Git):

```env
RESEND_API_KEY=<your-fastapi-sending-only-api-key>
RESEND_WEBHOOK_SECRET=
RESEND_FROM_NAME=OoruNodi
RESEND_SENDING_DOMAIN=mail.oorunodi.online
EMAIL_FROM_AUTH=auth@mail.oorunodi.online
EMAIL_FROM_WELCOME=welcome@mail.oorunodi.online
EMAIL_FROM_BUSINESS=business@mail.oorunodi.online
EMAIL_FROM_BOOKINGS=bookings@mail.oorunodi.online
EMAIL_FROM_PAYMENTS=payments@mail.oorunodi.online
EMAIL_FROM_NOTIFICATIONS=notifications@mail.oorunodi.online
EMAIL_FROM_SECURITY=security@mail.oorunodi.online
EMAIL_ENABLED=true
EMAIL_TIMEOUT_SECONDS=10
APP_PUBLIC_URL=http://localhost:3000
PRODUCTION_APP_URL=https://oorunodi.online
EMAIL_BRAND_LOGO_URL=https://res.cloudinary.com/dbq1w6izr/image/upload/w_120,c_limit,q_auto/v1797008156/oorunodi/system/branding/oorunodi-karnataka-map.png
EMAIL_REPLY_TO=
```

---

## 5. Supabase Custom SMTP & Authentication Templates Setup

### A. Supabase Custom SMTP Settings
In **Supabase Dashboard -> Project Settings / Authentication -> SMTP Settings**:
- **Enable Custom SMTP:** `ON`
- **Sender Name:** `OoruNodi`
- **Sender Email:** `auth@mail.oorunodi.online`
- **Host:** `smtp.resend.com`
- **Port:** `465`
- **Username:** `resend`
- **Password:** `<your-separate-supabase-sending-only-api-key>`
- **Rate Limits:** Align hourly/per-minute authentication email limits under **Authentication -> Rate Limits** with your Resend plan quota (for Resend free/starter tiers, keep email rate limits conservative, e.g., 30–60/hour during testing).
- **Disable Click Tracking for Auth Emails:** Ensure Resend click/open link tracking is **disabled** on the domain or SMTP configuration so `{{ .ConfirmationURL }}` authentication links are never rewritten.

### B. Supabase Authentication URL Allowlist (Localhost)
In **Supabase Dashboard -> Authentication -> URL Configuration**:
- **Site URL:** `http://localhost:3000`
- **Redirect URLs (Allowlist):**
  - `http://localhost:3000/auth/callback`
  - `http://localhost:3000/reset-password`
  - `http://127.0.0.1:3000/auth/callback`
  - `http://127.0.0.1:3000/reset-password`

*(When deploying later to production, add `https://oorunodi.online/auth/callback` and `https://oorunodi.online/reset-password`, and switch `Site URL` only upon production launch.)*

### C. Supabase Email Templates
In **Supabase Dashboard -> Authentication -> Emails / Templates**, paste each file from `supabase/templates/`:

| Supabase Template | Subject | Local Template File |
| --- | --- | --- |
| **Confirm signup** | `Verify your email address \| OoruNodi` | [confirmation.html](file:///d:/OoruNodi/supabase/templates/confirmation.html) |
| **Reset password** | `Reset your OoruNodi password` | [recovery.html](file:///d:/OoruNodi/supabase/templates/recovery.html) |
| **Change email address** | `Confirm your email address change \| OoruNodi` | [email_change.html](file:///d:/OoruNodi/supabase/templates/email_change.html) |
| **Invite user** | `Your OoruNodi administrator invitation` | [invitation.html](file:///d:/OoruNodi/supabase/templates/invitation.html) |

All four templates preserve Supabase GoTrue variables (`{{ .ConfirmationURL }}`, `{{ .Email }}`, `{{ .NewEmail }}`, `{{ .SiteURL }}`), contain zero JavaScript, reference only the verified public HTTPS Cloudinary logo URL (never `localhost` image paths), and never include passwords.

---

## 6. Database Email Tracking & RLS Migration

Apply [202612110012_email_tracking_and_outbox.sql](file:///d:/OoruNodi/supabase/migrations/202612110012_email_tracking_and_outbox.sql) in the **Supabase SQL Editor**:
- Creates `public.email_events` (idempotent outbox + tracking states: `pending`, `accepted`, `delivered`, `failed`, `bounced`, `complained`) and `public.email_delivery_logs`.
- Stores only event metadata, Resend message IDs, attempt counts, and redacted failure strings — **never** stores passwords, verification tokens, or complete recovery URLs.
- Enforces RLS (`auth.uid() = user_id OR public.is_verified_admin()`), `ON DELETE RESTRICT`, and revokes client write access from `anon` and `authenticated`.

---

## 7. Backend Email Service, Welcome Flow & Webhook Preparation

- **SDK Client:** [resend_client.py](file:///d:/OoruNodi/backend/app/integrations/resend_client.py) configures official `resend` SDK timeouts (`EMAIL_TIMEOUT_SECONDS`), bounded retries (`EMAIL_MAX_RETRIES`), domain diagnostics, and Svix HMAC-SHA256 webhook signature verification (`verify_resend_webhook_signature`).
- **Template Renderer & HTML Safety:** [email_templates.py](file:///d:/OoruNodi/backend/app/services/email_templates.py) + `backend/app/templates/emails/` (`base.html`, `welcome_tourist.html`, `welcome_business.html`, `notification.html`) escape dynamic content with `html.escape`, attach plain-text alternatives, and reuse one responsive brand layout.
- **Transactional Service & Future Hooks:** [email_service.py](file:///d:/OoruNodi/backend/app/services/email_service.py) validates recipient emails, prevents CR/LF header injection, enforces DB idempotency, recovers `pending` retryable outbox jobs in a non-blocking daemon thread at backend startup ([main.py](file:///d:/OoruNodi/backend/app/main.py)), and exposes prepared service methods for Phases 4, 5, 7, and 8.
- **Post-Verification Welcome Flow:** Triggered safely after email confirmation (`account_status == "active"`) via authenticated `POST /api/v1/auth/welcome` in FastAPI `BackgroundTasks` (called non-blockingly from [auth/callback/route.ts](file:///d:/OoruNodi/frontend/src/app/auth/callback/route.ts) and [use-auth.tsx](file:///d:/OoruNodi/frontend/src/hooks/use-auth.tsx)) with `idempotency_key=welcome:<user_id>` so duplicate welcome emails never happen and login is never blocked.
- **Admin Controls & Prepared Webhook Endpoint:**
  - `GET /api/v1/admin/email/status`, `POST /api/v1/admin/email/test`, and `POST /api/v1/admin/email/process-pending` require MFA (`aal2`) + `admin` role + rate limiting.
  - `POST /api/v1/webhooks/resend` verifies Svix signatures and deduplicates via `svix-id` (`provider_event_id`). Because the app runs locally on `http://localhost:8000`, Resend webhooks cannot directly reach localhost until deployed to `https://api.oorunodi.online` or forwarded via an authorized HTTPS tunnel.

---

## 8. Verification Status & Remaining Manual Steps

- **Automated Verification:** Verified via `pytest` (`test_email_service.py`, `test_migrations.py`, `test_security_rbac.py`), frontend `tsc --noEmit`, `eslint .`, `vitest run`, and `next build`.
- **Blocked / Manual Steps Pending User Credentials & Dashboard Access:**
  1. Verify DNS records for `mail.oorunodi.online` in Resend Dashboard.
  2. Set `RESEND_API_KEY` (and optional `EMAIL_REPLY_TO`) in `backend/.env`.
  3. Enable Supabase Custom SMTP (`smtp.resend.com:465`) with the separate Supabase SMTP API key and paste the 4 HTML templates from `supabase/templates/` into Supabase Dashboard.
  4. Run `supabase/migrations/202612110012_email_tracking_and_outbox.sql` in Supabase SQL Editor.
  5. After completing steps 1–4, send a live test email via `POST /api/v1/admin/email/test` and test real signup verification, password reset, and single welcome delivery locally.
