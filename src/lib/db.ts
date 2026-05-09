// This file re-exports Supabase helpers for convenience.
// All database operations go through Supabase — Prisma/SQLite are no longer used.
export * from '@/lib/supabase-db';

// Re-export db alias for backward compatibility
export { supabase as db } from '@/lib/supabase';
export { supabaseAdmin } from '@/lib/supabase';
