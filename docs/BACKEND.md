# StayEg Backend — Architecture & API Guide

> Purpose: the complete, reusable backend for StayEg. Every future client — this web
> application, the PG Owners Dashboard, a mobile app, or an entirely new product —
> talks to the same REST API documented here.

## 1. Architecture Overview

```
┌────────────────────────────────────────────────────────────────┐
│  CLIENTS                                                       │
│  • Tenant Web App (src/components/stayease/tenant)             │
│  • Owner Dashboard (src/components/stayease/owner)             │
│  • Admin Console (src/components/stayease/admin)               │
│  • Future: mobile app / white-label webapp → same REST API     │
└──────────────────────────┬─────────────────────────────────────┘
                           │ HTTPS  (Bearer JWT or x-admin-secret)
┌──────────────────────────▼─────────────────────────────────────┐
│  NEXT.JS API ROUTES (src/app/api/**)  — the backend            │
│  • Auth layer: src/lib/api-auth.ts (JWT verify, roles, PG      │
│    ownership) + src/lib/jwt.ts (HS256 sign/verify)             │
│  • Supabase Auth (GoTrue): real email + password store         │
│  • Ledger: activity_log table (OTP pool, claims, reviews,      │
│    interests, notifications, feedback, polls)                  │
└──────────────────────────┬─────────────────────────────────────┘
                           │ service-role client (RLS bypass, server only)
┌──────────────────────────▼─────────────────────────────────────┐
│  SUPABASE POSTGRES (project rgkbkdxfekslaygvjngm)              │
│  users • pgs • rooms • beds • bookings • payments • complaints │
│  vendors • workers • activity_log • pg_directory_imports       │
│  coupons / coupon_usages • reports • contact_submissions       │
└────────────────────────────────────────────────────────────────┘
```

**Key rule:** `SUPABASE_SERVICE_ROLE_KEY` is server-side only (`src/lib/supabase.ts`
never ships it to the browser). The browser uses the publishable anon key. RLS is
enabled in Supabase; the server bypasses it and enforces access in
`src/lib/api-auth.ts`.

## 2. Auth & User Journey (100% real email verification)

```
SIGNUP (tenant)
 1. POST /api/auth/email-otp {action:'send', email}
      → real email via Supabase Auth GoTrue (Resend fallback)
 2. POST /api/auth/email-otp {action:'verify', email, otp}
      → existing user  : session JWT
      → new email      : 15-min purpose token (signupToken)
 3. POST /api/auth/tenant-signup {signupToken, userId, password, name, ...}
      → creates users row (role TENANT, is_verified TRUE — email was just
        OTP-verified)
      → stores the REAL password in Supabase Auth (GoTrue admin API)
      → saves User ID (username) ledger → returns JWT (auto-login)

LOGIN
  POST /api/auth/login {identifier: <User-ID | email>, password}
      → User ID resolved via USER_CREDENTIALS ledger
      → password checked by GoTrue (grant_type=password)
      → StayEg JWT issued (HS256, 7d) + role refresh from users table

SESSION
  Authorization: Bearer <jwt> → requireSession() verifies signature,
  blacklist, and re-reads role/is_approved from the DB on every request.

PASSWORD MANAGEMENT
  change password : POST /api/auth/change-password   (session + GoTrue)
  forgot password : POST /api/auth/forgot-password   (real recovery email)
  reset password  : POST /api/auth/reset-password    (recovery OTP / token)
```

Roles: `TENANT`, `OWNER`, `ADMIN` (VENDOR reserved). Guards:
- `requireSession(request)` — any logged-in user
- `requireSessionWithRole(request, ['OWNER','ADMIN'])` — role check
- `assertPgOwnership(user, pgId)` — OWNER can only touch their own PG
- `requireAdminSecret(request)` — ops endpoints via `x-admin-secret` header
  (value of `ADMIN_SECRET` env; fail-closed when unset)

## 3. The 2,400 Real Listings & Owner Claim → Auto-Access Pipeline

Source table: **`pg_directory_imports`** (2,407 real Bangalore PGs,
`directory_status = 'UNVERIFIED'`, unique `claim_code` `STG-…`).

```
TENANTS browse (public, no login):
  GET /api/pg-directory            search / filter / paginate / facets
  GET /api/pg-directory/{id}       detail + ledger reviews
  POST /api/pg-directory/interest  (login) express interest / visit / booking-request

OWNER claims a listing:
  GET  /api/pg-directory/claim?q=…     find listing (name / area / phone / STG-code)
  POST /api/pg-directory/claim         {ownerName, phone, email, message}
       → PG_CLAIM ledger row (SUBMITTED) + duplicate guard
       → listing shows "Verification Requested" badge (derived from pending claims)

OPS approves (x-admin-secret):
  GET /api/pg-directory/claim/admin    claim queue
  PUT /api/pg-directory/claim/admin    {claimId, action:'approve'|'reject', ...}
       approve → AUTOMATIC 6-STEP PIPELINE:
         1. find-or-create OWNER user (by phone/email), is_approved=true
         2. create real bookable pgs row  id = pgd-<directoryId>,
            owner_id = owner, status APPROVED, is_claimed true
         3. seed 1–4 rooms + beds (enriched pricing)
         4. directory row → CLAIMED, dashboard_access_enabled=true,
            promoted_pg_id=<pgs.id>
         5. PG_CLAIM ledger row → APPROVED
         6. in-app notification to the owner
```

