import { NextRequest, NextResponse } from 'next/server';
import { verifyWebhookSignature } from '@/lib/razorpay';
import { supabase, isSupabaseReady } from '@/lib/supabase';
import { securityLog } from '@/lib/security';

/**
 * POST /api/payments/webhook
 *
 * Razorpay server-to-server webhook endpoint.
 *
 * Security:
 * - Validates webhook signature using RAZORPAY_KEY_SECRET
 * - Raw body is required for signature verification (no JSON parsing beforehand)
 * - Does NOT trust client-side data
 * - Idempotent: handles duplicate webhook deliveries gracefully
 *
 * Handled events:
 * - payment.captured: Mark payment COMPLETED, confirm booking, occupy bed
 * - payment.failed: Mark payment FAILED, release booking
 */
export async function POST(request: NextRequest) {
  // 1. Get raw body for signature verification
  const rawBody = await request.text();
  const webhookSignature = request.headers.get('x-razorpay-signature') || '';

  // 2. Verify webhook signature — reject if invalid
  if (!verifyWebhookSignature(rawBody, webhookSignature)) {
    securityLog.error('Webhook signature verification failed', { path: '/api/payments/webhook' });
    return NextResponse.json(
      { error: 'Invalid webhook signature' },
      { status: 401 },
    );
  }

  // 3. Parse body after verification
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const event = payload.event as string;
  const payloadData = payload.payload as Record<string, Record<string, unknown>> | undefined;
  const paymentEntity = payloadData?.payment?.entity as Record<string, unknown> | undefined;

  if (!paymentEntity) {
    securityLog.warn('Webhook missing payment entity', { event });
    return NextResponse.json({ error: 'Missing payment entity' }, { status: 400 });
  }

  const razorpayPaymentId = paymentEntity.id as string;
  const razorpayOrderId = paymentEntity.order_id as string;
  const status = paymentEntity.status as string;
  const amount = paymentEntity.amount as number; // in paise
  const method = paymentEntity.method as string;
  const capturedAt = paymentEntity.captured_at as number;
  const notes = (paymentEntity.notes || {}) as Record<string, string>;

  const pgId = notes.pgId;
  const bedId = notes.bedId;
  const userId = notes.userId;
  const paymentType = notes.type || 'ADVANCE';

  if (!pgId || !bedId) {
    securityLog.warn('Webhook missing pgId/bedId', { event, paymentId: razorpayPaymentId });
    return NextResponse.json({ received: true });
  }

  if (!isSupabaseReady()) {
    securityLog.error('Webhook: database not configured', { event });
    return NextResponse.json({ error: 'Database not ready' }, { status: 503 });
  }

  try {
    // 4. Handle payment.captured
    if (event === 'payment.captured' && status === 'captured') {
      await handlePaymentCaptured({
        razorpayPaymentId,
        razorpayOrderId,
        amount,
        method,
        capturedAt,
        pgId,
        bedId,
        userId,
        paymentType,
      });
      return NextResponse.json({ received: true });
    }

    // 5. Handle payment.failed
    if (event === 'payment.failed') {
      await handlePaymentFailed({
        razorpayPaymentId,
        razorpayOrderId,
        pgId,
        bedId,
        userId,
      });
      return NextResponse.json({ received: true });
    }

    // 6. Acknowledge other events
    return NextResponse.json({ received: true });
  } catch (error) {
    securityLog.error(`Webhook processing failed`, { event, paymentId: razorpayPaymentId });
    // Return 200 to prevent Razorpay from retrying indefinitely
    return NextResponse.json({ received: true, error: 'Processing failed' });
  }
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

async function handlePaymentCaptured(params: {
  razorpayPaymentId: string;
  razorpayOrderId: string;
  amount: number;
  method: string;
  capturedAt: number;
  pgId: string;
  bedId: string;
  userId?: string;
  paymentType?: string;
}) {
  const {
    razorpayPaymentId,
    razorpayOrderId,
    amount,
    method,
    capturedAt,
    pgId,
    bedId,
    userId,
    paymentType,
  } = params;

  // Check if payment already processed (idempotency)
  const { data: existingPayment } = await supabase
    .from('payments')
    .select('id, status')
    .eq('transaction_id', razorpayPaymentId)
    .maybeSingle();

  if (existingPayment?.status === 'COMPLETED') {
    securityLog.info('Webhook: duplicate payment captured, skipping', { paymentId: razorpayPaymentId });
    return;
  }

  // Create/update payment record
  const paymentData: Record<string, unknown> = {
    amount: amount / 100, // Convert paise to rupees
    type: paymentType || 'ADVANCE',
    method: mapRazorpayMethod(method),
    status: 'COMPLETED',
    paid_date: new Date(capturedAt * 1000).toISOString(),
    transaction_id: razorpayPaymentId,
    razorpay_order_id: razorpayOrderId,
  };

  if (userId) paymentData.user_id = userId;
  paymentData.pg_id = pgId;

  if (existingPayment) {
    // Update existing PENDING payment
    await supabase
      .from('payments')
      .update(paymentData)
      .eq('id', existingPayment.id);
  } else {
    // Create new payment record
    await supabase.from('payments').insert(paymentData);
  }

  // Find and confirm the booking for this bed+user
  const { data: pendingBooking } = await supabase
    .from('bookings')
    .select('id')
    .eq('bed_id', bedId)
    .eq('pg_id', pgId)
    .in('status', ['PENDING'])
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (pendingBooking) {
    // Confirm booking
    await supabase
      .from('bookings')
      .update({ status: 'CONFIRMED' })
      .eq('id', pendingBooking.id);

    // Link payment to booking
    if (existingPayment) {
      await supabase
        .from('payments')
        .update({ booking_id: pendingBooking.id })
        .eq('id', existingPayment.id);
    }
  }

  // Occupy the bed
  await supabase
    .from('beds')
    .update({ status: 'OCCUPIED' })
    .eq('id', bedId);

  securityLog.audit('Webhook: payment.captured processed', { paymentId: razorpayPaymentId, pgId, bedId });
}

async function handlePaymentFailed(params: {
  razorpayPaymentId: string;
  razorpayOrderId: string;
  pgId: string;
  bedId: string;
  userId?: string;
}) {
  const { razorpayPaymentId, razorpayOrderId, pgId, bedId, userId } = params;

  // Create a FAILED payment record
  await supabase.from('payments').insert({
    user_id: userId || null,
    pg_id: pgId,
    amount: 0,
    type: 'ADVANCE',
    method: 'RAZORPAY',
    status: 'FAILED',
    transaction_id: razorpayPaymentId,
    razorpay_order_id: razorpayOrderId,
  });

  // Cancel any pending booking for this bed
  const { data: pendingBooking } = await supabase
    .from('bookings')
    .select('id')
    .eq('bed_id', bedId)
    .eq('pg_id', pgId)
    .eq('status', 'PENDING')
    .maybeSingle();

  if (pendingBooking) {
    await supabase
      .from('bookings')
      .update({ status: 'CANCELLED' })
      .eq('id', pendingBooking.id);
  }

  // Free the bed (mark AVAILABLE if it was reserved)
  await supabase
    .from('beds')
    .update({ status: 'AVAILABLE' })
    .eq('id', bedId);

  securityLog.audit('Webhook: payment.failed processed', { paymentId: razorpayPaymentId, pgId, bedId });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mapRazorpayMethod(method: string): string {
  const map: Record<string, string> = {
    upi: 'UPI',
    card: 'CARD',
    netbanking: 'NET_BANKING',
    wallet: 'WALLET',
    emi: 'CARD',
  };
  return map[method] || 'RAZORPAY';
}

/**
 * Disable body parsing for this route — we need raw body for signature verification.
 * Next.js 16 with App Router uses standard Request objects.
 * The raw text is read directly above.
 */
export const dynamic = 'force-dynamic';
