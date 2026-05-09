// ============================================================================
// Shared OTP Store — In-memory store accessible by all API routes
// ============================================================================
//
// Why this file exists:
//   In Next.js App Router, each API route is a separate module.
//   Module-scoped variables in one route cannot be accessed by another.
//   This shared module lets both /api/auth/otp and /api/auth read/write
//   the same verified-phones Map.
//
// In production, replace this with Redis or your database.
// ============================================================================

export interface VerifiedEntry {
  token: string;
  phone: string;
  role: string;
  expiresAt: number; // Unix ms
}

export const verifiedPhones = new Map<string, VerifiedEntry>();

// ---------------------------------------------------------------------------
// Rate-limit and OTP stores (also shared)
// ---------------------------------------------------------------------------
export interface OTPEntry {
  otp: string;
  expiresAt: number;
  createdAt: number;
  role: string;
  attempts: number;
}

export interface RateLimitEntry {
  sends: number;
  windowStart: number;
  lastSendAt: number;
  verifies: number;
}

export const otpStore = new Map<string, OTPEntry>();
export const rateLimitStore = new Map<string, RateLimitEntry>();
