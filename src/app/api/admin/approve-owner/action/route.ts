import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  const authResult = await requireSessionWithRole(request, ['ADMIN']);
  if ('error' in authResult) return authResult.error;

  try {
    const { ownerId, action, reason } = await request.json();

    if (!ownerId || !['approve', 'reject'].includes(action)) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    const updateData: Record<string, unknown> = {
      is_approved: action === 'approve',
      is_verified: action === 'approve',
      updated_at: new Date().toISOString(),
    };

    if (action === 'reject' && reason) {
      updateData.rejection_reason = reason;
    }

    const { data, error } = await supabase
      .from('users')
      .update(updateData)
      .eq('id', ownerId)
      .select()
      .single();

    if (error) {
      console.error('Error updating owner:', error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, user: data });
  } catch (error) {
    console.error('POST /api/admin/approve-owner/action error:', error);
    return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
  }
}
