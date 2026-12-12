# OoruNodi — Direct Resend API Integration via Supabase Send Email Auth Hook (No SMTP)

**Project:** OoruNodi — Smart Local Tourism Business Portal  
**Supabase Project Ref:** `ntkcvmtmhilxyqytobkg`  
**Verified Resend Domain:** `oorunodi.online`  
**Local Apps (Not Deployed):** `http://localhost:3000` (Next.js) & `http://localhost:8000` (FastAPI)

---

## 1. Architecture Overview (No SMTP Needed)

OoruNodi separates email delivery into two direct Resend API paths with zero Supabase default SMTP or custom SMTP configuration:

1. **Authentication Emails (Supabase Send Email Auth Hook -> Hosted Edge Function -> Resend HTTPS API):**
   - Browser (`http://localhost:3000`) submits Signup, Resend Verification, Password Recovery, or Email Change to Supabase Auth.
   - Supabase Auth generates its cryptographically signed token/PKCE hash (`token_hash`, `token_new`, `token_hash_new`) and triggers the **Send Email Auth Hook** (`POST https://ntkcvmtmhilxyqytobkg.supabase.co/functions/v1/send-email`).
   - [supabase/functions/send-email/index.ts](file:///d:/OoruNodi/supabase/functions/send-email/index.ts) verifies the **Standard Webhooks** HMAC-SHA256 signature (`SEND_EMAIL_HOOK_SECRET`), builds the official `${SUPABASE_URL}/auth/v1/verify?...` link, renders OoruNodi HTML + plain-text templates from [templates.ts](file:///d:/OoruNodi/supabase/functions/send-email/templates.ts) (zero Supabase branding), and dispatches directly to `https://api.resend.com/emails` using `OoruNodi <auth@oorunodi.online>` (or `security@oorunodi.online` for security alerts).
2. **Application Transactional Emails (FastAPI `EmailService` -> Official Resend Python SDK):**
   - Verified post-verification welcome emails (`POST /api/v1/auth/welcome` -> `welcome_tourist`, `welcome_business` from `welcome@oorunodi.online`), password-changed notifications (`security@oorunodi.online`), and dormant Phase 4/5/7/8 notifications run through [email_service.py](file:///d:/OoruNodi/backend/app/services/email_service.py) with `email_events` idempotency.

---

## 2. Hosted Edge Function Deployment & Auth Hook Activation

*(Required once because Supabase CLI login / Access Token is not stored on this machine.)*

### Step A — Authenticate & Link Supabase CLI
```powershell
cd d:\OoruNodi
npx supabase login
npx supabase link --project-ref ntkcvmtmhilxyqytobkg
```

### Step B — Deploy the `send-email` Edge Function (No JWT Gateway Check)
`verify_jwt = false` is configured in [config.toml](file:///d:/OoruNodi/supabase/config.toml) because Supabase Auth signs the hook using Standard Webhooks HMAC headers rather than a user JWT:
```powershell
npx supabase functions deploy send-email --no-verify-jwt
```

### Step C — Enable the Send Email Auth Hook in Supabase Dashboard
1. Open **Supabase Dashboard -> Authentication -> Hooks**:
   https://supabase.com/dashboard/project/ntkcvmtmhilxyqytobkg/auth/hooks
2. Enable **Send Email Hook**, select **Edge Function**, and choose **`send-email`**.
3. Copy the generated hook secret (`v1,whsec_...`).

### Step D — Configure Edge Function Secrets
```powershell
npx supabase secrets set SEND_EMAIL_HOOK_SECRET="v1,whsec_<paste-hook-secret>"
npx supabase secrets set RESEND_API_KEY="<your-resend-api-key>"
npx supabase secrets set RESEND_FROM_NAME="OoruNodi"
npx supabase secrets set RESEND_SENDING_DOMAIN="oorunodi.online"
npx supabase secrets set EMAIL_FROM_AUTH="auth@oorunodi.online"
npx supabase secrets set EMAIL_FROM_SECURITY="security@oorunodi.online"
npx supabase secrets set APP_PUBLIC_URL="http://localhost:3000"
npx supabase secrets set EMAIL_BRAND_LOGO_URL="https://res.cloudinary.com/dbq1w6izr/image/upload/w_120,c_limit,q_auto/v1797008156/oorunodi/system/branding/oorunodi-karnataka-map.png"
npx supabase secrets set EMAIL_REPLY_TO="OoruNodi@gmail.com"
```
*(Verify in Resend Dashboard that `oorunodi.online` remains Verified and no Custom SMTP toggle is enabled in Supabase Authentication -> SMTP Settings.)*

### Step E — Align Supabase Authentication Rate Limits
Open **Supabase Dashboard -> Authentication -> Rate Limits** (https://supabase.com/dashboard/project/ntkcvmtmhilxyqytobkg/auth/rate-limits) and align with [config.toml](file:///d:/OoruNodi/supabase/config.toml):
- **Emails sent per hour:** `30` (protects Resend quotas while permitting local testing)
- **Sign-ups & Sign-ins / 5 min:** `30`
- **Token verifications / 5 min:** `30`
- **Refresh tokens / 5 min:** `150`

---

## 3. Supported `email_action_type` Flows in `send-email`

- `signup` -> `Verify your email address | OoruNodi` (`Your journey begins here.`)
- `recovery` -> `Reset your OoruNodi password`
- `email_change` -> `Confirm your new OoruNodi email address` (handles `double_confirm_changes=true` token inversion cleanly)
- `invite` -> `Your OoruNodi administrator invitation` (zero passwords, TOTP MFA notice)
- `magiclink` -> `Your OoruNodi sign-in link` (rendered cleanly if enabled)
- `reauthentication` -> `Confirm your identity | OoruNodi` (6-digit security verification OTP)
- `password_changed_notification`, `email_changed_notification_*`, `phone_changed_notification`, `mfa_factor_*` -> Security alert emails via `OoruNodi <security@oorunodi.online>`

---

## 4. Local End-to-End Verification Checklist (After Deploying Hook)

1. Open http://localhost:3000/register/tourist and register a dedicated test address (e.g., `chnmhandi+touristverify@gmail.com` — never modify existing `chnmhandi@gmail.com`).
2. Confirm in https://resend.com/emails that `OoruNodi <auth@oorunodi.online>` sent **`Verify your email address | OoruNodi`** with the Karnataka map logo and no Supabase branding.
3. Click **Verify Email Address** -> confirm `/auth/callback` signs in or redirects to `/login` and FastAPI sends **`Welcome to OoruNodi, your journey starts here!`** from `welcome@oorunodi.online`.
4. Trigger password recovery at http://localhost:3000/forgot-password -> confirm **`Reset your OoruNodi password`** arrives via Resend API and resets cleanly without touching existing admin MFA/accounts.
