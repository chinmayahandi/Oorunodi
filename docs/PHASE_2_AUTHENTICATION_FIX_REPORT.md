# OoruNodi — Phase 2 Authentication Fix & Verification Report

**Project:** OoruNodi (ಊರು ನೋಡಿ) — Smart Local Tourism Business Portal  
**Date:** 2026-12-11  
**Scope:** Phase 2 Login, JWT Verification, Registration Trigger, and Session Handling Fixes

---

## 1. Exact Root Cause of the Authentication Failure

1. **Primary Login Failure (`ImmatureSignatureError` — `"Sign-in failed — Invalid or untrusted authentication token"`):**
   - Supabase Auth (`signInWithPassword`) authenticated credentials successfully and issued an `ES256` JWT whose `iat` (issued-at) timestamp matched the Supabase server UTC clock (`Fri, 11 Dec 2026 16:27:03 GMT`, unix `1797006423`).
   - The local Windows machine clock trailed Supabase's Auth server clock by ~2 seconds (unix `1797006421`).
   - In `backend/app/core/security.py`, `jwt.decode(...)` ran with default `leeway=0`, causing `PyJWT` to raise `jwt.ImmatureSignatureError: The token is not yet valid (iat)`.
   - The catch-all `except InvalidTokenError` handler converted that exception into HTTP `401 INVALID_TOKEN` (`"Invalid or untrusted authentication token."`), causing `/api/v1/auth/me` to reject genuine freshly issued Supabase access tokens immediately after login.
2. **Related Registration Trigger Issue Fixed Alongside:**
   - Prior to the corrective trigger (`supabase/migrations/202612110009_fix_auth_registration_trigger.sql`), `handle_new_auth_user()` inserted a `TEXT` `CASE` expression into `public.profiles.account_status` (`public.account_status_type` enum, `SQLSTATE 42804`). Explicit enum casts and normalization guards were added in migration `0009`, and all existing `auth.users` (`1`), `profiles` (`1`), and `user_roles` (`1`) records are synchronized.

---

## 2. Original Backend Error Details (Sanitized)

- **Endpoint:** `GET /api/v1/auth/me`
- **HTTP Status:** `401 Unauthorized`
- **Response Body:** `{"success":false,"error":{"code":"INVALID_TOKEN","message":"Invalid or untrusted authentication token."}}`
- **Underlying PyJWT Exception:** `jwt.ImmatureSignatureError: The token is not yet valid (iat)` (due to ~2-second local-vs-Supabase clock drift with `leeway=0`).

---

## 3. Supabase Signing Algorithm Detected

- **JWKS Endpoint:** `<SUPABASE_URL>/auth/v1/.well-known/jwks.json` (`HTTP 200`, 1 active key)
- **Detected Signing Algorithm:** `ES256` (`kty: "EC"`, `crv: "P-256"`, `use: "sig"`, with active `kid`)
- **JWT Claims Verified:** `iss` (`<SUPABASE_URL>/auth/v1`), `aud` (`"authenticated"`), `exp`, `sub`, `aal` (`aal1` / `aal2`).

---

## 4. Frontend Authentication Corrections

