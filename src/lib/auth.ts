import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET || '';
  if (!secret) {
    throw new Error(
      '[CRITICAL] JWT_SECRET environment variable is not set. ' +
      'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64url\'))" ' +
      'and add it to your .env file.'
    );
  }
  return secret;
}
const JWT_EXPIRES_IN = '7d';
const BCRYPT_ROUNDS = 12;

// ---------------------------------------------------------------------------
// Password hashing
// ---------------------------------------------------------------------------

/** Hash a plaintext password with bcrypt (12 rounds). */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

/** Verify a plaintext password against a stored bcrypt hash. */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// ---------------------------------------------------------------------------
// JWT tokens
// ---------------------------------------------------------------------------

export interface JWTPayload {
  userId: string;
  role: string;
  email: string;
}

/** Sign a JWT containing userId, role, and email. */
export function signJWT(payload: JWTPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: JWT_EXPIRES_IN });
}

/**
 * Verify a JWT and return the payload, or null if invalid / expired.
 * This is the single source of truth for token validation.
 */
export function verifyJWT(token: string): JWTPayload | null {
  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) return null;
    return jwt.verify(token, secret) as JWTPayload;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Password strength
// ---------------------------------------------------------------------------

/** Validate password meets minimum security requirements. */
export function isPasswordStrong(password: string): { ok: boolean; message: string } {
  if (password.length < 8) return { ok: false, message: 'Password must be at least 8 characters' };
  if (password.length > 128) return { ok: false, message: 'Password is too long' };
  if (!/[A-Z]/.test(password)) return { ok: false, message: 'Password must contain at least one uppercase letter' };
  if (!/[a-z]/.test(password)) return { ok: false, message: 'Password must contain at least one lowercase letter' };
  if (!/[0-9]/.test(password)) return { ok: false, message: 'Password must contain at least one number' };
  return { ok: true, message: '' };
}

/** Generate a random 32-byte hex string for reset tokens. */
export function generateResetToken(): string {
  return crypto.randomBytes(32).toString('hex');
}
