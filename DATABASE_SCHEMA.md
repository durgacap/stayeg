# StayEg — Backend Architecture & Database Schema Guide

> **Purpose:** the definitive 10-minute guide to the StayEg backend — every table, every
> API domain, every user journey, and the security model. Any developer (or future
> web/mobile app) can build on top of this backend using only this document.

---

## 1. Overview

**StayEg** is a PG (paying-guest) accommodation platform for **Bengaluru**. It serves three
product surfaces — a **tenant webapp** (discover & book PGs), an **owner dashboard**
(manage listings, rooms, beds, tenants, rent, complaints) and **admin ops** (approvals,
CRM, KYC adjudication) — all on **one reusable backend**.

**Stack**

| Layer | Technology |
|---|---|
| API | Next.js 16 App Router API routes (`src/app/api/**/route.ts`) |
| Database | Supabase PostgreSQL (`public` schema, RLS enabled) |
| Auth store | Supabase Auth (GoTrue) for real email/password + bcrypt(12) legacy paths |
| Sessions | JWT **HS256**, 7-day expiry (`JWT_SECRET`, `JWT_EXPIRES_IN` env; default `7d`) |
| Files | Supabase Storage (KYC photos, PG images) |
| Payments | Razorpay (create-order → verify → signed webhook) |

**Golden rule:** the Supabase **service-role key is server-side only**. Browsers get the
anon key; all authorization happens inside API routes (`src/lib/api-auth.ts`).

**Two generations of tables coexist ("dual-write"):**

1. **Legacy ledger** — `activity_log`, a generic JSON ledger (`entity_type` + `details`).
   It is still the **source of truth for the ops inbox**: interests, claims, reviews,
   notifications, OTP pools, credentials.
2. **Structured v2 tables** — purpose-built tables (`pg_interest_leads`,
   `pg_owner_claims`, `user_activity_telemetry`, …) written **alongside** the ledger,
   feeding the analytics/CRM views. Ledger rows remain authoritative; structured rows
   power dashboards and future apps.

---

## 2. Database table catalog (Supabase, `public` schema)

### 2.1 Core identity & listings

