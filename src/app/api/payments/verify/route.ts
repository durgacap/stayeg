/**
 * POST /api/payments/verify
 *
 * Verifies a RazorPay payment and records it in the database.
 */

import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { verifyPayment } from '@/lib/razorpay';
import { sendNotification } from '@/lib/notifications';

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    // CONTRACT FIX (v2.1): accept RazorPay client field aliases — the booking
    // modal sends razorpayOrderId/razorpayPaymentId/razorpaySignature, which
    // previously failed the orderId/paymentId check with a 400.
    const orderId = body.orderId || body.razorpayOrderId;
    const paymentId = body.paymentId || body.razorpayPaymentId;
    const signature = body.signature || body.razorpaySignature;
    const { amount, pgId, bookingId, type, method } = body;

    if (!orderId || !paymentId) {
      return NextResponse.json({ error: 'Order ID and Payment ID are required' }, { status: 400 });
    }

    // Verify payment signature.
    // FAIL-CLOSED: verifyPayment now returns false for any real order without
    // a valid signature (simulated `order_mock_` orders are the only ones that
    // pass without one), so a missing signature can never record a COMPLETED
    // payment for a live RazorPay order.
    const isValid = await verifyPayment({ orderId, paymentId, signature });
    if (!isValid) {
      return NextResponse.json({ error: 'Payment verification failed' }, { status: 400 });
    }

    // Record the payment in database.
    // Preferred: first-class razorpay_* columns (migration 008).
    // Fallback: if the migration has not been applied yet (PGRST204), insert
    // without them and preserve the ids inside `notes` so no payment data is
    // lost — a payment must NEVER be lost after successful verification.
    const razorpayMeta = `razorpay_order_id=${orderId}; razorpay_payment_id=${paymentId}`;
    let inserted: Record<string, unknown> | null = null;
    let insertError: { message: string; code?: string } | null = null;

    const baseRow = {
      user_id: authResult.user.id,
      pg_id: pgId || null,
      booking_id: bookingId || null,
      amount: amount || 0,
      type: type || 'RENT',
      method: method || 'RAZORPAY',
      status: 'COMPLETED',
      paid_date: new Date().toISOString(),
    };

    {
      const res = await supabase
        .from('payments')
        .insert({ ...baseRow, razorpay_order_id: orderId, razorpay_payment_id: paymentId })
        .select()
        .single();
      if (res.error) {
        insertError = res.error;
      } else {
        inserted = res.data as Record<string, unknown>;
      }
    }

    if (!inserted) {
      const res = await supabase
        .from('payments')
        .insert({ ...baseRow, notes: razorpayMeta })
        .select()
        .single();
      if (res.error) {
        console.error('POST /api/payments/verify insert error:', insertError?.message, '| fallback:', res.error.message);
        return NextResponse.json({ error: 'Could not record the payment. Please contact support with your payment ID.' }, { status: 500 });
      }
      inserted = res.data as Record<string, unknown>;
      insertError = null;
    }

    const payment = inserted;

    // Send payment confirmation notification
    try {
      await sendNotification({
        userId: authResult.user.id,
        type: 'PAYMENT_SUCCESS',
        title: 'Payment Successful',
        message: `Your payment of ₹${amount} has been processed successfully.`,
        email: authResult.user.email,
      });
    } catch {
      // Notification failure shouldn't block payment
    }

    // Notify the PG owner — rent income is the owner's most important event
    try {
      if (pgId) {
        const { data: pgRow } = await supabase
          .from('pgs')
          .select('id, name, owner_id')
          .eq('id', pgId)
          .single();
        const owner = pgRow as { owner_id?: string; name?: string } | null;
        if (owner?.owner_id && owner.owner_id !== authResult.user.id) {
          const { notifyUser } = await import('@/lib/user-notifications');
          await notifyUser(
            String(owner.owner_id),
            `Rent received — ₹${Number(amount || 0).toLocaleString('en-IN')}`,
            `${authResult.user.name || 'A tenant'} paid for ${owner.name || 'your PG'} via ${(method || 'ONLINE').toLowerCase()}.`,
            'SUCCESS',
            { kind: 'rent-received', pgId, paymentId: (payment as { id?: string }).id, tenantId: authResult.user.id }
          );
        }
      }
    } catch {
      // Owner notification failure must not block payment success
    }

    return NextResponse.json({ success: true, payment });
  } catch (error: any) {
    console.error('POST /api/payments/verify error:', error);
    return NextResponse.json({ error: 'Payment verification failed' }, { status: 500 });
  }
}
