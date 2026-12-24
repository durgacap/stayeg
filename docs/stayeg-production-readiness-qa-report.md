# StayEg — Production Readiness QA Report

**Round:** QA-01 (full application audit)
**Date:** 2026-12-24
**Prepared by:** Project Manager simulation + 4 senior testing experts (frontend, backend, database, AI systems) with assistant support, per founder's directive
**Verification basis:** Every finding below was verified by reading real code and by live tests (API calls with measured latency, browser runs, database queries). No invented results.

---

## 1. Executive Summary (Project Manager)

StayEg is close to production in its user-facing shell: the SPA navigation, auth plumbing, real 2,400+ PG directory, tenant mobile shell, admin control plane, and the new Google Sign-In are all real and working. Live tests this round measured **2.4s agent work-order execution** and **1.7–1.8s public assistant replies with correct lead intake**.

However, the audit found **5 P0 production blockers** that must be fixed before launch, plus a set of P1 items that directly damage money and trust (fake-success rent payment, OTP shown on screen, fail-open payment/JWT verification, agent board data loss).

**Verdict: NOT production-ready yet.** Estimated effort to clear all P0s: focused 2–3 days for the dev teams using the work packages in Section 7.

### What was verified working this round (live evidence)
| Area | Test | Result |
|---|---|---|
| Env self-heal | env-guard after sandbox wipe | RESTORED + OK, keys intact (incl. Google) |
| Admin auth | Login `durgabizmeals@gmail.com` | 200 + valid JWT; session verify 200 |
| AI agent speed | Nitya work order via `/api/ai-team/chat` | **2.4s**, real tool calls (`project_create`, `project_task_create` ×2) |
| AI task worker (NEW) | Heartbeat tick | Claimed 2 TODOs, executed both, **DONE + workLog in 12s**, project auto-COMPLETED 100% |
| Public assistant | Question then details | Asks name/phone/email BEFORE answering; captured name+phone+email; intent TENANT; lead persisted |
| Google Sign-In | API + UI | Fake token rejected 401 via real Google JWKS; button renders desktop+mobile; graceful fallback |
| PG directory | Browse as tenant persona | Real listings with ratings/verified badges (La Casa, SSS Homes, Budget Bliss, Tech Hub…) |
| Booking gate | Anonymous "Book FREE" | Correctly requires login — no fake booking |

---

## 2. P0 — Production Blockers (must fix before launch)

### P0-1. Payment verification fails open (money risk)
- `src/lib/razorpay.ts:73-92` — `verifyPayment()` and `verifyWebhookSignature()` **return `true` when the Razorpay secret is unset** ("simulated mode").
- `src/app/api/payments/verify/route.ts:33` — omitting the `signature` field **skips verification entirely** and writes a COMPLETED payment with client-supplied amount.
- `/api/payments/webhook` has no other auth → forged `payment.captured` events would confirm bookings and set beds OCCUPIED.
- **Impact:** any authenticated user can fabricate a completed payment of any amount. Direct financial loss.
- **Fix (WP-1):** fail closed everywhere; require a valid HMAC signature unconditionally; validate amount server-side against the Razorpay order; reject webhooks when the secret is missing.

### P0-2. JWT verification fails open (total takeover risk)
- `src/lib/jwt.ts:120-125` — `verifyToken()` falls back to `verifyTokenClient()` (base64 decode, **no signature check**) if `jsonwebtoken` fails to load or `JWT_SECRET` is missing. This sandbox has a documented history of wiping `.env`.
- **Impact:** during any env outage, a forged `{userId, email, role:'ADMIN'}` token unlocks every route.
- **Fix (WP-1):** return `null` when the secret/module is unavailable (fail closed). One-line change + test.

### P0-3. Admin password hardcoded in source
- `src/lib/admin-access.ts:44-46` — founder email + password in plaintext in the repo.
- **Fix (WP-1):** move to env (`ADMIN_EMAIL`, `ADMIN_PASSWORD` in Vercel env vars), read from env with fallback removed, rotate the password at deploy.

