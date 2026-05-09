# Dependency Audit — Potentially Removable Packages

> **WARNING**: Do not remove any of these without thorough testing. Run a full grep
> for each package name and verify no dynamic imports or config files reference them.

## Dependencies (production)

| Package | Reason | Notes |
|---------|--------|-------|
| `next-auth` | Not imported anywhere; app uses custom JWT auth | NextAuth.js v4 not configured |
| `@supabase/ssr` | App uses `@supabase/supabase-js` directly | SSR helpers never imported |
| `next-intl` | Not configured; no i18n middleware or locale routing | Dead code |
| `msg91otp` | Notifications use raw fetch calls | OTP SDK never imported |
| `pg` | PostgreSQL driver; app connects via Supabase client | Leftover from pre-Supabase architecture |
| `postgres` | Another PostgreSQL driver; same reason | Leftover from pre-Supabase architecture |

## DevDependencies

| Package | Reason | Notes |
|---------|--------|-------|
| `better-sqlite3` | Leftover from Prisma+SQLite architecture | Now using Supabase |
| `@types/pg` | Type definitions for unused `pg` driver | Can remove alongside `pg` |
