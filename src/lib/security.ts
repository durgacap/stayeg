/**
 * Centralized security utilities for StayEg.
 *
 * - Input sanitization (XSS prevention)
 * - Rate limiting (in-memory, per-IP)
 * - Security-aware logging
 */

// ---------------------------------------------------------------------------
// 1. INPUT SANITIZATION
// ---------------------------------------------------------------------------

/** Strip HTML tags and normalize whitespace. Prevents stored XSS. */
export function sanitizeString(input: unknown, maxLength = 500): string {
  if (input === null || input === undefined) return '';
  const str = String(input)
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .trim();
  return str.length > maxLength ? str.slice(0, maxLength) : str;
}

/** Sanitize an email address (lowercase, trim, no HTML). */
export function sanitizeEmail(input: unknown): string {
  if (!input || typeof input !== 'string') return '';
  return input.trim().toLowerCase().replace(/[<>"']/g, '');
}

/** Sanitize a phone number (digits, +, spaces, dashes only). */
export function sanitizePhone(input: unknown): string {
  if (!input || typeof input !== 'string') return '';
  return input.trim().replace(/[^+\d\s\-()]/g, '');
}

/** Validate UUID format. */
export function isValidUUID(input: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input);
}

/** Validate a Supabase search query (escape LIKE wildcards). */
export function sanitizeSearchQuery(input: unknown): string {
  if (!input || typeof input !== 'string') return '';
  return input.trim().replace(/[%_\\]/g, '\\$&');
}

/** Validate that an enum value is in an allowed list. */
export function isValidEnum<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// 2. RATE LIMITING (in-memory, per IP)
// ---------------------------------------------------------------------------

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

// Cleanup stale entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitStore) {
    if (entry.resetAt <= now) rateLimitStore.delete(key);
  }
}, 5 * 60 * 1000);

/**
 * Check and enforce rate limit for an IP address.
 * Returns null if allowed, or a NextResponse 429 if rate limited.
 *
 * @param ip - Client IP address
 * @param windowMs - Time window in milliseconds (default: 60_000 = 1 minute)
 * @param maxRequests - Max requests in window (default: 30)
 */
export function checkRateLimit(
  ip: string,
  windowMs = 60_000,
  maxRequests = 30,
): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const key = ip;

  const entry = rateLimitStore.get(key);

  if (!entry || entry.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1 };
  }

  entry.count++;

  if (entry.count > maxRequests) {
    return { allowed: false, remaining: 0 };
  }

  return { allowed: true, remaining: maxRequests - entry.count };
}

/** Stricter rate limit for auth endpoints (5 req/min). */
export function checkAuthRateLimit(ip: string): { allowed: boolean; remaining: number } {
  return checkRateLimit(ip, 60_000, 5);
}

// ---------------------------------------------------------------------------
// 3. SECURITY LOGGING
// ---------------------------------------------------------------------------

type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'AUDIT';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  meta?: Record<string, unknown>;
}

function formatLog(entry: LogEntry): string {
  const base = `[${entry.timestamp}] [${entry.level}] ${entry.message}`;
  if (entry.meta && Object.keys(entry.meta).length > 0) {
    return `${base} ${JSON.stringify(entry.meta)}`;
  }
  return base;
}

/** Log a security-related event. Only prints in development. */
function log(level: LogLevel, message: string, meta?: Record<string, unknown>) {
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    meta: meta ? sanitizeMeta(meta) : undefined,
  };

  const formatted = formatLog(entry);

  if (process.env.NODE_ENV === 'development') {
    if (level === 'ERROR') console.error(formatted);
    else if (level === 'WARN') console.warn(formatted);
    else console.log(formatted);
  }

  // In production, you'd send to a logging service (Datadog, Sentry, etc.)
}

function sanitizeMeta(meta: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    // Never log sensitive fields
    if (['password', 'token', 'secret', 'authorization', 'cookie'].includes(key.toLowerCase())) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

export const securityLog = {
  info: (msg: string, meta?: Record<string, unknown>) => log('INFO', msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => log('WARN', msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => log('ERROR', msg, meta),
  audit: (msg: string, meta?: Record<string, unknown>) => log('AUDIT', msg, meta),
};