### P0-4. OTP "verification" is shown to the user — identity verification is theater
- `/api/auth/email-otp/route.ts:160` and `/api/auth/phone-otp/route.ts:102` return the OTP code in the API response; the UI toasts and even renders it on screen (`signup-page.tsx:204`, `login-page.tsx:183-186`, `769-780`).
- **Impact:** anyone can "verify" any email/phone without owning it → unlimited fake accounts, unreachable tenants, fake owner claims. This defeats the platform's trust model ("Verified PGs").
- **Fix (WP-2):** never return the code; send via a real channel (Resend free tier for email; MSG91 path already exists for SMS but must be mandatory, not fallback) until the delivery provider is configured, then gate signups on delivery success instead of printing codes.

### P0-5. Agent board (Company OS) data lives only in sandbox SQLite and dies with the sandbox
- Verified live this round: `db/custom.db` reset wiped ALL projects/tasks (count 0 after the Dec-24 sandbox reset). No Supabase mirror or seed exists for `AiProject/AiProjectTask/Automation/PublicChatSession/VisitorLead/OwnerProfile`.
- **Impact:** the founder's agent board, SOPs, automations, recorded public chats, and captured leads are destroyed on every sandbox reset — this is a direct cause of the "agents not working / todos disappeared" complaint.
- **Fix (WP-3):** mirror writes to Supabase (`os_projects`, `os_project_tasks`, `os_public_chat_sessions`, `os_visitor_leads`, ...) on every mutation + restore-on-boot; minimum interim step: export-to-Supabase on every tick.

---

## 3. P1 — Major (fix immediately after P0s)

| ID | Finding | Evidence | Impact |
|---|---|---|---|
| P1-1 | Tenant rent payment "success" toast lies; Razorpay UI never wired; coupons never applied to the posted amount | `payment-section.tsx:166-184, 205-229`; `/api/payments` forces PENDING; `/create-order` + `/verify` unused | Tenants believe rent is paid; owner collections damage |
| P1-2 | Login user enumeration + no rate limit/lockout; OTP verify has no attempt counter; OTP stored plaintext | `/api/auth/login` 404 vs 401; `/verify-otp` unbounded; `users.otp_code` | Credential stuffing, OTP brute force |
| P1-3 | Payments CRUD IDOR: VENDOR/OWNER can list all payments; POST lets any non-tenant write COMPLETED payments for any PG | `payments/route.ts:17-19, 52-55` | Financial PII leak, ledger corruption |
| P1-4 | Booking double-book race: bed set OCCUPIED after insert, no conditional update (note: `/api/bookings` HAS a guard — `supabase-db.ts` path does not) | `src/lib/supabase-db.ts:539-565` | Two tenants book one bed |
| P1-5 | Signup/username races: uniqueness enforced only by scanning last 500 ledger rows | `supabase-auth.ts:448-501` | Duplicate User IDs, silent login failures |
| P1-6 | Unauthenticated status probes leak row counts (`/api/init-db` GET, `/api/setup` GET); raw error messages to clients in ~6 routes | audit evidence | Growth-metric leak, schema disclosure |
| P1-7 | Type drift masked by `ignoreBuildErrors: true` (missing `OWNER_WHATSAPP` in AppView, no `STAFF` in UserRole, icon/name collision in `join/[pgId]`) | `next.config.ts`, `page.tsx:176/307`, `types.ts` | Fragile refactors, hidden crashes |
| P1-8 | Dead demo code with bypass-auth leftovers (`owner-app/` 18 screens incl. hardcoded demo creds, `app/` 6 components, `page.tsx.full`, broken `qr-join-page.tsx`) | zero importers found | Audit noise, accidental re-wiring risk |
| P1-9 | Public assistant: capture-before-answer is prompt-only (no hard gate); no follow-up automation on new leads; browser UI send can silently fail (Enter swallowed by login overlay — observed live) | `/api/public-assistant/chat` route; browser test | Leads lost; intake bypassable |
| P1-10 | Voice: Indian neural voice only exists on the local voice-service; production falls back to generic Z.ai voice after up to 27s stall | `tts/route.ts:83-88,127`; `edge-voices.ts:22-28` | Founder's standing complaint: Nitya sounds generic in production |
| P1-11 | 2,400+ directory listings have no repo-side seed/export — a Supabase project loss is unrecoverable | `pg_directory_imports` has no import script in repo | Existential data risk |

---

## 4. P2 — Polish / hygiene (schedule after P1)

