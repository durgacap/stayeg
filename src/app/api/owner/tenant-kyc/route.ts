/**
 * GET /api/owner/tenant-kyc?userId=... — owner view of a tenant's KYC status.
 * Combines `users` (kyc_status, aadhaar_number, pan_number) with the
 * structured `user_kyc_verifications` row. ID numbers are masked — owners see
 * completion state + masked ids, never full documents.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';

function maskId(value?: string | null): string | null {
  if (!value) return null;
  const v = String(value).replace(/\s/g, '');
  if (v.length <= 4) return `****${v.slice(-2)}`;
  return `${v.slice(0, 2)}${'*'.repeat(Math.max(2, v.length - 4))}${v.slice(-2)}`;
}

export async function GET(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const userId = new URL(request.url).searchParams.get('userId');
  if (!userId) return NextResponse.json({ error: 'userId is required' }, { status: 400 });

  const { data: user } = await supabase
    .from('users')
    .select('id, name, email, phone, gender, kyc_status, aadhaar_number, pan_number, created_at')
    .eq('id', userId)
    .single();

  if (!user) return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });

  const { data: kycRow } = await supabase
    .from('user_kyc_verifications')
    .select('full_name, kyc_status, document_type, id_number, pan_number, occupation, current_area, permanent_address, guardian_name, front_photo_uri, back_photo_uri, selfie_photo_uri, updated_at')
    .eq('user_id', userId)
    .limit(1)
    .single();

  const structured = (kycRow as Record<string, unknown> | null) || null;

  // Effective KYC state
  const status =
    (structured?.kyc_status as string) ||
    (user as { kyc_status?: string }).kyc_status ||
    ((user as { aadhaar_number?: string }).aadhaar_number ? 'PENDING' : 'NOT_STARTED');

  const docs = {
    aadhaarFront: Boolean(structured?.front_photo_uri) || Boolean((user as { aadhaar_number?: string }).aadhaar_number),
    aadhaarBack: Boolean(structured?.back_photo_uri),
    selfie: Boolean(structured?.selfie_photo_uri),
  };

  return NextResponse.json({
    kyc: {
      userId,
      name: (user as { name?: string }).name,
      email: (user as { email?: string }).email,
      phone: (user as { phone?: string }).phone,
      gender: (user as { gender?: string }).gender,
      status,
      idNumberMasked: maskId(structured?.id_number || (user as { aadhaar_number?: string }).aadhaar_number),
      panMasked: maskId(structured?.pan_number || (user as { pan_number?: string }).pan_number),
      documentType: structured?.document_type || null,
      occupation: structured?.occupation || (user as { occupation?: string }).occupation || null,
      currentArea: structured?.current_area || null,
      permanentAddress: structured?.permanent_address || null,
      guardianName: structured?.guardian_name || null,
      documents: docs,
      updatedAt: structured?.updated_at || null,
    },
  });
}
