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

    // Verify payment signature
    const isValid = await verifyPayment({ orderId, paymentId, signature });
    if (!isValid && signature) {
      return NextResponse.json({ error: 'Payment verification failed' }, { status: 400 });
    }

    // Record the payment in database
    const { data: payment, error } = await supabase
      .from('payments')
      .insert({
        user_id: authResult.user.id,
        pg_id: pgId || null,
        booking_id: bookingId || null,
        amount: amount || 0,
        type: type || 'RENT',
        method: method || 'RAZORPAY',
        status: 'COMPLETED',
        paid_date: new Date().toISOString(),
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
      })
      .select()
      .single();

    if (error) throw error;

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
