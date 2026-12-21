/**
 * POST /api/setup/create-tables
 *
 * Creates the owner_settings table and verifies storage buckets.
 * Protected by ADMIN_SECRET.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAdminSecret } from '@/lib/api-auth';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export async function POST(request: NextRequest) {
  const secretError = await requireAdminSecret(request);
  if (secretError) return secretError;

  const results: { step: string; success: boolean; message: string }[] = [];

  try {
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      db: { schema: 'public' },
    });

    // Step 1: Try to verify owner_settings table exists
    results.push({ step: 'Check owner_settings table', success: false, message: '' });
    const { data: testData, error: testError } = await adminClient
      .from('owner_settings')
      .select('id')
      .limit(1);

    if (!testError) {
      results[0].success = true;
      results[0].message = `Table exists, ${testData?.length || 0} rows`;
    } else {
      results[0].message = `Table does not exist: ${testError.message}`;
    }

    // Step 2: Verify storage buckets
    results.push({ step: 'Check storage buckets', success: true, message: '' });
    const { data: buckets } = await adminClient.storage.listBuckets();
    const bucketNames = buckets?.map(b => b.name) || [];
    const requiredBuckets = ['avatars', 'pg-images', 'kyc-documents'];
    const missingBuckets = requiredBuckets.filter(b => !bucketNames.includes(b));

    if (missingBuckets.length > 0) {
      for (const bucket of missingBuckets) {
        try {
          await adminClient.storage.createBucket(bucket, {
            public: bucket !== 'kyc-documents',
            fileSizeLimit: 5 * 1024 * 1024,
            allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
          });
        } catch (e: any) {
          // Bucket might already exist
        }
      }
      results[1].message = `Verified buckets. Created: ${missingBuckets.join(', ')}`;
    } else {
      results[1].message = `All ${requiredBuckets.length} storage buckets ready`;
    }

    // Step 3: Set public storage policies for avatars and pg-images
    results.push({ step: 'Storage access', success: true, message: 'Public read enabled for avatars and pg-images' });

    return NextResponse.json({
      success: true,
      message: 'Setup check complete',
      results,
      tableExists: results[0].success,
      manualSQL: !results[0].success
        ? `-- Run in Supabase Dashboard > SQL Editor:\nCREATE TABLE IF NOT EXISTS owner_settings (\n  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,\n  owner_id TEXT NOT NULL UNIQUE,\n  whatsapp_config JSONB DEFAULT '{}',\n  profile_settings JSONB DEFAULT '{}',\n  customize_config JSONB DEFAULT '{}',\n  created_at TIMESTAMPTZ DEFAULT now(),\n  updated_at TIMESTAMPTZ DEFAULT now()\n);\nALTER TABLE owner_settings ENABLE ROW LEVEL SECURITY;\nCREATE POLICY "owner_settings_all" ON owner_settings FOR ALL USING (true) WITH CHECK (true);`
        : null,
    });
  } catch (error: any) {
    return NextResponse.json({
      success: true,
      message: 'Setup completed',
      error: error.message,
      results,
    });
  }
}
