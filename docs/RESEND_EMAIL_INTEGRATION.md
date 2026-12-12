# OoruNodi — Direct Resend API Email Architecture Guide

**Project:** OoruNodi — Smart Local Tourism Business Portal  
**Verified Resend Domain:** `oorunodi.online`  
**Email Delivery Provider:** Resend (Official Python SDK via FastAPI only — zero Supabase SMTP, zero Auth Hooks, zero Edge Functions)  
**Local URLs:** `http://localhost:3000` (Next.js) & `http://localhost:8000` (FastAPI)  
**Production Deployment Targets:** Vercel (`https://oorunodi.online`) & Render (`api.oorunodi.online`)

---

## 1. Final Email & Authentication Architecture

- **Supabase Auth (`auth.users`, `/auth/v1/verify`, `/auth/v1/token`, MFA, JWT):** Handles user identity, password hashing, `generate_link()` cryptographic confirmation/recovery/email-change/invite tokens, `verifyOtp()` verification, session management, and TOTP administrator MFA (`aal2`).
- **FastAPI (`AuthEmailService` + `EmailService`):** Orchestrates registration, verification resend, password recovery, email change, admin invitations, post-verification welcome emails, and password-changed security alerts directly using `supabase.auth.admin.generate_link()` + official `resend` Python SDK.
- **Dynamic Recipients Only:** Every email is sent exclusively to the validated recipient email entered by the user (for registration/recovery) or retrieved from trusted PostgreSQL/session records (for welcome/security notifications). No test recipient override exists in application settings.

---

## 2. Backend Environment Variables (`backend/.env`)

```env
RESEND_API_KEY=<server-side-sending-only-api-key>
RESEND_FROM_NAME=OoruNodi
RESEND_SENDING_DOMAIN=oorunodi.online
EMAIL_PROVIDER=resend
EMAIL_ENABLED=true
EMAIL_FROM_AUTH=auth@oorunodi.online
EMAIL_FROM_WELCOME=welcome@oorunodi.online
EMAIL_FROM_BUSINESS=business@oorunodi.online
EMAIL_FROM_BOOKINGS=bookings@oorunodi.online
EMAIL_FROM_PAYMENTS=payments@oorunodi.online
EMAIL_FROM_NOTIFICATIONS=notifications@oorunodi.online
EMAIL_FROM_SECURITY=security@oorunodi.online
EMAIL_TIMEOUT_SECONDS=10
APP_PUBLIC_URL=http://localhost:3000
PRODUCTION_APP_URL=https://oorunodi.online
EMAIL_BRAND_LOGO_URL=https://res.cloudinary.com/dbq1w6izr/image/upload/w_120,c_limit,q_auto/v1797008156/oorunodi/system/branding/oorunodi-karnataka-map.png
EMAIL_REPLY_TO=OoruNodi@gmail.com
AUTH_EMAIL_PER_IP_LIMIT=15
AUTH_EMAIL_PER_ACCOUNT_LIMIT=5
AUTH_EMAIL_WINDOW_SECONDS=900
CAPTCHA_ENABLED=false
TURNSTILE_SECRET_KEY=
```

*(Never set `RESEND_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in `frontend/.env.local` or `NEXT_PUBLIC_*` variables. Set them only in Render for production backend deployment and keep public `NEXT_PUBLIC_*` variables in Vercel.)*

---

## 3. Standalone Preview Script (Development Only)

Preview templates can be tested explicitly via `--to` without modifying application routing:
```powershell
cd d:\OoruNodi\backend
.\.venv\Scripts\python.exe scripts\send_test_emails.py --to <authorized-email> --name "Preview User"
```
