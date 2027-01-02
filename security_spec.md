# StayEg Hybrid Firebase Security Specification (Phase 0)

## 1. Architecture Boundary
- **Supabase Postgres**: Owns all main StayEg application domain data (`pgs`, `pg_directory`, `rooms`, `beds`, `tenants`, `bookings`, `rent_records`, `payments`, `reviews`, `complaints`, `kyc`, `notifications`, `messages`, `community`).
- **Firebase Auth**: Owns identity verification (Google Sign-In via `signInWithPopup`, Email/Password sign-up/login with free `sendEmailVerification()`, and password reset).
- **Firebase Firestore** (database `ai-studio-stayeg-c7433d04-8e7c-418a-bc3c-18fb76b87788`): Owns Auth user metadata (split public/private), AI Agents (`ai_team_tasks`, `agent_sops`, `ai_projects`, `ai_project_tasks`, `automations` + `runs`), Company Operational System (`ops_system_issues`, `ops_health_runs`, `hq_records`), and RBAC/control plane (`admins`, `staff_members`, `agent_access_config`).

## 2. Data Invariants
1. **Default-Deny Safety Net**: Every unspecified path is denied for read and write.
2. **Email Verification Gate**: Every write operation requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Spoof-Proof Admin Check**: Bootstrapped founder admin (`durgabizmeals@gmail.com`) is accepted ONLY when `request.auth.token.email_verified == true`. Never trust unverified emails or client-supplied role claims.
4. **PII Isolation**: User PII (`email`, `phone`, `city`) lives exclusively in `/users/{userId}/private/info` and is readable/writable strictly by `isOwner(userId)` or `isAdmin()`.
5. **No Self-Assigned Roles**: Users cannot create or mutate `/admins/{uid}`, `/staff_members/{uid}`, or `/agent_access_config/{configId}`, and cannot set `role: "ADMIN"` in `/users/{userId}/public/profile`.
6. **Master Gate on Subcollections**: `/automations/{automationId}/runs/{runId}` verifies the parent automation document exists (`exists(...)`) before creating a run.
7. **Referential Integrity**: `/ai_project_tasks/{taskId}` verifies `projectId` exists in `/ai_projects` when `projectId` is present and non-empty.
8. **Temporal & Immutable Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update; `ownerId` and `createdAt` cannot change on update.
9. **Path & Size Hardening**: Every single-document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string field enforces explicit `.size()` bounds.

## 3. Dirty Dozen Adversarial Payloads
1. **Shadow Field Injection** on `/ai_team_tasks/{id}` create: includes `"isAdminOverride": true` → `PERMISSION_DENIED` (`hasOnly` check).
2. **Unverified Admin Email Spoof**: token has `email: "durgabizmeals@gmail.com"`, `email_verified: false` reading `/hq_records` → `PERMISSION_DENIED`.
3. **Owner ID Spoofing** on `/ai_team_tasks/{id}` create: `ownerId` != `request.auth.uid` → `PERMISSION_DENIED`.
4. **Self-Assigned Admin Role** on `/users/{uid}/public/profile` create: `role: "ADMIN"` → `PERMISSION_DENIED` (enum restricted to `TENANT|OWNER|VENDOR`).
5. **Cross-User PII Read** on `/users/{otherUid}/private/info` get → `PERMISSION_DENIED`.
6. **Blanket List Scraping** on `/hq_records` list by non-staff authenticated user → `PERMISSION_DENIED`.
7. **Privilege Escalation** on `/agent_access_config/GLOBAL` update by `STAFF` (non-admin) → `PERMISSION_DENIED`.
8. **Orphaned Automation Run** on `/automations/missing-id/runs/run-1` create → `PERMISSION_DENIED` (`exists()` parent gate).
9. **Orphaned Project Task** on `/ai_project_tasks/t1` create with non-existent `projectId: "ghost"` → `PERMISSION_DENIED`.
10. **Path Poisoning** on `/ai_team_tasks/bad$id%with spaces` create → `PERMISSION_DENIED` (`isValidId`).
11. **Value Poisoning** on `/ai_team_tasks/t1` update with `title` length > 300 chars or boolean type → `PERMISSION_DENIED` (`isValidAiTeamTask`).
12. **Timestamp Forgery** on `/hq_records/r1` create with client timestamp instead of `request.time` → `PERMISSION_DENIED`.