**Result: the moment a claim is approved, the owner can log into the Owners
Dashboard and manage that exact listing** — it appears in
`GET /api/pgs?ownerId=<self>` (rooms, beds, tenants, rent, complaints all work
because the `pgs` row + rooms + beds were auto-created).

## 4. Core Business Flows

**Booking (tenant):**
```
GET  /api/pgs?city=Bangalore          approved listings only (public)
GET  /api/pgs/{id}                    rooms + beds
POST /api/bookings  (session)
     double-book guards + atomic bed claim (compare-and-swap):
     beds.update(status=OCCUPIED).neq(status=OCCUPIED) — one winner, 409 loser
PATCH/PUT /api/bookings               status changes (tenant cancel-only)
```

**Payments:** Razorpay `create-order → verify` + signed `webhook`
(`payment.captured` → payment COMPLETED, booking ACTIVE, bed OCCUPIED).
`GET/POST /api/payments` ledger for rent history; `/api/rent-records` rent view.

**Tenants (owner-side):** `/api/tenants` derives live tenants from bookings;
`POST /api/tenants` books a bed on behalf of a walk-in tenant (audited).

**KYC:** `POST /api/kyc` (session) → `users.kyc_doc` JSON (status PENDING).
Admin adjudication: `GET/PUT /api/kyc/admin` (x-admin-secret) → VERIFIED /
REJECTED + in-app notification. Statuses: NOT_STARTED → PENDING → VERIFIED/REJECTED.

**Community & feedback:** `activity_log` ledger — directory reviews
(`PG_DIRECTORY_REVIEW`), feature polls (`FEATURE_POLL` / `POLL_RESPONSE`),
app feedback (`APP_FEEDBACK`), notifications (`USER_NOTIFICATION`),
activity feed (`GET /api/activity-log`).

**Owner onboarding:** `/api/pg-setup` (questionnaire), `/api/pg-owner-profile`
(self-access only), `/api/owner-settings`, QR walk-in join `/api/qr/{pgId}`.

## 5. Security Model (hardened v2.2)

| Rule | Implementation |
|---|---|
| Passwords | stored ONLY in Supabase Auth (GoTrue). Legacy bcrypt login paths removed. |
| Admin ops | `x-admin-secret` header, fail-closed (`ADMIN_SECRET` env; no hardcoded fallback) |
| Owner data | `GET /api/pgs?ownerId=` requires session; non-admin sees own PGs only |
| Messages | `/api/messages*` session-gated; sender forced to authenticated user |
| Owner profile / setup review | self-access / admin-secret protected |
| Reviews helpful-vote | login required |
| activity_log writes | attributed to authenticated user only (admin may attribute others) |
| DDL exposure | `/api/db-sql`, `/api/init-db` sql field, `/api/pg-setup/review` → admin-secret only |
| URL credentials | removed — no `?password=` anywhere |
| Token revocation | in-memory blacklist on logout (restart-safe single instance) |

## 6. Environment Variables

```
DATABASE_URL                        (Prisma SQLite — currently unused by API)
NEXT_PUBLIC_SUPABASE_URL            https://rgkbkdxfekslaygvjngm.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY       publishable key (browser)
SUPABASE_SERVICE_ROLE_KEY           secret key (server only)
JWT_SECRET                          StayEg JWT signing key
ADMIN_SECRET                        ops/admin API secret (x-admin-secret)
NEXT_PUBLIC_APP_URL / _APP_NAME     branding
RESEND_API_KEY                      (optional) email fallback
RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET (optional) real payments
MSG91_*                             (optional) real SMS
```

## 7. Reusing This Backend for Another App

1. **Same DB, new client:** implement against the REST routes above — auth is
   stateless JWT, so any framework (React Native, Flutter, another Next app)
   works with `Authorization: Bearer` headers.
2. **Owners Dashboard:** it already exists as views — `GET /api/pgs?ownerId=me`,
   `/api/tenants`, `/api/rent-records`, `/api/analytics`, `/api/complaints`,
   `/api/messages/send`, `/api/pg-owner-profile`. A standalone dashboard only
   needs the login route + these endpoints.
3. **New vertical / city:** seed more rows into `pg_directory_imports` (keep
   `directory_status='UNVERIFIED'` + `claim_code`); the claim pipeline,
   directory search, and enrichment work unchanged.
4. **White-label:** brand fields live in env (`NEXT_PUBLIC_APP_*`); all
   business data is scoped per-table and role-scoped per-user.

## 8. Verification Log (what was tested)

- Tenant signup with real email OTP → User ID + password → logout → password
  login (GoTrue) → session-guarded endpoints accept the token.
- Owner claim submitted on a directory listing → visible in admin queue →
  approval auto-creates the bookable PG + rooms/beds → owner sees it under
  My PGs → tenant can book a bed on it.
- Booking: bed claim atomicity, cancellation returns bed to AVAILABLE.
- KYC: submit → PENDING → admin verify → VERIFIED + notification.