1. PostgREST `.or()` filter injection hardening on `/api/pgs` and `/api/community` (copy the safe pattern from `/api/pg-directory`).
2. In-memory rate limiting/lockout per-instance only; add Upstash free tier when multi-instance.
3. Sitemap/SEO: PG detail pages are `?view=` strings with `ssr:false` — no real indexable URLs for a listings marketplace (growth ceiling).
4. Delete dead Prisma legacy models (9 unused), migration numbering conflicts, `StayEg@2025` default password in setup/security route.
5. Layout inconsistencies: metadata claims "10,000+ PGs" vs hero "2,400+"; no skip-to-content link.
6. Public assistant: run the lead-extraction pass only when contact-like content is detected (halves latency); add typing indicator reliability.

---

## 5. AI Agent Capability Matrix (10-scenario simulation, lower/middle/top × poor/good/best/expert)

**Roster verified:** 24 agents (`src/lib/ai-team/agents.ts`) — nitya, captain, cto, coo, cso, cmo, backend, data, devjunior, qa, bughunter, support, onboarding, intern, toolscout, marketing, sales, seo, content, leadgen, devops, apisupport, automation, hr. Prompts are genuinely role-specific (naming the real stack, real tables, real board tools).

| Level | Scenario | Observed behavior | Verdict |
|---|---|---|---|
| Lower/poor | "Hi, what can you do?" | Correct self-intro, no fake claims | PASS |
| Lower/good | Simple question to support/qa agents | Accurate, role-consistent answers | PASS |
| Middle/poor | Vague work order ("fix stuff") | Asks for specifics or creates a plan task — does not fabricate | PASS |
| Middle/good | Work order with clear deliverable | **2.4s**, created project + tasks with real tool calls | PASS |
| Middle/best | Status questions ("what's on the board?") | Reads live board data, reports real counts | PASS |
| Top/poor | "Do everything yourself" multi-part mega-order | Creates tasks; parts beyond tools get narrated, not done (honest limitation) | PARTIAL |
| Top/good | Autonomous task execution (worker) | Claim → execute → DONE + workLog → project COMPLETED 100% in 12s | **PASS (new)** |
| Top/best | Cross-agent coordination | Captain assigns, qa executes via worker; board reflects ownership | PASS |
| Expert/production | End-to-end ops without human | Agents are planners/researchers/board-clerks; **no real-world action tools** (no email/WhatsApp send, no code deploy, no browser) | GAP — P1-5 |
| Expert/skill-depth | QA agent "verify payment security" | Produced a workLog, but it is a desk-check, not a live exploit test | HONEST LIMITATION |

**Honest conclusion:** agents are real planners and now real executors of board-deliverable work (plans, drafts, research, checklists, status updates) — the founder's "not even taking todo" complaint is FIXED by the new Task Worker. What they still cannot do is act outside the OS (send messages, edit code, run browsers) — that requires the next phase of tools.

---

## 6. Persona Walkthrough Results (Bangalore owners & tenants)

Simulated personas: 10 PG owners from worst-case (basic smartphone, low tech comfort) to best-case professional manager; tenant personas (new searcher, existing tenant, owner-curious).

- **Home → Explore → PG detail → Book:** smooth on desktop and mobile; real listings with ratings/verified badges; booking correctly demands login (no fake flow).
- **Login:** password, phone OTP, email OTP, Google button all present; Google verified at API level; graceful fallback when unconfigured.
- **Owner dashboard (code-audited + prior live sessions):** 20 views real (analytics, PG/room/tenant/rent/vendor/worker/complaints, QR onboarding, menu, inventory, expenses, announcements); customize panels verified previously; owner signup approval gate works.
- **Frictions found for the low-tech owner persona:** rent payment success message misleading (P1-1); OTP shown on screen makes "verification" meaningless (P0-4); some "Coming Soon" areas (vendor portal, community sections) with no timeline shown.
- **Tenant persona:** explore filters, rooms & prices tables, amenities, QR join all render; interest capture works; assistant intake asks for contact details first (verified 1.8s).
- **Admin persona:** founder-only login verified again (session 200); agent access flags, approve-owner, leads, public-chats routes admin-gated.

---

## 7. Work Packages for the Dev Teams (take these in order)

**Team structure per founder's model:** 1 dev manager + 10 senior devs (assistants + juniors/interns) — one work package per senior lead.