| Table | Purpose | Key columns | Main API routes (R/W) |
|---|---|---|---|
| **users** | Identity for every actor. Role enum `TENANT`/`OWNER`/`ADMIN`/`VENDOR`; approval & KYC fields | `id` (uuid), `name`, `email` (unique), `phone`, `role`, `is_verified`, `is_approved`, `rejection_reason`, `kyc_doc` (JSON), `city`, `occupation` | auth/*, admin/approve-owner · `requireSession` re-reads it on every request; owner-onboarding upgrades TENANT→OWNER |
| **user_auth_credentials** | Designed **single-active-session credential store**: one row per login identifier; `active_jwt_token` enforces "only the newest session survives" | `identifier` (User-ID/email), `user_id`, `password_hash` (bcrypt-12), `active_jwt_token` | tenant-signup, login, change/reset-password (v2 credential layer, alongside GoTrue + ledger `USER_CREDENTIAL` rows) |
| **pgs** | Verified, **bookable** listings. Promoted directory rows get deterministic id `pgd-<dirId>` | `id`, `name`, `owner_id`→users, `address`, `city`, `lat/lng`, `gender`, `price`, `security_deposit`, `amenities`, `images`, `rating`, `total_reviews`, `status` (`PENDING/APPROVED/REJECTED`), `is_verified`, `is_claimed`, `claim_code`, `claimed_by_*`, `source_directory_id` | /api/pgs, /api/pgs/[id] · written by `promoteListingToPg`, pg-setup, admin review |
| **rooms** | Rooms per PG; unique `(pg_id, room_code)` | `pg_id`, `room_code`, `room_type` (`SINGLE/DOUBLE/TRIPLE/DORMITORY/SHARED`), `floor`, `has_ac`, `has_attached_bath` | /api/rooms, /api/pgs/[id] · seeded by `promoteListingToPg` |
| **beds** | Individual bookable beds; unique `(room_id, bed_number)` | `room_id`, `bed_number`, `status` (`AVAILABLE/OCCUPIED/MAINTENANCE/RESERVED`), `price` | /api/beds, /api/bookings (CAS claim) |
| **bookings** | Tenant bookings of a bed | `user_id`, `pg_id`, `bed_id`, `check_in_date`, `status` (`PENDING/CONFIRMED/ACTIVE/COMPLETED/CANCELLED`), `advance_paid` | /api/bookings (tenant + owner), /api/tenants (derived tenants) |
| **payments** | Rent/advance/deposit ledger | `booking_id`, `amount`, `type` (`RENT/ADVANCE/SECURITY_DEPOSIT/MAINTENANCE/PENALTY/REFUND`), `status` (`PENDING/COMPLETED/FAILED/REFUNDED`), `due_date`, `paid_date`, `method` | /api/payments, /api/payments/* (Razorpay), /api/rent-records |
| **pg_directory_imports** | **Discovery catalog**: 2,400+ real imported Bengaluru PG listings (`UNVERIFIED`) tenants browse before any owner signs up | `pg_name`, `area`, `address`, `category`, `phone`, `rating_numeric`, `reviews_numeric`, `maps_link`, `directory_status` (`UNVERIFIED/VERIFIED/CLAIMED`), **`claim_code`** (`STG-…` = ownership proof, never public), `is_pg_candidate`, `claimed_by_*`, `promoted_pg_id`, `dashboard_access_enabled`, `verified_price`, `import_batch` | /api/pg-directory (list/detail/interest/claim) · claim/admin flips status |
| **reviews** | Tenant reviews (rated PGs) | `pg_id`, `user_id`, `rating`, `comment`, `helpful_count` | /api/reviews, /api/pg-directory/reviews, /api/reviews/[id]/helpful · directory reviews also mirrored in ledger (`PG_DIRECTORY_REVIEW`) |
| **complaints** | Tenant→owner issue tickets | `user_id`, `pg_id`, `title`, `category` (`MAINTENANCE/CLEANLINESS/…`), `priority`, `status` (`OPEN/IN_PROGRESS/RESOLVED/CLOSED`), `assigned_to`, `resolution` | /api/complaints |
| **vendors** | Service vendors (plumbers, cleaners…) | `name`, `type`, `phone`, `city`, `area`, `rating`, `status` | /api/vendors |
| **workers** | On-site staff per PG | `name`, `role` (`SECURITY/CLEANER/COOK/MANAGER/MAINTENANCE`), `pg_id`, `shift`, `status` | /api/workers |
| **coupons**, **coupon_usages** | Discount coupons + redemption audit | code, discount, validity / usage per user-booking | /api/coupons |

### 2.2 Structured backend tables (the v2 architecture)

| Table | Purpose | Key columns | Main API routes (R/W) |
|---|---|---|---|
| **pg_owner_claims** | Structured claim lifecycle, deterministic id `claim-<dirId>` | `pg_id`, `claim_code`, `owner_user_id`, `owner_name/phone/email`, `claim_status` (**`PENDING_REVIEW` → `APPROVED_ACTIVE`**), `dashboard_access_enabled` | W: `provisionOwnerClaimGrant` (claim + claim/admin) · R: /api/owner/access, claim/admin |
| **pg_owner_access_grants** | Granular owner permissions, id `grant-<dirId>` | `pg_id`, `owner_user_id`, `access_role` (`PRIMARY_OWNER`), `can_manage_listing`, `can_manage_rooms_beds`, `can_manage_pricing`, `can_manage_bookings`, `can_manage_complaints`, `is_active`, `granted_at` | R: /api/owner/access, `hasOwnerAccess()` guard · W: `provisionOwnerClaimGrant` |
| **guest_visitor_leads** | **Guest CRM**: every non-authenticated visitor action becomes a follow-up lead. Row id = identity precedence **phone → email → visitorId** | `id` (`lead-<phone>`), `visitor_id`, `full_name`, `email`, `phone`, `area_of_interest`, `source_action` (`SEARCH/VIEW_PG/INTEREST/VISIT/SMS_OTP/…`), `target_pg_id/name`, `lat/lng`, `first_seen_at`, `last_active_at` | W: POST /api/leads/guest (public) · R: GET /api/leads/guest (admin) |
| **pg_interest_leads** | Tenant interest pipeline, id `pil-<userId>-<dirId>`, one active lead per (user, listing) | `pg_id`, `tenant_name/phone/email`, `preferred_sharing`, `expected_move_in`, `status` (**`NEW_LEAD` → `CONTACTED` → `CONVERTED`**), `user_id` | W: /api/pg-directory/interest (dual-write with ledger) |
| **pg_visit_schedules** | Scheduled PG visits, id `vis-<userId>-<dirId>` | `pg_id`, `user_id`, `visitor_name/phone/email`, `visit_date`, `visit_time`, `pickup_mode` (`BIKE_PICKUP`/…), `pickup_location`, `status` (`CONFIRMED`) | W: /api/pg-directory/interest (`type=VISIT`) |
| **user_activity_telemetry** | **Every journey action** (append-only) | `user_id` (auth id or `guest-<visitorId>`), `user_name/email/phone/area`, `latitude/longitude`, `action_type` (allow-list: `VIEW_PG_DETAIL`, `SEARCH_PGS`, `SUBMIT_INTEREST`, `SUBMIT_VISIT`, `SUBMIT_BOOKING`, `SIGNUP_COMPLETED`, `LOGIN_SUCCESS`, `COMMUNITY_POST`, …), `screen_name`, `target_pg_id/name`, `details` | W: POST /api/telemetry (public) + server-side `recordTelemetry` · R: GET /api/telemetry (OWNER/ADMIN) |
| **otp_verifications** | OTP audit trail for every code issued | `destination` (email/phone), `otp_code`, `delivery_channel`, `verified` (+`verified_at`), `issued_at` | W: `recordOtpIssued` / `markOtpVerified` (auth OTP routes) |
| **community_posts** | Community feed | `user_id`, `pg_id`, `content`, `likes`, timestamps | /api/community |
| **user_kyc_verifications** | Structured KYC lifecycle (one row per user) | `user_id`, `doc_type` (`Aadhaar Card/PAN Card/Passport/Driving License/Voter ID`), `id_number`, `pan_number`, photo Storage URIs (front/back/selfie), `kyc_status` (**`NOT_STARTED` → `PENDING` → `VERIFIED`/`REJECTED`**) | W: POST /api/kyc/verification · R: GET (own, masked) / admin queue · /api/kyc, /api/kyc/admin |
| **app_feature_feedbacks** | Product feedback from tenants/owners | `user_id`, `feature`, `rating`, `message` | /api/app-feedback, /api/feature-polls |
| **owner_activation_leads** | Free-tier owner activation pool (owner funnel before claiming) | owner contact + listing interest | owner onboarding surfaces (designed) |
| **tenant_gate_passes**, **tenant_notes**, **pg_realtime_changelog** | Designed v2 extensions — gate passes for visitors, owner notes per tenant, realtime PG change stream. **Partially wired**: `tenant_notes` exists in SQL migrations; none are written by current routes yet | — | reserved for future dashboards |
| **activity_log** | ⚠️ **LEGACY generic JSON ledger — still the inbox source of truth.** Every entity type is a row: `PG_CLAIM`, `PG_INTEREST`, `PG_DIRECTORY_REVIEW`, `USER_CREDENTIAL`, `EMAIL_OTP`/`PHONE_OTP_POOL`, `USER_NOTIFICATION`, `APP_FEEDBACK`, `FEATURE_POLL` | `action`, `entity_type`, `entity_id`, `user_id`, `details` (JSON string) | ledger helpers (`src/lib/directory-ledger.ts`): /api/activity-log, notifications, claims, interests, reviews |

### 2.3 Views (analytics layer)

| View | Purpose |
|---|---|
| **v_user_journey_360** | Per-user 360° journey — joins `user_activity_telemetry` + `pg_interest_leads` + `pg_visit_schedules` + bookings for one identity |
| **v_pg_owner_dashboard** | Per-owner rollup — claims, grants, PGs, leads, complaints for dashboard headers |
| **v_unified_pg_catalog** | Unified view of `pgs` + `pg_directory_imports` for cross-catalog search |

These are the designed roll-up layer over the structured tables (referenced by
`/api/telemetry` and the backend service docs); queries against them are read-only.

---

## 3. API endpoint map (`src/app/api/`, all REST, JSON)

Auth legend: 🔓 public · 🔑 `Authorization: Bearer <JWT>` · 🛡 `x-admin-secret` header.

| Domain | Endpoints | Auth | Notes |
|---|---|---|---|
| **Auth** | `/api/auth/email-otp` (send/verify), `/api/auth/phone-otp`, `/api/auth/tenant-signup`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/auth/change-password`, plus `send-otp`/`verify-otp`/`verify-email`/`credential`/`check-username` | 🔓 (change-password 🔑) | OTP → purpose-token → signup; login returns 7d JWT |
| **Directory** | `/api/pg-directory` (search/filter/facets/paginate), `/api/pg-directory/[id]` (detail + similar), `/api/pg-directory/interest` (POST/GET/DELETE 🔑), `/api/pg-directory/claim` (GET search / POST submit), `/api/pg-directory/claim/admin` (GET queue / PUT approve 🛡), `/api/pg-directory/reviews` | 🔓 + 🔑 | `claim_code` accepted as input only, never returned |
| **Owner** | `/api/owner/access` (one-call dashboard bootstrap 🔑), `/api/pgs` (list/create), `/api/pgs/[id]`, `/api/rooms`, `/api/beds`, `/api/bookings`, `/api/tenants` (+`/[id]`), `/api/analytics`, `/api/complaints`, `/api/workers`, `/api/vendors`, `/api/payments` (+`create-order`, `verify`, `razorpay`, `webhook`), `/api/rent-records`, `/api/owner-settings`, `/api/pg-owner-profile`, `/api/pg-setup` (+`/review`), `/api/qr/[pgId]`, `/api/qr-join` | 🔑 OWNER | PG-scoped writes guarded by `assertPgOwnership` |
| **Tenant** | `/api/bookings` (CAS bed claim), `/api/pg-directory/interest`, `/api/kyc`, `/api/kyc/verification`, `/api/community`, `/api/app-feedback`, `/api/telemetry`, `/api/reviews` (+`/[id]/helpful`), `/api/coupons`, `/api/feature-polls` | 🔑 | `/api/telemetry` POST is 🔓 (guests tracked) |
| **Ops/CRM** | `/api/leads/guest` (POST 🔓 / GET 🛡), `/api/notifications` (+`/preferences`), `/api/messages` (+`/send`), `/api/reports`, `/api/activity-log`, `/api/contact`, `/api/verification-requests` | mixed | inbox = `activity_log` ledger + structured tables |
| **Admin** | `/api/pg-directory/claim/admin` (PUT), `/api/kyc/admin`, `/api/kyc/verification` (admin mode), `/api/admin/approve-owner` (+`/action`), `/api/pg-setup/review`, `/api/db-sql`, `/api/setup/*` (`ensure-tables`, `create-tables`, `run`, `security`, `storage`, `migrate`, `test-db`), `/api/setup-db`, `/api/setup-supabase`, `/api/setup-complete`, `/api/init-db`, `/api/seed*` | 🛡 | fail-closed when `ADMIN_SECRET` unset |
| **Misc** | `/api/health`, `/api/geocode`, `/api/places`, `/api/nearby-services`, `/api/seo`, `/api/ai-chat` | mostly 🔓 | utilities |

---

## 4. User journey diagrams

### 4.1 GUEST (no account — every action is captured)

```
 open app                browse/search                 open PG detail
    │                          │                              │
    ▼                          ▼                              ▼
 visitorId issued      telemetry: SEARCH_PGS          telemetry: VIEW_PG_DETAIL
 (localStorage,        ┌────────────────────────────────────────────┐
  telemetry-client)    │ POST /api/telemetry (public)               │
    │                  │   → user_activity_telemetry                │
    │                  │   → user_id = "guest-<visitorId>"          │
    │                  │ POST /api/leads/guest (public)             │
    │                  │   → guest_visitor_leads (upsert,           │
    │                  │     identity: phone→email→visitorId)       │
    │                  └────────────────────────────────────────────┘
    ▼
 wants interest / visit  →  LOGIN REQUIRED (401)  →  tenant signup/login flow
```

### 4.2 TENANT (signup → book → KYC → community)

```
 email-otp send ──► email OTP verify ──► purpose token (15m) ──► tenant-signup
                                                     │
                     users row (TENANT, is_verified) ◄┘ + GoTrue password +
                     user_auth_credentials + JWT (HS256, 7d)
                              │
                              ▼
        login (identifier = User-ID | email + password) ──► JWT
                              │
                              ▼
   explore: VIEW_PG_DETAIL / SEARCH_PGS  ──► user_activity_telemetry
                              │
        ┌─────────────────────┴──────────────────────┐
        ▼ interest / visit                            ▼ booking
 POST /api/pg-directory/interest              POST /api/bookings
   • activity_log  PG_INTEREST (inbox truth)    • double-book guard +
   • pg_interest_leads  NEW_LEAD                  CAS: beds.update
     (→ CONTACTED → CONVERTED)                    (OCCUPIED).neq(OCCUPIED)
   • pg_visit_schedules (VISIT: pickup            → 1 winner, 409 loser
     mode/location)                             • bookings + payments (Razorpay)
   • telemetry SUBMIT_INTEREST / SUBMIT_VISIT
        │                                             │
        ▼                                             ▼
   KYC: POST /api/kyc/verification ──► user_kyc_verifications (PENDING
        → admin VERIFIED/REJECTED; id numbers masked in responses)
        │
        ▼
   community: POST /api/community (community_posts) · feedback:
   POST /api/app-feedback (app_feature_feedbacks) · notifications inbox
```

### 4.3 OWNER (find listing → claim → instant dashboard)

```
 find listing (GET /api/pg-directory/claim?q=name|area|phone)
        │
        ├── FAST-TRACK: has claim_code (STG-…) ─────────────────────┐
        │        │                                                  │
        │        ▼                                                  │
        │ POST /api/pg-directory/claim {claimCode, ownerName, phone}│
        │        │  code = ownership proof → activate immediately   │
        │        ▼                                                  │
        │ 1. resolveOwnerUser        (find by session/phone/email,  │
        │     src/lib/backend/        upgrade TENANT→OWNER, or      │
        │     owner-onboarding.ts)    create approved OWNER account) │
        │ 2. provisionOwnerClaimGrant                                │
        │     • pg_owner_claims      APPROVED_ACTIVE                 │
        │       dashboard_access_enabled = true                     │
        │     • pg_owner_access_grants (PRIMARY_OWNER,              │
        │       can_manage_* = true)                                │
        │ 3. promoteListingToPg                                     │
        │     • pgs row id = pgd-<dirId> (APPROVED, is_claimed)     │
        │     • rooms + beds seeded from enrichment                 │
        │     • pg_directory_imports → CLAIMED, promoted_pg_id      │
        │        │                                                  │
        │        ▼                                                  │
        │ 4. GET /api/owner/access ──► grants + claims + myPgs      │
        │    Owner dashboard: rooms/beds/tenants/rent/complaints    │
        │                                                           │
        └── NO CODE: logged-in claimant → pg_owner_claims           │
                 PENDING_REVIEW (no access yet)                     │
                        │                                           │
                        ▼                                           │
            OPS approval: PUT /api/pg-directory/claim/admin 🛡       │
            (same pipeline: grant provisioning + promotion) ◄───────┘
```

### 4.4 ADMIN (ops queues — all `x-admin-secret`)

```
 /api/admin/approve-owner ──────► owner accounts  → is_approved=true, role=OWNER
 /api/pg-directory/claim/admin ─► claim queue     → approve = full pipeline (§4.3)
 /api/kyc/admin ────────────────► KYC queue       → VERIFIED / REJECTED + notify
 /api/pg-setup/review ──────────► PG verification → pgs.status APPROVED/REJECTED
 /api/leads/guest (GET) ────────► guest CRM       → follow up on visitor leads
```

---

## 5. Reusability contract

**The backend is front-end agnostic.** Any client — this webapp, a future mobile app, or
a partner integration — speaks the same **JWT + REST** contract:

- Authenticate once (`/api/auth/login` / OTP flows) → hold the 7-day HS256 JWT → send
  `Authorization: Bearer <token>` on every call. Roles & approval state are re-read from
  `users` on every request, so role changes apply immediately.
- Admin/partner ops scripts use `x-admin-secret` instead of a user session.

**Reusable service layer (import these, never re-implement):**

| Module | Exports | Role |
|---|---|---|
| `src/lib/backend/owner-onboarding.ts` | `resolveOwnerUser`, `provisionOwnerClaimGrant`, `promoteListingToPg`, `hasOwnerAccess` (+`normalizeOwnerPhone`) | Single source of truth for owner identity, claim/grant provisioning (idempotent, deterministic ids) and directory→`pgs` promotion. Used by claim fast-track, ops approval, `/api/owner/access` — and any future owner surface |
| `src/lib/backend/activity.ts` | `recordTelemetry`, `upsertGuestLead`, `recordOtpIssued`, `markOtpVerified`, `safeId` | Structured telemetry/CRM/OTP writes. **All soft-fail** — analytics must never break a user flow |
| `src/lib/telemetry-client.ts` | `getVisitorId`, `trackActivity`, `trackGuestLead` | Client-side tracker: stable `visitorId` in localStorage, fire-and-forget, 30s dedupe. Portable to any JS client |

---

## 6. Security model

| Area | Implementation |
|---|---|
| **RLS** | Enabled on all tables (anon-read + service-role-all policies in `supabase-schema.sql`). The **service-role key is used only server-side** (`src/lib/supabase.ts`); the browser never sees it. App-level authorization is enforced in routes, not RLS |
| **Session guard** | `requireSession(request)` — JWT Bearer verify + logout-blacklist check + fresh role/approval read from `users` |
| **Role guard** | `requireSessionWithRole(request, ['OWNER','ADMIN'])` — 403 on mismatch |
| **Ownership guard** | `assertPgOwnership(request, pgId)` / `requireResourceOwner` — owners touch only their PGs (ADMIN bypass) |
| **Admin ops** | `requireAdminSecret(request)` — `x-admin-secret` header vs `ADMIN_SECRET` env; **fail-closed** (missing env disables all admin endpoints) |
| **Rate limit** | `authRateLimit` — 10 req/min/IP (in-memory) on sensitive routes |
| **Claim codes** | `claim_code` (STG-…) is the ownership proof: **never returned by any public response**; only masked (`maskCode`, e.g. `STG-•••••X9Z`) even in ops records |
| **Owner PII** | Public PG detail strips owner-only fields; directory search exposes name/area/status only |
| **KYC PII** | `id_number` / `pan_number` always masked in API responses (`****1234` style); photos are Storage URIs |
| **Passwords** | bcrypt, **12 rounds** (`src/lib/password.ts`), plus GoTrue as the real credential store |

**Known constraints (sandbox-era decisions to fix before production):**

1. **Demo OTP fallback** — when email/SMS delivery is unavailable, `email-otp`,
   `phone-otp` and `forgot-password` return `demoOtp`/`fallbackCode` in the response so
   the UI can display the code. Production must wire real providers (Supabase
   Auth/GoTrue email, SMS gateway) and **remove the demo fields from responses**.
2. **Logout blacklist is in-memory** (`src/lib/token-blacklist.ts`, per server instance,
   5-min cleanup). Multi-node deploys need Redis or short-lived tokens + refresh
   rotation.
3. **Notification preferences are in-memory** (`/api/notifications/preferences`) — not
   persisted; restarts reset them.
4. **Rate limiting / OTP pools** are also in-memory; move to a shared store for scale.
5. `activity_log.details` is a JSON string column — the ledger is convenient but
   untyped; new features should prefer the structured tables and treat the ledger as
   the compat inbox.

---

*Generated from source inspection of `src/app/api/**`, `src/lib/backend/*`,
`src/lib/api-auth.ts`, `src/lib/jwt.ts`, `src/lib/password.ts`,
`src/lib/token-blacklist.ts`, `src/lib/telemetry-client.ts` and
`supabase-schema.sql`.*
