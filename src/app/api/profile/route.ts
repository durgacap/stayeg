/**
 * PUT /api/profile
 * 
 * Update the authenticated user's profile information.
 */

import { supabaseAdmin, supabase } from '@/lib/supabase';

// Use admin client to bypass RLS
const db = supabaseAdmin || supabase;
import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';

export async function PUT(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { name, phone, gender, age, occupation, city, bio, avatar, aadhaarNumber, panNumber, kycDoc } = body;

    const updateData: Record<string, unknown> = {};
    if (name !== undefined) updateData.name = name;
    if (phone !== undefined) updateData.phone = phone;
    if (gender !== undefined) updateData.gender = gender;
    if (age !== undefined) updateData.age = age;
    if (occupation !== undefined) updateData.occupation = occupation;
    if (city !== undefined) updateData.city = city;
    if (bio !== undefined) updateData.bio = bio;
    if (avatar !== undefined) updateData.avatar = avatar;
    if (aadhaarNumber !== undefined) updateData.aadhaar_number = aadhaarNumber;
    if (panNumber !== undefined) updateData.pan_number = panNumber;
    if (kycDoc !== undefined) updateData.kyc_doc = kycDoc;

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    const { data: user, error } = await db
      .from('users')
      .update(updateData)
      .eq('id', authResult.user.id)
      .select('id, name, email, phone, role, avatar, gender, age, occupation, city, bio, aadhaar_number, pan_number, kyc_doc, is_verified, is_approved')
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, user });
  } catch (error) {
    console.error('PUT /api/profile error:', error);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}