- [api-client.ts](file:///d:/OoruNodi/frontend/src/services/api-client.ts): Added `normalizeBearerToken()` to strip accidental duplicate `Bearer ` prefixes and ensure only valid 3-segment JWT access tokens are sent (never API keys, refresh tokens, or blank strings).
- [auth.service.ts](file:///d:/OoruNodi/frontend/src/services/auth.service.ts):
  - Added `fetchAuthMeWithRefresh()` to perform a single `supabase.auth.refreshSession()` and strictly 1 retry when FastAPI reports `401 TOKEN_EXPIRED`.
  - Added `formatAuthError()` mapping Supabase Auth and FastAPI error codes (`INVALID_TOKEN`, `TOKEN_EXPIRED`, `TOKEN_CLOCK_SKEW`, `ACCOUNT_SUSPENDED`, `PROFILE_NOT_FOUND`, `PROFILE_SETUP_INCOMPLETE`, `FORBIDDEN_ROLE`, `AUTH_PROVIDER_UNAVAILABLE`, `DATABASE_UNAVAILABLE`, `NETWORK_ERROR`) to clear user-facing messages.
  - Added duplicate-email detection when Supabase GoTrue returns an empty `identities` array on signup.
- [use-auth.tsx](file:///d:/OoruNodi/frontend/src/hooks/use-auth.tsx): Uses `fetchAuthMeWithRefresh()`, handles `SIGNED_OUT` events cleanly, and clears stale state on invalid/expired sessions.
- [login/page.tsx](file:///d:/OoruNodi/frontend/src/app/(auth)/login/page.tsx): Added loop-safe redirect for already-authenticated non-admin users, clears partial browser sessions if backend profile/role verification fails, and surfaces actionable verification/status messages.

---

## 5. Backend JWT Verification Corrections

- [security.py](file:///d:/OoruNodi/backend/app/core/security.py):
  - Added bounded RFC 7519 clock-skew tolerance (`leeway=30` seconds) while continuing strict enforcement of `exp`, `iat`, `iss`, `aud`, and cryptographic signature.
  - Shared `PyJWKClient` cache (`lifespan=3600`, `timeout=8`) with automatic single-retry cache refresh on `PyJWKClientError` (supports key rotation) and `503 AUTH_PROVIDER_UNAVAILABLE` if JWKS cannot be reached.
  - Added `jwt.ImmatureSignatureError` handling (`TOKEN_CLOCK_SKEW` when drift exceeds 30s).
  - Added secure server-side `supabase.auth.get_user(token)` fallback strictly for legacy `HS256` projects without a configured local `SUPABASE_JWT_SECRET`.
- [permissions.py](file:///d:/OoruNodi/backend/app/core/permissions.py): Differentiates transient DB outages (`503 DATABASE_UNAVAILABLE`) from incomplete profiles (`403 PROFILE_NOT_FOUND` / `PROFILE_SETUP_INCOMPLETE`) and suspended accounts (`403 ACCOUNT_SUSPENDED`).

---

## 6. Database Profile and Role Corrections

- [user_repository.py](file:///d:/OoruNodi/backend/app/repositories/user_repository.py): Added `reconcile_missing_profile(user_id)` (triggered only after cryptographic JWT verification succeeds if `profiles` is missing) to backfill `profiles`, `user_roles` (strictly `'tourist'` or `'business_owner'`, never `'admin'`), `user_preferences`, and `tourist_profiles` without modifying or deleting existing accounts.
- [202612110009_fix_auth_registration_trigger.sql](file:///d:/OoruNodi/supabase/migrations/202612110009_fix_auth_registration_trigger.sql): Version-controlled corrective SQL migration fixing the `public.account_status_type` enum cast and input normalization in `handle_new_auth_user()`.
- Live database check confirmed existing `auth.users` (`1`), `profiles` (`1`), and `user_roles` (`1`) are fully synchronized (`0` missing profiles or roles).

---

## 7. Files Modified

- `backend/app/core/security.py`
- `backend/app/core/permissions.py`
- `backend/app/repositories/user_repository.py`
- `backend/tests/conftest.py`
- `backend/tests/test_migrations.py`
- `backend/tests/test_security_rbac.py`
- `frontend/src/services/api-client.ts`
- `frontend/src/services/auth.service.ts`
- `frontend/src/hooks/use-auth.tsx`
- `frontend/src/app/(auth)/login/page.tsx`
- `frontend/tests/components.test.tsx`
- `supabase/migrations/202612110009_fix_auth_registration_trigger.sql` (new)
- `docs/PHASE_2_AUTHENTICATION_FIX_REPORT.md` (new)

---

## 8. Environment Configuration Changes

- Verified `backend/.env` and `frontend/.env.local` point to the same Supabase project (`https://ntkcvmtmhilxyqytobkg.supabase.co`) with matching publishable key and separated server-side `SUPABASE_SERVICE_ROLE_KEY` (never exposed to browser code or printed in logs). No tracked `.env.example` changes were required.

---

## 9. Actual Login & E2E Test Results

Executed live against running FastAPI (`http://localhost:8000`), Next.js (`http://localhost:3000`), and Supabase (`https://ntkcvmtmhilxyqytobkg.supabase.co`) using dedicated ephemeral test accounts (cleaned up after testing; existing user untouched):

- **Live Health Check:** `GET /api/v1/health` -> `200`, `status: "healthy"`, `{"supabase": "connected", "cloudinary": "connected"}`.
- **Tourist Registration & Login:** Ephemeral tourist signed in (`ES256` JWT issued), `GET /api/v1/auth/me` -> `200`, `GET /api/v1/tourists/me` -> `200`.
- **Business Owner Registration & Login:** Ephemeral business owner signed in (`ES256` JWT issued), `GET /api/v1/auth/me` -> `200`, `GET /api/v1/businesses/onboarding-status` -> `200` (`onboarding_required: true`).
- **Incorrect Password Rejection:** `POST /auth/v1/token?grant_type=password` -> `400 invalid_credentials`.
- **Session Refresh:** `POST /auth/v1/token?grant_type=refresh_token` issued fresh JWT -> `GET /api/v1/auth/me` -> `200`.
- **Logout & Protected Routes:** `POST /auth/v1/logout` -> `204`; unauthenticated `GET /tourist`, `/business`, `/admin` -> `307` redirects to `/login` and `/admin/login`.
- **Automated Suites After Edits:**
  - `pytest`: **20/20 passed** (`0.41s`), including `ES256` EC key JWKS verification, 30s clock-skew leeway, wrong-project issuer rejection, RBAC, admin MFA (`aal2`), and storage validation.
  - `vitest run`: **9/9 passed**.
  - `tsc --noEmit`: **0 errors**.
  - `eslint .`: **0 errors, 0 warnings**.
  - `next build`: **Succeeded** (`21/21` routes, `Middleware 96.1 kB`).

---

## 10. Security Testing Results

- **Privilege Escalation Prevention:** Registration metadata with `requested_role: "admin"` resolved strictly to `["tourist"]` in `public.user_roles`. Direct tourist `INSERT` into `user_roles` and `UPDATE` on `profiles.account_status` were blocked by PostgreSQL RLS and column-level privileges.
- **Role Isolation:** Tourist received `403` on `/api/v1/businesses/onboarding-status` and `/api/v1/admin/me`; admin without `aal2` MFA received `403 MFA_REQUIRED` in unit tests.
- **Token Rejection:** Refresh token passed as Bearer token and malformed JWTs both returned `401`; cross-project issuer JWT returned `401 INVALID_TOKEN` in unit tests.
- **Live PostgreSQL RLS:** Authenticated tourist read only own `profiles` row (`1` row), saw `0` rows on other user's `profiles`, `0` rows on `business_documents`, and `0` rows on `audit_logs`.

---

## 11. Remaining Unresolved Issues

- **Live Admin MFA Login:** Not executed against a provisioned live admin account in this verification run (no admin credentials hardcoded/created; verified via automated tests using `aal1` vs `aal2` JWTs). Provision an admin with `backend/scripts/provision_admin.py` and enroll TOTP at `/admin/login` when ready.
- **Live Browser Interactive Login:** Verified via real Supabase Auth token issuance + FastAPI/Next.js HTTP calls rather than driving a real Chrome UI click-through; please test signing in with your existing account at `http://localhost:3000/login`.

---

## 12. Final Phase 2 Completion Status

- **Status:** **Resolved & Ready for Interactive Browser Sign-In** — real registered tourist and business owner accounts authenticate against Supabase (`ES256` JWKS), pass FastAPI `/api/v1/auth/me` verification, respect RLS and RBAC, and refresh/revoke sessions cleanly. Phase 3 has not been started.
