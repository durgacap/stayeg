import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { requireSession } from '@/lib/api-auth';

// GET /api/kyc — get user's KYC status
export async function GET(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    // Try selecting with new KYC fields first, fall back to basic fields
    const { data: user, error } = await supabase
      .from('users')
      .select('id, kyc_status, aadhaar_number, pan_number, kyc_doc, kyc_submitted_at, kyc_verified_at, kyc_rejection_reason, updated_at')
      .eq('id', authResult.user.id)
      .single();

    if (error || !user) {
      // If column doesn't exist, return default NOT_STARTED status
      return NextResponse.json({
        kycStatus: 'NOT_STARTED',
        aadhaarNumber: null,
        panNumber: null,
        hasDocuments: false,
      });
    }

    const u = user as Record<string, unknown>;
    return NextResponse.json({
      kycStatus: u.kyc_status || 'NOT_STARTED',
      aadhaarNumber: u.aadhaar_number ? maskAadhaar(String(u.aadhaar_number)) : null,
      panNumber: u.pan_number ? maskPAN(String(u.pan_number)) : null,
      hasDocuments: !!u.kyc_doc,
      submittedAt: u.kyc_submitted_at || null,
      verifiedAt: u.kyc_verified_at || null,
      rejectionReason: u.kyc_rejection_reason || null,
    });
  } catch (error) {
    console.error('KYC GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/kyc — submit KYC documents
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { aadhaarNumber, panNumber, documents } = body;

    // Validate inputs
    if (!aadhaarNumber || aadhaarNumber.replace(/\D/g, '').length < 12) {
      return NextResponse.json({ error: 'Valid 12-digit Aadhaar number is required' }, { status: 400 });
    }

    if (!panNumber || panNumber.length < 10) {
      return NextResponse.json({ error: 'Valid 10-character PAN number is required' }, { status: 400 });
    }

    if (!documents || !Array.isArray(documents) || documents.length === 0) {
      return NextResponse.json({ error: 'At least one document is required' }, { status: 400 });
    }

    // Store documents as JSON (base64 strings)
    const kycDoc = JSON.stringify({
      aadhaarFront: documents.find((d: { type: string }) => d.type === 'aadhaar-front')?.data || null,
      aadhaarBack: documents.find((d: { type: string }) => d.type === 'aadhaar-back')?.data || null,
      panFront: documents.find((d: { type: string }) => d.type === 'pan-front')?.data || null,
      submittedAt: new Date().toISOString(),
    });

    const cleanAadhaar = aadhaarNumber.replace(/\D/g, '');
    const cleanPAN = panNumber.toUpperCase().trim();

    // Update user record — try with all KYC fields, fall back to basic
    let updateFields: Record<string, unknown> = {
      kyc_doc: kycDoc,
      aadhaar_number: cleanAadhaar,
      pan_number: cleanPAN,
      kyc_status: 'PENDING',
      updated_at: new Date().toISOString(),
    };
    // Try to set KYC-specific fields (may not exist yet)
    const { error } = await supabase
      .from('users')
      .update(updateFields)
      .eq('id', authResult.user.id);

    if (error) {
      // Column might not exist — try minimal update
      const { error: err2 } = await supabase
        .from('users')
      .update({ kyc_doc: kycDoc, updated_at: new Date().toISOString() })
        .eq('id', authResult.user.id);
      if (err2) {
        console.error('KYC update error:', err2);
        return NextResponse.json({ error: 'Failed to submit KYC documents' }, { status: 500 });
      }
    }

    return NextResponse.json({
      success: true,
      message: 'KYC documents submitted for verification. You will be notified within 24-48 hours.',
      kycStatus: 'PENDING',
    });
  } catch (error) {
    console.error('KYC POST error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/kyc?action=resubmit — resubmit KYC after rejection
export async function PUT(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action');

    if (action === 'reset') {
      // Reset KYC status to allow resubmission
      const { error } = await supabase
        .from('users')
        .update({
          kyc_status: 'NOT_STARTED',
          kyc_rejection_reason: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', authResult.user.id);

      if (error) {
        console.error('KYC reset error:', error);
        return NextResponse.json({ error: 'Failed to reset KYC' }, { status: 500 });
      }

      return NextResponse.json({ success: true, message: 'KYC reset. You can now resubmit documents.', kycStatus: 'NOT_STARTED' });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    console.error('KYC PUT error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

function maskAadhaar(num: string): string {
  const clean = num.replace(/\D/g, '');
  if (clean.length !== 12) return '****';
  return `**** **** ${clean.slice(8)}`;
}

function maskPAN(num: string): string {
  if (num.length < 10) return '*****';
  return `${num.slice(0, 5)}****${num.slice(9)}`;
}
