-- ================================================================
-- STAYEG MIGRATION 008 — Razorpay columns on `payments`
-- Run in: Supabase Dashboard -> SQL Editor
--
-- Root cause (production-readiness test, 2026-12-24):
-- POST /api/payments/verify inserts razorpay_order_id / razorpay_payment_id
-- but those columns never existed, so EVERY verified payment failed with 500
-- AFTER the tenant had already paid (PGRST204). The API now falls back to
-- storing the ids in `notes` until this migration is applied; run it to
-- upgrade to first-class columns + replay protection.
-- ================================================================

ALTER TABLE payments ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS razorpay_signature TEXT;

-- Replay protection: one Razorpay payment id can only be recorded once
CREATE UNIQUE INDEX IF NOT EXISTS payments_razorpay_payment_id_unique
  ON payments (razorpay_payment_id)
  WHERE razorpay_payment_id IS NOT NULL;
