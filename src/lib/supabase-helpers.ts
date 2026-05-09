// ============================================================================
// Shared helpers for detecting Supabase connectivity / table errors
// ============================================================================

/**
 * Returns true if the error indicates a missing Supabase table / relation.
 * Covers PostgreSQL error code 42P01 and common PostgREST messages.
 */
export function isTableNotFoundError(error: unknown): boolean {
  if (!error) return false;
  const e = error as Record<string, unknown> | null;
  const code = (e?.code as string) || '';
  const message = String(e?.message || e || '');
  return (
    code === '42P01' ||
    message.includes('does not exist') ||
    message.includes('Could not find')
  );
}

/**
 * Returns true if Supabase is unreachable or misconfigured.
 * Catches TypeError (fetch failed), network errors, and auth errors from
 * the placeholder client. Used to trigger demo-data fallback.
 */
export function isSupabaseUnavailable(error: unknown): boolean {
  if (!error) return false;
  if (isTableNotFoundError(error)) return true;
  const message = String(
    (error as Record<string, unknown>)?.message || error || ''
  ).toLowerCase();
  return (
    message.includes('fetch failed') ||
    message.includes('network') ||
    message.includes('econnrefused') ||
    message.includes('enotfound') ||
    message.includes('invalid api') ||
    message.includes('invalid url') ||
    message.includes('placeholder') ||
    message.includes('bad gateway') ||
    message.includes('service unavailable') ||
    message.includes('timeout')
  );
}
