# OoruNodi — Phase 2 Architecture: Database, Storage & Authentication

**Project:** OoruNodi (ಊರು ನೋಡಿ) — Smart Local Tourism Business Portal  
**Developer:** Chinmaya Handi  
**Geographical Scope:** Karnataka, India  
**Phase:** Phase 2 of 10

---

## 1. Supabase PostgreSQL Database Architecture

Supabase PostgreSQL is the primary source of truth for all structured application data. All primary keys use `UUID` (`gen_random_uuid()`), timestamps are timezone-aware (`TIMESTAMPTZ` in UTC), and `created_at` / `updated_at` triggers maintain auditability.

### Table Catalog (49 Tables)

- **Users & Auth (4):** `profiles`, `user_roles`, `tourist_profiles`, `user_preferences`
- **Geography & Destinations (6):** `states`, `districts`, `taluks`, `villages`, `destinations`, `destination_images`
- **Business Management & Media (8):** `businesses`, `business_categories`, `business_category_mappings`, `business_addresses`, `business_documents`, `business_images`, `business_verifications`, `media_assets`
- **Unified Services & 8 Category Details (13):** `services`, `service_images`, `service_pricing`, `service_availability`, `service_amenities`, `accommodation_details`, `tourist_guide_details`, `cultural_activity_details`, `food_service_details`, `adventure_service_details`, `transportation_details`, `handicraft_details`, `rural_tourism_details`
- **Booking & Payment Foundation (7):** `bookings`, `booking_items`, `booking_status_history`, `availability_reservations`, `payments`, `refunds`, `booking_tickets`
- **Reviews, Saved Items, Support & Audit (8):** `reviews`, `review_images`, `saved_destinations`, `saved_services`, `notifications`, `support_tickets`, `support_messages`, `audit_logs`
- **Platform Configuration (3):** `supported_languages`, `platform_feature_flags`, `platform_settings`

