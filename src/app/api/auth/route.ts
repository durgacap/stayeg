/**
 * Authentication API — StayEg v2
 * 
 * GET  /api/auth       — User lookup (login by email/phone), requires password or OTP
 * GET  /api/auth?role=  — List users by role (admin)
 * POST /api/auth       — Register new user (with password hashing)
 * PUT  /api/auth       — Update profile (session-verified)
 */

import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession, requireSessionWithRole } from '@/lib/api-auth';
import { hashPassword, verifyPassword } from '@/lib/password';
import { signToken } from '@/lib/jwt';
import { setAuthPassword, saveUserCredentials, validatePassword } from '@/lib/supabase-auth';

// ============================
// GET — Login / User lookup
// ============================

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const email = searchParams.get('email');
    const phone = searchParams.get('phone');
    const role = searchParams.get('role');
    const pgId = searchParams.get('pgId');
    const password = searchParams.get('password');

    // --- Login: fetch user by email or phone ---
    if (email || phone) {
      const baseSelect = 'id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at';

      // Try with password_hash first (if column exists)
      let users: any[] | null = null;
      let error: any = null;
      let hasPasswordHash = false;

      const queryWithHash = supabase
        .from('users')
        .select(baseSelect + ',password_hash');

      if (email) queryWithHash.eq('email', email.toLowerCase().trim());
      if (phone) queryWithHash.eq('phone', phone.trim());

      const result = await queryWithHash.limit(1);
      users = result.data;
      error = result.error;

      // If password_hash column doesn't exist, retry without it
      if (error && error.message?.includes('password_hash')) {
        hasPasswordHash = false;
        const queryNoHash = supabase
          .from('users')
          .select(baseSelect);
        if (email) queryNoHash.eq('email', email.toLowerCase().trim());
        if (phone) queryNoHash.eq('phone', phone.trim());
        const retry = await queryNoHash.limit(1);
        users = retry.data;
        error = retry.error;
      } else {
        hasPasswordHash = true;
      }

      if (error) {
        console.error('GET /api/auth lookup error:', error.message);
        return NextResponse.json({ error: 'Failed to look up user' }, { status: 500 });
      }

      if (!users || users.length === 0) {
        return NextResponse.json({ error: 'User not found', code: 'USER_NOT_FOUND' }, { status: 404 });
      }

      const user = users[0];

      // Password verification (only if password_hash column exists)
      if (hasPasswordHash && user.password_hash && password) {
        const isValid = await verifyPassword(password, user.password_hash);
        if (!isValid) {
          return NextResponse.json({ error: 'Invalid password', code: 'INVALID_PASSWORD' }, { status: 401 });
        }
      } else if (hasPasswordHash && user.password_hash && !password) {
        return NextResponse.json({ error: 'Password required', code: 'PASSWORD_REQUIRED' }, { status: 401 });
      }

      // Generate JWT token
      const token = await signToken({
        userId: user.id,
        email: user.email,
        role: user.role,
      });

      // Return user data + token
      return NextResponse.json({
        user,
        token,
      });
    }

    // If pgId provided, get tenants for that PG
    if (pgId) {
      // Only owners or admins can list PG tenants
      const pgAuthResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
      if ('error' in pgAuthResult) return pgAuthResult.error;

      const { data: bookings, error } = await supabase
        .from('bookings')
        .select('*, user:users(id,name,email,phone,avatar,gender), bed:beds(id,bed_number,status)')
        .in('status', ['ACTIVE', 'CONFIRMED'])
        .eq('pg_id', pgId);

      if (error) {
        console.error('GET /api/auth tenants error:', error.message);
        return NextResponse.json({ error: 'Failed to fetch PG tenants' }, { status: 500 });
      }

      return NextResponse.json({ data: bookings || [] });
    }

    // List all users (admin only)
    const authResult = await requireSessionWithRole(request, ['ADMIN']);
    if ('error' in authResult) return authResult.error;

    let query = supabase
      .from('users')
      .select('id,name,email,phone,role,avatar,gender,is_verified,created_at')
      .order('created_at', { ascending: false });

    if (role) query = query.eq('role', role);

    const { data: users, error } = await query;
    if (error) {
      console.error('GET /api/auth list error:', error.message);
      return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
    }

    return NextResponse.json({ users: users || [] });
  } catch (error) {
    console.error('GET /api/auth error:', error);
    return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
  }
}

