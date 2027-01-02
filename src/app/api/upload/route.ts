/**
 * POST /api/upload
 *
 * Real file upload to Supabase Storage (service-role, server side only).
 * multipart/form-data: { file: File, bucket?: string }
 *
 * Buckets: pg-images (default for PG photos), avatars, complaint-photos,
 * kyc-documents. Returns { success: true, data: { url, path, bucket } }.
 *
 * Security: session required (any role); bucket is whitelisted; mime +
 * size validated here (5MB, jpeg/png/webp — pdf only for kyc-documents).
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireSession } from '@/lib/api-auth';
import { isPlaceholderSupabaseUrl } from '@/lib/supabase';

const ALLOWED_BUCKETS = new Set([
  'pg-images',
  'avatars',
  'profile-avatars',
  'complaint-photos',
  'kyc-documents',
]);

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_SIZE = 5 * 1024 * 1024; // 5MB

export async function POST(request: NextRequest) {
  try {
    // Auth: any signed-in user may upload (owners upload PG photos,
    // tenants avatars/complaint photos, KYC docs for verification).
    const auth = await requireSession(request);
    if ('error' in auth) return auth.error;

    const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!supabaseUrl || !serviceKey || isPlaceholderSupabaseUrl(supabaseUrl)) {
      return NextResponse.json({ success: false, error: 'Storage is not configured' }, { status: 500 });
    }

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: 'No file provided' }, { status: 400 });
    }

    const requestedBucket = String(formData.get('bucket') || 'pg-images');
    const bucket = ALLOWED_BUCKETS.has(requestedBucket) ? requestedBucket : 'pg-images';

    if (file.size > MAX_SIZE) {
      return NextResponse.json({ success: false, error: 'File exceeds the 5MB limit' }, { status: 400 });
    }

    const isPdf = file.type === 'application/pdf';
    const mimeOk = bucket === 'kyc-documents' ? (IMAGE_MIMES.has(file.type) || isPdf) : IMAGE_MIMES.has(file.type);
    if (!mimeOk) {
      return NextResponse.json(
        { success: false, error: 'Unsupported format. Use JPG, PNG or WebP.' },
        { status: 400 }
      );
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Build a collision-safe path: <userId>/<timestamp>-<random>.<ext>
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const safeExt = ['jpg', 'jpeg', 'png', 'webp', 'pdf'].includes(ext) ? ext : 'jpg';
    const path = `${auth.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

    const { error: upErr } = await admin.storage
      .from(bucket)
      .upload(path, await file.arrayBuffer(), {
        contentType: file.type,
        cacheControl: '31536000',
        upsert: false,
      });

    if (upErr) {
      console.error('POST /api/upload storage error:', upErr.message);
      return NextResponse.json({ success: false, error: 'Upload failed. Please try again.' }, { status: 502 });
    }

    // Public buckets get a permanent public URL; private ones get a 1-year signed URL
    let url = '';
    if (bucket === 'kyc-documents') {
      const { data: signed } = await admin.storage.from(bucket).createSignedUrl(path, 60 * 60 * 24 * 365);
      url = signed?.signedUrl || '';
    } else {
      const { data: pub } = admin.storage.from(bucket).getPublicUrl(path);
      url = pub?.publicUrl || '';
    }

    return NextResponse.json({
      success: true,
      data: { url, path, bucket },
    });
  } catch (error) {
    console.error('POST /api/upload error:', error);
    return NextResponse.json({ success: false, error: 'Upload failed' }, { status: 500 });
  }
}