### Entity-Relationship Diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 identity"
    PROFILES ||--o{ USER_ROLES : "authorized roles"
    PROFILES ||--o| TOURIST_PROFILES : "tourist metadata"
    PROFILES ||--|| USER_PREFERENCES : "locale & notifications"

    STATES ||--o{ DISTRICTS : "contains"
    DISTRICTS ||--o{ TALUKS : "contains"
    TALUKS ||--o{ VILLAGES : "contains"
    DISTRICTS ||--o{ DESTINATIONS : "hosts"
    DESTINATIONS ||--o{ DESTINATION_IMAGES : "media"

    PROFILES ||--o{ BUSINESSES : "owns (owner_user_id)"
    BUSINESSES ||--o{ BUSINESS_CATEGORY_MAPPINGS : "tagged"
    BUSINESS_CATEGORIES ||--o{ BUSINESS_CATEGORY_MAPPINGS : "classifies"
    BUSINESSES ||--o{ BUSINESS_ADDRESSES : "locations"
    BUSINESSES ||--o{ BUSINESS_DOCUMENTS : "private verification docs"
    BUSINESSES ||--o{ BUSINESS_IMAGES : "public gallery"
    BUSINESSES ||--o{ BUSINESS_VERIFICATIONS : "review history"

    BUSINESSES ||--o{ SERVICES : "offers"
    BUSINESS_CATEGORIES ||--o{ SERVICES : "category"
    SERVICES ||--o{ SERVICE_IMAGES : "gallery"
    SERVICES ||--o{ SERVICE_PRICING : "paise pricing"
    SERVICES ||--o{ SERVICE_AVAILABILITY : "dates"
    SERVICES ||--o{ SERVICE_AMENITIES : "features"
    SERVICES ||--o| ACCOMMODATION_DETAILS : "category detail"
    SERVICES ||--o| TOURIST_GUIDE_DETAILS : "category detail"
    SERVICES ||--o| CULTURAL_ACTIVITY_DETAILS : "category detail"
    SERVICES ||--o| FOOD_SERVICE_DETAILS : "category detail"
    SERVICES ||--o| ADVENTURE_SERVICE_DETAILS : "category detail"
    SERVICES ||--o| TRANSPORTATION_DETAILS : "category detail"
    SERVICES ||--o| HANDICRAFT_DETAILS : "category detail"
    SERVICES ||--o| RURAL_TOURISM_DETAILS : "category detail"

    PROFILES ||--o{ BOOKINGS : "books"
    SERVICES ||--o{ BOOKINGS : "reserved service"
    BOOKINGS ||--o{ BOOKING_ITEMS : "line items"
    BOOKINGS ||--o{ BOOKING_STATUS_HISTORY : "transitions"
    BOOKINGS ||--o{ AVAILABILITY_RESERVATIONS : "capacity hold"
    BOOKINGS ||--o{ PAYMENTS : "payment attempts"
    PAYMENTS ||--o{ REFUNDS : "refunds"
    BOOKINGS ||--o| BOOKING_TICKETS : "QR ticket ref"
    BOOKINGS ||--o| REVIEWS : "verified review"
```

---

## 2. SQL Migrations & Seed Execution

Migrations live under `supabase/migrations/` in timestamped order (`202612110001` through `202612110008`).

```powershell
# Using Supabase CLI linked to your project
supabase db push
# Or execute 202612110001..202612110008 in order in Supabase SQL Editor,
# followed by supabase/seed.sql and supabase/tests/rls_verification.sql.
```

Safe seed data (`supabase/seed.sql`) initializes `supported_languages` (`en`, `kn`), `states` (`Karnataka`), 8 Karnataka districts, the 8 `business_categories`, and `platform_feature_flags` / `platform_settings` without any fake businesses, reviews, payments, or passwords.

---

## 3. Authentication, MFA & Administrator Provisioning

- **Central Identity:** Supabase Auth (`auth.users`) manages passwords, verification tokens, session refresh, and TOTP MFA. Passwords are never stored in `public` tables.
- **Role Bootstrap:** `public.handle_new_auth_user()` assigns only `'tourist'` or `'business_owner'` on signup and ignores any attempt to request `'admin'`.
- **FastAPI Token Verification:** [security.py](file:///d:/OoruNodi/backend/app/core/security.py) verifies Supabase JWT signatures via JWKS (`ES256`/`RS256`) or optional `HS256` secret, checking `iss`, `aud="authenticated"`, and `exp`. [permissions.py](file:///d:/OoruNodi/backend/app/core/permissions.py) resolves active roles from `public.user_roles` and enforces `account_status` (`suspended`/`deactivated` rejected with `403`).
- **Administrator Provisioning:** Never register admins via public signup. Run the server-side script with valid Supabase service-role credentials:

```powershell
cd backend
.\.venv\Scripts\python.exe scripts/provision_admin.py --email admin@yourdomain.com --full-name "Portal Administrator"
```

On first login at `/admin/login`, the administrator enrolls TOTP MFA so sessions achieve `aal2`, which is enforced by both `require_admin_with_mfa` in FastAPI and `public.is_verified_admin()` in PostgreSQL RLS.

### Email Verification & Password Recovery Notes

- Redirect URLs are validated against `sanitizeRedirectPath` in [auth-validation.ts](file:///d:/OoruNodi/frontend/src/lib/auth-validation.ts) to prevent open redirects.
- Configure Supabase Auth Site URL & Redirect URLs (`http://localhost:3000/auth/callback`, `http://localhost:3000/reset-password`, and staging/production equivalents).
- **SMTP Limitation:** Supabase's default built-in mailer is intended for light development testing only; configure custom SMTP in Supabase Auth before production email volume.

### Branded Email Template Copy (Supabase Auth Templates)

- **Confirm Signup:** Subject `Verify your OoruNodi (ಊರು ನೋಡಿ) account` — link `{{ .ConfirmationURL }}`
- **Reset Password:** Subject `Reset your OoruNodi password` — link `{{ .ConfirmationURL }}`

---

## 4. Role Permission Matrix & Row Level Security (RLS)

| Capability | Public Visitor | Tourist | Business Owner | Admin (MFA `aal2`) |
| --- | --- | --- | --- | --- |
| View published destinations & verified services | Yes | Yes | Yes | Yes |
| View unapproved/draft businesses | No | No | Own only | Yes |
| Read/update own `profiles` safe columns | No | Yes | Yes | Yes |
| Modify `user_roles` or `verification_status` | No | No | No | Server / Verified Admin |
| Access `/api/v1/tourists/me` | No | Yes | No | No |
| Access `/api/v1/businesses/onboarding-status` | No | No | Yes | No |
| Access `/api/v1/admin/*` | No | No | No | Yes (requires `aal2`) |
| Read `business_documents` / issue signed URLs | No | No | Own business only | Yes |
| Read `audit_logs` | No | No | No | Yes (read-only) |

Column-level `REVOKE UPDATE` / `GRANT UPDATE (...)` in `202612110008_row_level_security.sql` ensures users cannot update `profiles.account_status`, `profiles.email`, or `businesses.verification_status` even with a direct Supabase REST request.

---

## 5. Cloudinary Folder Architecture & Private Document Security

- **Folder Paths (UUID-scoped, zero PII):**
  - `oorunodi/users/{user_uuid}/profile` (JPEG/PNG/WEBP, max 5 MB)
  - `oorunodi/businesses/{business_uuid}/profile` & `gallery` (max 10 MB)
  - `oorunodi/businesses/{business_uuid}/documents/{registration|identity|licences}` (PDF/JPEG/PNG, max 10 MB)
  - `oorunodi/businesses/{business_uuid}/services/{service_uuid}/images` (max 10 MB)
  - `oorunodi/destinations/{district_id}/{destination_uuid}/images` (max 10 MB, admin MFA only)
- **Private Document Enforcement:** Business verification documents are uploaded exclusively with `type="authenticated"`. Public URLs are never stored or returned in metadata (`secure_url = null`). Access requires ownership or MFA-verified admin review via `POST /api/v1/storage/assets/{asset_id}/access-url`, which issues a short-lived signed URL (default 300s) and logs an audit entry without logging the URL itself.
- **Failure Recovery:** If database persistence fails after a Cloudinary upload, `reconcile_unlinked_upload` removes only the newly uploaded unlinked asset; pre-existing verified assets are never auto-deleted.

---

## 6. Known Limitations (Pending Live Credentials)

1. Live Supabase PostgreSQL and Cloudinary integration probes report `not_configured` until real `SUPABASE_*` and `CLOUDINARY_*` keys are added to `backend/.env` and `frontend/.env.local`.
2. Execution of SQL migrations (`supabase/migrations/*.sql`), live RLS multi-user queries, real email delivery, and live Cloudinary uploads must be verified once project credentials are supplied.
