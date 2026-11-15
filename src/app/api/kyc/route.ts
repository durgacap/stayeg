/**
 * KYC API — /api/kyc
 *
 * The KYC form lives in Supabase: the `users.kyc_doc` TEXT column stores a
 * versioned JSON blob (the project's established KYC storage — this project's
 * Postgres credentials are rotated so no new table can be created).
 *
 * GET  -> current KYC state for the authenticated user (status, masked IDs, timeline)
 * POST -> submit the full KYC form (aadhaar, PAN, personal details, documents)
 * PUT ?action=reset -> reset to NOT_STARTED (allows resubmission)
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { requireSession } from '@/lib/api-auth';
import { getUserVerification } from '@/lib/otp-pool';

// =============================================================
// Types
// =============================================================

export interface KycDocBlob {
  version: number;
  fullName: string;
  dateOfBirth: string | null;
  address: string | null;
  city: string | null;
  occupation: string | null;
  aadhaarNumber: string; // stored masked for safety
  panNumber: string; // stored masked for safety
  documents: {
    aadhaarFront: string | null;
    aadhaarBack: string | null;
    panFront: string | null;
  };
  termsAccepted: boolean;
  status: 'NOT_STARTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
  submittedAt: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  timeline: Array<{ at: string; event: string }>;
}

const DEFAULT_BLOB: KycDocBlob = {
  version: 2,
  fullName: '',
  dateOfBirth: null,
  address: null,
  city: null,
  occupation: null,
  aadhaarNumber: '',
  panNumber: '',
  documents: { aadhaarFront: null, aadhaarBack: null, panFront: null },
  termsAccepted: false,
  status: 'NOT_STARTED',
  submittedAt: null,
  verifiedAt: null,
  rejectionReason: null,
  timeline: [],
};

function parseBlob(raw: string | null | undefined): KycDocBlob {
  if (!raw) return { ...DEFAULT_BLOB };
  try {
    const parsed = JSON.parse(raw);
    // v1 legacy blobs: {aadhaarFront, aadhaarBack, panFront, submittedAt}
    if (parsed && typeof parsed === 'object' && parsed.version !== 2) {
      return {
        ...DEFAULT_BLOB,
        documents: {
          aadhaarFront: parsed.aadhaarFront ?? null,
          aadhaarBack: parsed.aadhaarBack ?? null,
          panFront: parsed.panFront ?? null,
        },
        submittedAt: parsed.submittedAt ?? null,
        status: parsed.submittedAt ? 'PENDING' : 'NOT_STARTED',
      };
    }
    return { ...DEFAULT_BLOB, ...parsed } as KycDocBlob;
  } catch {
    return { ...DEFAULT_BLOB };
  }
}

function maskAadhaar(num: string): string {
  const clean = num.replace(/\D/g, '');
  if (clean.length !== 12) return '';
  return `**** **** ${clean.slice(-4)}`;
}

function maskPAN(num: string): string {
  const clean = num.toUpperCase().trim();
  if (clean.length < 10) return '';
  return `${clean.slice(0, 3)}****${clean.slice(-2)}`;
}

function hasRealDoc(d: string | null | undefined): boolean {
  return !!d && d.startsWith('data:image');
}

// =============================================================
// GET — current KYC state
// =============================================================

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const { data: user, error } = await supabase
      .from('users')
      .select('id, name, phone, kyc_doc, aadhaar_number, pan_number, updated_at')
      .eq('id', authResult.user.id)
      .single();

    if (error || !user) {
      return NextResponse.json({ kycStatus: 'NOT_STARTED', ...DEFAULT_BLOB, hasDocuments: false });
    }

    const blob = parseBlob(user.kyc_doc as string);
    const verification = await getUserVerification(user.id).catch(() => null);

    return NextResponse.json({
      kycStatus: blob.status,
      fullName: blob.fullName || user.name,
      dateOfBirth: blob.dateOfBirth,
      address: blob.address,
      city: blob.city,
      occupation: blob.occupation,
      aadhaarNumber: blob.aadhaarNumber || (user.aadhaar_number ? maskAadhaar(String(user.aadhaar_number)) : null),
      panNumber: blob.panNumber || (user.pan_number ? maskPAN(String(user.pan_number)) : null),
      hasDocuments:
        hasRealDoc(blob.documents.aadhaarFront) ||
        hasRealDoc(blob.documents.aadhaarBack) ||
        hasRealDoc(blob.documents.panFront) ||
        !!user.kyc_doc,
      documents: {
        aadhaarFront: hasRealDoc(blob.documents.aadhaarFront),
        aadhaarBack: hasRealDoc(blob.documents.aadhaarBack),
        panFront: hasRealDoc(blob.documents.panFront),
      },
      submittedAt: blob.submittedAt,
      verifiedAt: blob.verifiedAt,
      rejectionReason: blob.rejectionReason,
      timeline: blob.timeline.slice(-6),
      verification: {
        emailVerified: !!verification?.emailVerifiedAt,
        emailVerifiedAt: verification?.emailVerifiedAt ?? null,
        phoneVerified: !!verification?.phoneVerifiedAt,
        phoneVerifiedAt: verification?.phoneVerifiedAt ?? null,
        phoneOnRecord: verification?.phone ?? user.phone ?? null,
      },
    });
  } catch (error) {
    console.error('KYC GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// =============================================================
// POST — submit the KYC form
// =============================================================

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const {
      fullName,
      dateOfBirth,
      address,
      city,
      occupation,
      aadhaarNumber,
      panNumber,
      documents,
      termsAccepted,
    } = body;

    // ---- Validation ----
    if (!fullName || String(fullName).trim().length < 2) {
      return NextResponse.json({ error: 'Full name (as per Aadhaar) is required' }, { status: 400 });
    }

    const cleanAadhaar = String(aadhaarNumber || '').replace(/\D/g, '');
    if (cleanAadhaar.length !== 12) {
      return NextResponse.json({ error: 'Enter a valid 12-digit Aadhaar number' }, { status: 400 });
    }

    const cleanPAN = String(panNumber || '').toUpperCase().trim();
    if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(cleanPAN)) {
      return NextResponse.json(
        { error: 'Enter a valid PAN (format: ABCDE1234F)' },
        { status: 400 }
      );
    }

    if (!dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateOfBirth))) {
      return NextResponse.json({ error: 'Date of birth is required' }, { status: 400 });
    }

    if (!address || String(address).trim().length < 10) {
      return NextResponse.json({ error: 'Enter your current residential address' }, { status: 400 });
    }

    if (!termsAccepted) {
      return NextResponse.json({ error: 'You must accept the KYC terms to continue' }, { status: 400 });
    }

    // Documents are optional (base64 data URLs) but at least one is required
    const docList: Array<{ type: string; data: string }> = Array.isArray(documents) ? documents : [];
    const aadhaarFront = docList.find((d) => d.type === 'aadhaar-front')?.data || null;
    const aadhaarBack = docList.find((d) => d.type === 'aadhaar-back')?.data || null;
    const panFront = docList.find((d) => d.type === 'pan-front')?.data || null;

    const hasAnyDoc =
      hasRealDoc(aadhaarFront) || hasRealDoc(aadhaarBack) || hasRealDoc(panFront);
    if (!hasAnyDoc) {
      return NextResponse.json(
        { error: 'Upload at least one KYC document (Aadhaar or PAN)' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const blob: KycDocBlob = {
      version: 2,
      fullName: String(fullName).trim(),
      dateOfBirth: String(dateOfBirth),
      address: String(address).trim(),
      city: city ? String(city).trim() : null,
      occupation: occupation ? String(occupation).trim() : null,
      aadhaarNumber: maskAadhaar(cleanAadhaar),
      panNumber: maskPAN(cleanPAN),
      documents: { aadhaarFront, aadhaarBack, panFront },
      termsAccepted: true,
      status: 'PENDING',
      submittedAt: now,
      verifiedAt: null,
      rejectionReason: null,
      timeline: [{ at: now, event: 'KYC submitted — under review' }],
    };

    const { error: updErr } = await supabase
      .from('users')
      .update({
        kyc_doc: JSON.stringify(blob),
        aadhaar_number: cleanAadhaar,
        pan_number: cleanPAN,
        updated_at: now,
      })
      .eq('id', authResult.user.id);

    if (updErr) {
      console.error('KYC update error:', updErr.message);
      return NextResponse.json({ error: 'Failed to submit KYC documents' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: 'KYC submitted successfully. Verification usually completes within 24-48 hours.',
      kycStatus: 'PENDING',
      submittedAt: now,
    });
  } catch (error) {
    console.error('KYC POST error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// =============================================================
// PUT ?action=reset — reset KYC (resubmission)
// =============================================================

export async function PUT(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const action = new URL(request.url).searchParams.get('action');
    if (action !== 'reset') {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    const now = new Date().toISOString();
    const { data: user } = await supabase
      .from('users')
      .select('kyc_doc')
      .eq('id', authResult.user.id)
      .single();

    const blob = parseBlob((user?.kyc_doc as string) || null);
    const resetBlob: KycDocBlob = {
      ...blob,
      status: 'NOT_STARTED',
      rejectionReason: null,
      timeline: [...blob.timeline, { at: now, event: 'KYC reset — resubmission allowed' }].slice(-10),
    };

    const { error } = await supabase
      .from('users')
      .update({ kyc_doc: JSON.stringify(resetBlob), updated_at: now })
      .eq('id', authResult.user.id);

    if (error) {
      return NextResponse.json({ error: 'Failed to reset KYC' }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: 'KYC reset. You can now resubmit.', kycStatus: 'NOT_STARTED' });
  } catch (error) {
    console.error('KYC PUT error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
