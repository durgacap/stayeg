import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { ledgerInsert } from '@/lib/directory-ledger';

/**
 * POST /api/contact — public contact form.
 *
 * Persistence strategy (production-safe):
 *   1. Primary: `contact_submissions` table (if provisioned).
 *   2. Fallback: activity_log ledger (entity_type = CONTACT_MESSAGE) — the
 *      project's proven service-writable store, so the form never hard-fails.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, email, subject, message } = body;

    if (!name || !email || !subject || !message) {
      return NextResponse.json(
        { error: 'name, email, subject, and message are required' },
        { status: 400 }
      );
    }

    const clean = {
      name: String(name).slice(0, 100),
      email: String(email).slice(0, 120).toLowerCase(),
      subject: String(subject).slice(0, 200),
      message: String(message).slice(0, 2000),
    };

    // 1) Try the dedicated table first
    const { error } = await supabase.from('contact_submissions').insert(clean);

    if (error) {
      // 2) Fall back to the ledger so no message is ever lost
      const stored = await ledgerInsert('CONTACT_MESSAGE', 'CONTACT', {
        ...clean,
        channel: 'contact-form',
        status: 'NEW',
      });
      if (!stored) {
        console.error('Contact submission failed on both table and ledger:', error.message);
        return NextResponse.json({ error: 'Failed to submit contact form' }, { status: 500 });
      }
    }

    return NextResponse.json({ success: true, message: 'Contact form submitted' }, { status: 201 });
  } catch (error) {
    console.error('Error submitting contact form:', error);
    return NextResponse.json({ error: 'Failed to submit contact form' }, { status: 500 });
  }
}
