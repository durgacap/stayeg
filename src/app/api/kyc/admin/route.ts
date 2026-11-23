/**
 * KYC ADMIN API — Adjudication of submitted KYC documents.
 *
 * Completes the KYC lifecycle: users submit documents via POST /api/kyc
 * (status → PENDING); an admin reviews them here:
 *
 *  GET  /api/kyc/admin            → list users with KYC submissions (PENDING first)
 *  PUT  /api/kyc/admin            → { userId, action: 'verify' | 'reject', reason? }
 *      verify  → kyc_doc.status = VERIFIED (+ verifiedAt, timeline), notify user
 *      reject  → kyc_doc.status = REJECTED (+ rejectionReason, timeline), notify user
 *
 * Auth: x-admin-secret header (fail-closed via requireAdminSecret).
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { requireAdminSecret } from '@/lib/api-auth';
import { notifyUser } from '@/lib/user-notifications';

type KycBlob = {
  version?: number;
  fullName?: string;
  dateOfBirth?: string | null;
  address?: string | null;
  city?: string | null;
  occupation?: string | null;
  aadhaarNumber?: string;
  panNumber?: string;
  documents?: { aadhaarFront?: string | null; aadhaarBack?: string | null; panFront?: string | null };
  termsAccepted?: boolean;
  status: 'NOT_STARTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
  submittedAt?: string | null;
  verifiedAt?: string | null;
  rejectionReason?: string | null;
  timeline?: Array<{ at: string; event: string }>;
};

function parseBlob(raw: string | null | undefined): KycBlob | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as KycBlob;
  } catch {
    return null;
  }
}

function maskId(value?: string | null): string {
  if (!value) return '';
  const clean = String(value).replace(/\s+/g, '');
  if (clean.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(clean.length - 4, 4))}${clean.slice(-4)}`;
}

// GET — list KYC submissions (PENDING first, then most recently updated)
export async function GET(request: NextRequest) {
  try {
    const authError = requireAdminSecret(request);
    if (authError) return authError;

    const { data: users, error } = await supabase
      .from('users')
      .select('id, name, email, phone, role, kyc_doc, updated_at')
      .not('kyc_doc', 'is', null)
      .order('updated_at', { ascending: false })
      .limit(200);

    if (error) {
      console.error('GET /api/kyc/admin query error:', error.message);
      return NextResponse.json({ error: 'Failed to fetch KYC submissions' }, { status: 500 });
    }

    const submissions = (users || [])
      .map((u: Record<string, unknown>) => {
        const blob = parseBlob(u.kyc_doc as string);
        if (!blob || blob.status === 'NOT_STARTED') return null;
        return {
          userId: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          role: u.role,
          kycStatus: blob.status,
          fullName: blob.fullName || '',
          dateOfBirth: blob.dateOfBirth || null,
          city: blob.city || null,
          occupation: blob.occupation || null,
          aadhaarMasked: maskId(blob.aadhaarNumber),
          panMasked: maskId(blob.panNumber),
          documentsProvided: {
            aadhaarFront: !!blob.documents?.aadhaarFront,
            aadhaarBack: !!blob.documents?.aadhaarBack,
            panFront: !!blob.documents?.panFront,
          },
          termsAccepted: !!blob.termsAccepted,
          submittedAt: blob.submittedAt || null,
          verifiedAt: blob.verifiedAt || null,
          rejectionReason: blob.rejectionReason || null,
          updatedAt: u.updated_at,
        };
      })
      .filter(Boolean)
      .sort((a: { kycStatus: string; submittedAt: string | null }, b: { kycStatus: string; submittedAt: string | null }) => {
        const rank = (s: string) => (s === 'PENDING' ? 0 : s === 'REJECTED' ? 1 : 2);
        if (rank(a.kycStatus) !== rank(b.kycStatus)) return rank(a.kycStatus) - rank(b.kycStatus);
        return (b.submittedAt || '').localeCompare(a.submittedAt || '');
      });

    const pending = submissions.filter((s: { kycStatus: string }) => s.kycStatus === 'PENDING').length;

    return NextResponse.json({ success: true, pending, total: submissions.length, submissions });
  } catch (error) {
    console.error('GET /api/kyc/admin error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT — verify or reject a KYC submission
export async function PUT(request: NextRequest) {
  try {
    const authError = requireAdminSecret(request);
    if (authError) return authError;

    const body = await request.json().catch(() => ({}));
    const { userId, action, reason } = body as { userId?: string; action?: string; reason?: string };

    if (!userId || !['verify', 'reject'].includes(String(action))) {
      return NextResponse.json(
        { error: 'userId and action (verify | reject) are required' },
        { status: 400 }
      );
    }
    if (action === 'reject' && (!reason || !String(reason).trim())) {
      return NextResponse.json({ error: 'A rejection reason is required' }, { status: 400 });
    }

    const { data: user, error: fetchError } = await supabase
      .from('users')
      .select('id, name, kyc_doc')
      .eq('id', userId)
      .single();

    if (fetchError || !user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const blob = parseBlob(user.kyc_doc as string);
    if (!blob || blob.status !== 'PENDING') {
      return NextResponse.json(
        { error: `KYC is not pending for this user (current status: ${blob?.status || 'NOT_STARTED'})` },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const isVerify = action === 'verify';

    const updated: KycBlob = {
      ...blob,
      status: isVerify ? 'VERIFIED' : 'REJECTED',
      verifiedAt: isVerify ? now : null,
      rejectionReason: isVerify ? null : String(reason).trim(),
      timeline: [
        ...(blob.timeline || []),
        { at: now, event: isVerify ? 'KYC_VERIFIED' : `KYC_REJECTED: ${String(reason).trim()}` },
      ],
    };

    const { error: updateError } = await supabase
      .from('users')
      .update({ kyc_doc: JSON.stringify(updated) })
      .eq('id', userId);

    if (updateError) {
      console.error('PUT /api/kyc/admin update error:', updateError.message);
      return NextResponse.json({ error: 'Failed to update KYC status' }, { status: 500 });
    }

    await notifyUser(
      userId,
      isVerify ? 'KYC Verified' : 'KYC Needs Attention',
      isVerify
        ? 'Your KYC documents have been verified. You now have full access to all StayEg features.'
        : `Your KYC submission was not approved: ${String(reason).trim()}. Please resubmit with corrected details.`,
      isVerify ? 'SUCCESS' : 'WARNING',
      { kycStatus: isVerify ? 'VERIFIED' : 'REJECTED' }
    ).catch(() => null);

    return NextResponse.json({
      success: true,
      userId,
      kycStatus: updated.status,
      verifiedAt: updated.verifiedAt,
      rejectionReason: updated.rejectionReason,
    });
  } catch (error) {
    console.error('PUT /api/kyc/admin error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