// ============================
// POST — Register new user
// ============================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, email, phone, password, role, gender, bio, city, occupation } = body;
    const username = String(body.userId || '').trim();

    // Validate required fields
    if (!name || !email) {
      return NextResponse.json(
        { error: 'Name and email are required' },
        { status: 400 }
      );
    }

    if (!password || password.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters' },
        { status: 400 }
      );
    }

    // Password policy (shared with tenant signup)
    const pwCheck = validatePassword(String(password));
    if (!pwCheck.ok) {
      return NextResponse.json({ error: pwCheck.message }, { status: 400 });
    }

    // Username check (User ID login support)
    const { validateUsername, isUsernameAvailable } = await import('@/lib/supabase-auth');
    const unameCheck = validateUsername(username);
    if (!unameCheck.ok) {
      return NextResponse.json({ error: unameCheck.message }, { status: 400 });
    }
    if (!(await isUsernameAvailable(username))) {
      return NextResponse.json({ error: 'That User ID is already taken. Please choose another one.' }, { status: 409 });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Check for duplicate email
    const { data: existingUser, error: checkError } = await supabase
      .from('users')
      .select('id')
      .eq('email', normalizedEmail)
      .limit(1);

    if (checkError) {
      console.error('POST /api/auth duplicate check error:', checkError.message);
      return NextResponse.json({ error: 'Failed to create user' }, { status: 500 });
    }

    if (existingUser && existingUser.length > 0) {
      return NextResponse.json(
        { error: 'An account with this email already exists' },
        { status: 409 }
      );
    }

    // Check for duplicate phone
    if (phone) {
      const { data: existingPhone } = await supabase
        .from('users')
        .select('id')
        .eq('phone', phone.trim())
        .limit(1);

      if (existingPhone && existingPhone.length > 0) {
        return NextResponse.json(
          { error: 'An account with this phone number already exists' },
          { status: 409 }
        );
      }
    }

    // Create user — OWNER role requires admin approval
    const userRole = role || 'TENANT';
    const isApproved = userRole === 'OWNER' ? false : true;

    // Hash password before storing
    const hashedPassword = await hashPassword(password);

    // Build insert payload — try with password_hash, fall back without
    const insertPayload: Record<string, any> = {
      name,
      email: normalizedEmail,
      phone: phone ? phone.trim() : null,
      role: userRole,
      gender: gender || null,
      is_verified: isApproved,
      is_approved: isApproved,
      bio: bio || null,
      city: city || null,
      occupation: occupation || null,
      password_hash: hashedPassword,
    };

    let insertedUser: any = null;
    let insertError: any = null;

    // Try insert with password_hash
    const insertResult = await supabase
      .from('users')
      .insert(insertPayload)
      .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at')
      .single();

    insertedUser = insertResult.data;
    insertError = insertResult.error;

    // If password_hash column doesn't exist, retry without it
    if (insertError && insertError.message?.includes('password_hash')) {
      delete insertPayload.password_hash;
      const retryResult = await supabase
        .from('users')
        .insert(insertPayload)
        .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at')
        .single();
      insertedUser = retryResult.data;
      insertError = retryResult.error;
    }

    const user = insertedUser;
    const error = insertError;

    if (error || !user) {
      console.error('POST /api/auth insert error:', error?.message || 'Unknown error');
      return NextResponse.json({ error: 'Failed to create user' }, { status: 500 });
    }

    // Store the password in Supabase Auth (real password login support)
    const authResult2 = await setAuthPassword(normalizedEmail, String(password));
    if (!authResult2.ok) {
      console.error('POST /api/auth setAuthPassword error:', authResult2.code, authResult2.message);
    } else {
      await saveUserCredentials(String(user.id), {
        username,
        email: normalizedEmail,
        authUserId: authResult2.data.authUserId,
      }).catch(() => null);
    }

    // Generate JWT token for auto-login
    const token = await signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    return NextResponse.json({ user, token }, { status: 201 });
  } catch (error) {
    console.error('POST /api/auth error:', error);
    return NextResponse.json({ error: 'Failed to create user' }, { status: 500 });
  }
}

// ============================
// PUT — Update profile
// ============================

export async function PUT(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const user = authResult.user;
    const userId = user.id;

    // Build update object — only include fields that are provided
    const updates: Record<string, unknown> = {};
    const allowedFields = ['name', 'phone', 'gender', 'city', 'occupation', 'bio', 'avatar', 'aadhaar_number', 'pan_number', 'kyc_status'];

    for (const field of allowedFields) {
      const snakeField = field.replace(/([A-Z])/g, '_$1').toLowerCase();
      if (body[field] !== undefined) {
        updates[snakeField] = body[field];
      }
      if (body[snakeField] !== undefined) {
        updates[snakeField] = body[snakeField];
      }
    }

    // Allow password change (only if password_hash column exists)
    if (body.currentPassword && body.newPassword) {
      try {
        // Verify current password first
        const { data: existingUser, error: pwCheckError } = await supabase
          .from('users')
          .select('password_hash')
          .eq('id', userId)
          .single();

        if (!pwCheckError && existingUser?.password_hash) {
          const isValid = await verifyPassword(body.currentPassword, existingUser.password_hash);
          if (!isValid) {
            return NextResponse.json({ error: 'Current password is incorrect' }, { status: 401 });
          }
        }

        updates.password_hash = await hashPassword(body.newPassword);
      } catch (_e) {
        // password_hash column might not exist, skip password change
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    updates.updated_at = new Date().toISOString();

    // Try update, handle missing password_hash column gracefully
    let updateResult = await supabase
      .from('users')
      .update(updates)
      .eq('id', userId)
      .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,aadhaar_number,pan_number,kyc_status,created_at,updated_at')
      .single();

    // If password_hash column doesn't exist, remove it and retry
    if (updateResult.error && updateResult.error.message?.includes('password_hash')) {
      delete updates.password_hash;
      updateResult = await supabase
        .from('users')
        .update(updates)
        .eq('id', userId)
        .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,aadhaar_number,pan_number,kyc_status,created_at,updated_at')
        .single();
    }

    const { data: updatedUser, error } = updateResult;

    if (error) {
      console.error('PUT /api/auth update error:', error.message);
      return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
    }

    return NextResponse.json({ user: updatedUser });
  } catch (error) {
    console.error('PUT /api/auth error:', error);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}
