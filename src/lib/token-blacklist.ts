/**
 * Shared JWT token blacklist — StayEg v2.1
 * ==========================================
 * In-memory blacklist of revoked tokens, shared between POST /api/auth/logout
 * (writer) and requireSession (reader) via globalThis so Next.js route
 * hot-reload doesn't split the map into per-module instances.
 *
 * SECURITY FIX (v2.1): previously the blacklist existed only inside the logout
 * route module and was never consulted — logged-out tokens stayed valid for
 * their full 7-day lifetime. requireSession now checks this list.
 *
 * Note: in-memory scope is per server instance (fine for single-instance dev
 * and single-node deploys; a production multi-node setup should move this to
 * Redis or short-lived access tokens + refresh rotation).
 */

interface BlacklistEntry {
  expiresAt: number;
}

const g = globalThis as typeof globalThis & {
  __stayegTokenBlacklist?: Map<string, BlacklistEntry>;
  __stayegTokenBlacklistCleanup?: ReturnType<typeof setInterval>;
};

const blacklist: Map<string, BlacklistEntry> =
  g.__stayegTokenBlacklist || (g.__stayegTokenBlacklist = new Map());

// Periodic cleanup of expired entries (every 5 minutes)
if (!g.__stayegTokenBlacklistCleanup) {
  g.__stayegTokenBlacklistCleanup = setInterval(
    () => {
      const now = Date.now();
      for (const [token, entry] of blacklist) {
        if (entry.expiresAt < now) blacklist.delete(token);
      }
    },
    5 * 60 * 1000
  );
  // Don't hold the event loop open in serverless environments
  (g.__stayegTokenBlacklistCleanup as unknown as { unref?: () => void }).unref?.();
}

/**
 * Blacklist a token until the given epoch-ms timestamp (defaults to 24h).
 */
export function blacklistToken(token: string, untilMs: number = Date.now() + 86_400_000): void {
  if (!token) return;
  blacklist.set(token, { expiresAt: untilMs });
}

/**
 * Check whether a token has been revoked and not yet expired out of the list.
 */
export function isTokenBlacklisted(token: string): boolean {
  if (!token) return false;
  const entry = blacklist.get(token);
  if (!entry) return false;
  if (entry.expiresAt < Date.now()) {
    blacklist.delete(token);
    return false;
  }
  return true;
}