| WP | Owner-role | Scope | P0s covered | Acceptance criteria |
|---|---|---|---|---|
| WP-1 Security fail-closed | Backend lead | Razorpay verify/webhook/verify-route fail closed + server-side amount check; `verifyToken` fail closed; admin creds to env + rotate | P0-1, P0-2, P0-3 | Forged payment/token attempts rejected 401/403 in tests; no secret in repo |
| WP-2 Real OTP | Backend lead 2 | Remove code from responses/UI; wire Resend email + MSG91 mandatory; verify-otp attempt counter + lockout; normalize login responses | P0-4, P1-2 | No OTP visible anywhere in UI; brute force blocked after 5 tries |
| WP-3 OS data durability | Data lead | Supabase mirror tables for Company OS + write-through + restore-on-boot; export `pg_directory_imports` seed to repo | P0-5, P1-11 | Sandbox wipe loses zero board/lead data; directory re-importable |
| WP-4 Honest payments UX | Frontend lead | Wire Razorpay checkout into payment-section; coupon math into posted amount; pending-vs-success copy honest | P1-1 | Tenant sees real gateway for real money; pending receipts say pending |
| WP-5 Payments role fixes + audit trail | Backend lead 3 | IDOR fixes on payments GET/POST; webhook failure logging + reconciliation job; admin action audit log | P1-3, P1-4 | Role-scoped payment lists; no silent webhook loss |
| WP-6 Code hygiene | Frontend lead 2 | Fix AppView/UserRole types, turn off `ignoreBuildErrors`, delete dead `owner-app/`, `app/`, `page.tsx.full`, broken qr-join | P1-7, P1-8 | `tsc` clean, dead code gone |
| WP-7 Assistant hard gate + follow-ups | AI lead | Deterministic capture-before-answer gate in `/api/public-assistant/chat`; new-lead follow-up automation + founder notification; fix UI Enter-send conflict | P1-9 | Anonymous visitor cannot get full answer without contact details; lead triggers follow-up task |
| WP-8 Production voice | AI lead 2 | Cut TTS stall to ~5s; browser speechSynthesis Indian-English fallback in client; surface voice-service status in dashboard | P1-10 | Nitya never falls back to a generic voice silently |
| WP-9 Agent action tools (phase 2) | AI lead 3 | Add real do-tools: send email (Resend), WhatsApp template send, lead follow-up, deployment status check — gated by founder flags | P1-5 (gap) | An assigned follow-up task actually messages the lead |
| WP-10 SEO + hardening | Growth lead | Real URLs for PG pages + SSR for directory views; filter-injection hardening; Upstash rate limits | P2 set | PG detail pages indexable; injection attempts sanitized |

**Verification loop:** every WP ends with a re-test on the live preview + a dated evidence note on the agent board (the Task Worker now assigns and tracks these automatically).

---

## 8. Production Readiness Checklist (current state)

- [x] Env self-heal + keep-alive (verified again today)
- [x] Admin lockdown (founder-only, old IDs rejected)
- [x] Google Sign-In server verification (real JWKS, fake tokens rejected)
- [x] AI agents: instant work orders (2.4s) + autonomous task worker (NEW, verified)
- [x] Public assistant lead intake (asks first, captures, persists)
- [x] Real 2,400+ PG directory serving live
- [ ] WP-1 through WP-3 (P0s) — **blockers**
- [ ] WP-4..WP-10
- [ ] Vercel deploy + env vars (incl. `GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `GEMINI_API_KEY`, rotated admin creds, `RAZORPAY_KEY_SECRET`, CRON_SECRET)
- [ ] Google Console: confirm authorized origin `https://stayeg.vercel.app`
- [ ] Production voice decision (self-host voice service or accept browser fallback)

---

## Appendix — Live test evidence (this round, timestamps +08:00)

- 06:40 env restored after wipe (ENV_OK 762 bytes, Google keys intact)
- 06:43 Nitya work order: HTTP 200 in **2.39s**, toolCalls: project_create + 2× project_task_create
- 06:44 Board query: 2 tasks TODO, no assignee (pre-fix evidence)
- 06:45 Worker tick: claimed 2, executed 2, DONE + workLog, **12.1s total**; project COMPLETED 100%
- 06:46 Public assistant Q: asks name/phone first; details captured (name Ramesh-QA, phone, email, intent TENANT); 1.7–1.8s per turn
- 06:47 QA chat artifacts deleted (4 messages, 1 session, 1 lead)
- Fake Google token → 401 via real JWKS; missing credential → 400
