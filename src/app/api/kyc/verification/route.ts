/**
 * GET  /api/kyc/verification  — my KYC record (or admin review queue)
 * POST /api/kyc/verification  — submit / update my KYC (upsert on user_id)
 *
 * Backed by the structured `user_kyc_verifications` table (one row per user):
 *   kyc_status: NOT_STARTED → PENDING → VERIFIED | REJECTED
 *
 * Documents: photo references are Storage URIs (front/back/selfie). ID numbers
 * are stored here for verification workflows — the API always returns them
 * masked to the user.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSecret, requireSession } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';

const ALLOWED_DOC_TYPES = ['Aadhaar Card', 'PAN Card', 'Passport', 'Driving License', 'Voter ID'];
const ALLOWED_STATUSES = ['NOT_STARTED', 'PENDING', 'VERIFIED', 'REJECTED'];

function maskIdNumber(value?: string | null): string | null {
  if (!value) return null;
  const v = String(value).replace(/\s/g, '');
  if (v.length <= 4) return `****${v.slice(-2)}`;
  return `${v.slice(0, 2)}${'*'.repeat(Math.max(2, v.length - 4))}${v.slice(-2)}`;
}

export async function GET(request: NextRequest) {
  const adminError = await requireAdminSecret(request);
  if (adminError) {
    const auth = await requireSession(request);
    if ('error' in auth && auth.error) return auth.error;
    const user = (auth as { user: { id: string } }).user;
    if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { data, error } = await supabase
      .from('user_kyc_verifications')
      .select('*')
      .eq('user_id', user.id)
      .limit(1);
    if (error) return NextResponse.json({ error: 'Failed to load KYC' }, { status: 500 });
    const row = data?.[0];
    return NextResponse.json({
      kyc: row
        ? { ...row, id_number: maskIdNumber(row.id_number), pan_number: maskIdNumber(row.pan_number) }
        : null,
    });
  }

  // Admin queue
  try {
    const sp = new URL(request.url).searchParams;
    const status = (sp.get('status') || '').trim();
    let query = supabase
      .from('user_kyc_verifications')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(200);
    if (status && ALLOWED_STATUSES.includes(status)) query = query.eq('kyc_status', status);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return NextResponse.json({ kycs: (data || []).map((r: Record<string, unknown>) => ({
      ...r,
      id_number: maskIdNumber(r.id_number as string),
      pan_number: maskIdNumber(r.pan_number as string),
    })) });
  } catch (error) {
    console.error('GET /api/kyc/verification admin error:', error);
    return NextResponse.json({ error: 'Failed to load KYC queue' }, { status: 500 });
  }
}

interface KycBody {
  fullName?: string;
  email?: string;
  phone?: string;
  currentArea?: string;
  occupation?: string;
  organizationName?: string;
  documentType?: string;
  idNumber?: string;
  panNumber?: string;
  guardianName?: string;
  permanentAddress?: string;
  frontPhotoUri?: string;
  backPhotoUri?: string;
  selfiePhotoUri?: string;
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth && auth.error) return auth.error;
  const user = (auth as { user: { id: string; email: string; phone?: string; name?: string } }).user;
  if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = (await request.json()) as KycBody;
    const fullName = (body.fullName || user.name || '').trim().slice(0, 120);
    if (!fullName || fullName.length < 3) {
      return NextResponse.json({ error: 'Full name is required' }, { status: 400 });
    }
    const documentType = ALLOWED_DOC_TYPES.includes(body.documentType || '')
      ? body.documentType!
      : 'Aadhaar Card';
    const idNumber = (body.idNumber || '').trim().slice(0, 30);
    if (!idNumber) {
      return NextResponse.json({ error: 'ID number is required' }, { status: 400 });
    }

    const row = {
      user_id: user.id,
      full_name: fullName,
      email: (body.email || user.email || '').trim().slice(0, 120) || null,
      phone: (body.phone || user.phone || '').trim().slice(0, 20) || null,
      current_area: (body.currentArea || '').trim().slice(0, 80) || null,
      occupation: (body.occupation || '').trim().slice(0, 80) || null,
      organization_name: (body.organizationName || '').trim().slice(0, 120) || null,
      kyc_status: 'PENDING',
      document_type: documentType,
      id_number: idNumber,
      pan_number: (body.panNumber || '').trim().slice(0, 30) || null,
      guardian_name: (body.guardianName || '').trim().slice(0, 120) || null,
      permanent_address: (body.permanentAddress || '').trim().slice(0, 300) || null,
      front_photo_uri: (body.frontPhotoUri || '').trim().slice(0, 300) || null,
      back_photo_uri: (body.backPhotoUri || '').trim().slice(0, 300) || null,
      selfie_photo_uri: (body.selfiePhotoUri || '').trim().slice(0, 300) || null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('user_kyc_verifications')
      .upsert(row, { onConflict: 'user_id' })
      .select('*')
      .single();
    if (error) throw new Error(error.message);

    // Keep the legacy users.kyc_status column in sync (admin queue reads it)
    await supabase.from('users').update({ kyc_status: 'PENDING' }).eq('id', user.id);

    return NextResponse.json({
      ok: true,
      kyc: { ...data, id_number: maskIdNumber(data.id_number), pan_number: maskIdNumber(data.pan_number) },
      message: 'KYC submitted. Verification usually completes within 24 hours.',
    });
  } catch (error) {
    console.error('POST /api/kyc/verification error:', error);
    return NextResponse.json({ error: 'Failed to submit KYC' }, { status: 500 });
  }
}
