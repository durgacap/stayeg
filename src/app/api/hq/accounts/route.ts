import { withFirebaseRequestContext } from '@/lib/firebase/request-context';
import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import { setAuthPassword, validatePassword } from '@/lib/supabase-auth';
import { hqInsert, hqList, hqUpdate } from '@/lib/hq-ledger';

/**
 * /api/hq/accounts — staff login management ("the accounts sheet").
 *
 * GET    → every company login account with role + status + HQ tier
 * POST   → create a real login account (Supabase Auth password + users row)
 *          plus its linked HR row with the access tier
 * PUT    → reset password / activate / deactivate / change tier
 *
 * ACCESS MODEL (constrained by the live DB):
 *   - users.role only accepts TENANT/OWNER/ADMIN/VENDOR (enforced by a live
 *     trigger; 'STAFF' silently falls back), and Supabase Auth's
 *     handle_new_user trigger writes TENANT on every new auth signup.
 *   - Therefore every company login is created with users.role = 'ADMIN'
 *     (re-asserted after the auth account exists) and the REAL access tier
 *     ('ADMIN' = can manage accounts, 'STAFF' = workspace only) is stored in
 *     the linked HQ_EMPLOYEE ledger row (`hqTier`).
 *   - Mutations require users.role ADMIN AND requester hqTier ADMIN.
 *     Requesters WITHOUT any employee row are treated as ADMIN (the founder's
 *     pre-existing admin accounts predate the ledger).
 */

const ACCOUNT_SELECT = 'id,name,email,phone,role,is_approved,is_verified,created_at';

function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Resolve the HQ tier of a requester from their linked employee row. */
async function requesterTier(email: string): Promise<'ADMIN' | 'STAFF'> {
  if (!email) return 'ADMIN';
  const rows = await hqList('HQ_EMPLOYEE', { limit: 500 });
  const mine = rows.find(
    (r) =>
      String(r.fields.linkedLoginEmail || '').toLowerCase() === email.toLowerCase() ||
      String(r.fields.email || '').toLowerCase() === email.toLowerCase()
  );
  return String(mine?.fields.hqTier || 'ADMIN') === 'STAFF' ? 'STAFF' : 'ADMIN';
}

/** Map accounts to their ledger tier (missing row → ADMIN, founder default). */
async function withTiers(
  accounts: Record<string, unknown>[]
): Promise<(Record<string, unknown> & { hqTier: string })[]> {
  const rows = await hqList('HQ_EMPLOYEE', { limit: 500 });
  const tierByEmail = new Map<string, string>();
  for (const r of rows) {
    const email = String(r.fields.linkedLoginEmail || r.fields.email || '').toLowerCase();
    if (email && !tierByEmail.has(email)) tierByEmail.set(email, String(r.fields.hqTier || 'STAFF'));
  }
  return accounts.map((a) => ({
    ...a,
    hqTier: tierByEmail.get(String(a.email || '').toLowerCase()) || 'ADMIN',
  }));
}

async function _GETHandler(request: NextRequest) {
  try {
    const auth = await requireSessionWithRole(request, ['ADMIN', 'STAFF']);
    if ('error' in auth) return auth.error;

    const { data, error } = await supabase
      .from('users')
      .select(ACCOUNT_SELECT)
      .in('role', ['ADMIN', 'STAFF'])
      .order('created_at', { ascending: true });

    if (error) {
      console.error('GET /api/hq/accounts error:', error.message);
      return NextResponse.json({ success: false, error: 'Failed to load accounts' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: await withTiers((data || []) as Record<string, unknown>[]) });
  } catch (error) {
    console.error('GET /api/hq/accounts error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load accounts' }, { status: 500 });
  }
}

async function _POSTHandler(request: NextRequest) {
  try {
    const auth = await requireSessionWithRole(request, ['ADMIN']);
    if ('error' in auth) return auth.error;

    const tier = await requesterTier(String(auth.user.email || ''));
    if (tier !== 'ADMIN') {
      return NextResponse.json({ success: false, error: 'Only company admins can create logins' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const {
      name,
      email,
      phone,
      password,
      role: tierInput,
      department,
      designation,
      joinedOn,
      salary,
    } = (body || {}) as Record<string, string>;

    const cleanEmail = String(email || '').toLowerCase().trim();
    const cleanName = String(name || '').trim();
    const hqTier = String(tierInput || 'STAFF').toUpperCase() === 'ADMIN' ? 'ADMIN' : 'STAFF';

    if (!cleanName) {
      return NextResponse.json({ success: false, error: 'Full name is required' }, { status: 400 });
    }
    if (!validEmail(cleanEmail)) {
      return NextResponse.json({ success: false, error: 'A valid email is required — it becomes the login' }, { status: 400 });
    }
    const pwd = String(password || '');
    if (!pwd) {
      return NextResponse.json({ success: false, error: 'Set a starting password for this login' }, { status: 400 });
    }
    const pwCheck = validatePassword(pwd);
    if (!pwCheck.ok) {
      return NextResponse.json({ success: false, error: pwCheck.message }, { status: 400 });
    }

    // Duplicate guard — email is the login identifier
    const { data: dupe } = await supabase.from('users').select('id').eq('email', cleanEmail).limit(1);
    if (dupe && dupe.length > 0) {
      return NextResponse.json({ success: false, error: 'An account with this email already exists' }, { status: 409 });
    }

    // users.role must be one of the DB-allowed values → ADMIN for company logins
    const { data: created, error: insertError } = await supabase
      .from('users')
      .insert({
        name: cleanName,
        email: cleanEmail,
        phone: String(phone || '').trim() || null,
        role: 'ADMIN',
        is_verified: true,
        is_approved: true,
      })
      .select(ACCOUNT_SELECT)
      .single();

    if (insertError || !created) {
      console.error('HQ account insert error:', insertError?.message);
      return NextResponse.json({ success: false, error: 'Could not create the account' }, { status: 500 });
    }

    // Real password login (Supabase Auth) — verified inside setAuthPassword
    const authResult = await setAuthPassword(cleanEmail, pwd);
    const passwordOk = authResult.ok;
    if (!authResult.ok) {
      console.error('HQ account password setup failed:', authResult.code, authResult.message);
    }

    // Supabase Auth's handle_new_user trigger writes role TENANT for every new
    // auth signup — re-assert ADMIN once the auth account exists.
    const { error: roleFixError } = await supabase
      .from('users')
      .update({ role: 'ADMIN' })
      .eq('id', (created as { id: string }).id);
    if (roleFixError) {
      console.error('HQ account role re-assert failed:', roleFixError.message);
    }

    // Every login gets a linked HR row carrying its access tier (+ optional
    // department details filled by the founder).
    const seeded = await hqInsert(
      'HQ_EMPLOYEE',
      crypto.randomUUID(),
      { id: auth.user.id, name: auth.user.name },
      {
        name: cleanName,
        email: cleanEmail,
        phone: String(phone || '').trim(),
        department: String(department || '').trim(),
        designation: String(designation || '').trim(),
        joinedOn: String(joinedOn || new Date().toISOString().slice(0, 10)),
        salary: String(salary || '').trim(),
        status: 'Active',
        hqTier,
        linkedLoginEmail: cleanEmail,
      }
    );

    return NextResponse.json(
      {
        success: true,
        data: { account: created, passwordOk, employeeSeeded: !!seeded, hqTier },
        message: passwordOk
          ? 'Account created — the team member can log in now'
          : 'Account created, but the password needs a reset before first login',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/hq/accounts error:', error);
    return NextResponse.json({ success: false, error: 'Failed to create account' }, { status: 500 });
  }
}

async function _PUTHandler(request: NextRequest) {
  try {
    const auth = await requireSessionWithRole(request, ['ADMIN']);
    if ('error' in auth) return auth.error;

    const tier = await requesterTier(String(auth.user.email || ''));
    if (tier !== 'ADMIN') {
      return NextResponse.json({ success: false, error: 'Only company admins can manage accounts' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const { userId, action, password, tier: tierInput } = (body || {}) as Record<string, string>;
    if (!userId || !action) {
      return NextResponse.json({ success: false, error: 'userId and action are required' }, { status: 400 });
    }

    const { data: user } = await supabase
      .from('users')
      .select('id, name, email, role, is_approved')
      .eq('id', String(userId))
      .single();
    if (!user) {
      return NextResponse.json({ success: false, error: 'Account not found' }, { status: 404 });
    }
    const target = user as Record<string, unknown>;
    const targetEmail = String(target.email || '').toLowerCase();

    switch (String(action)) {
      case 'reset-password': {
        const pwd = String(password || '');
        const pwCheck = validatePassword(pwd);
        if (!pwCheck.ok) {
          return NextResponse.json({ success: false, error: pwCheck.message }, { status: 400 });
        }
        const authResult = await setAuthPassword(targetEmail, pwd);
        if (!authResult.ok) {
          return NextResponse.json(
            { success: false, error: `Password reset failed: ${authResult.message}` },
            { status: 502 }
          );
        }
        return NextResponse.json({ success: true, message: 'Password updated — share it securely' });
      }
      case 'activate':
      case 'deactivate': {
        const approve = String(action) === 'activate';
        const { error } = await supabase
          .from('users')
          .update({ is_approved: approve })
          .eq('id', String(userId));
        if (error) {
          return NextResponse.json({ success: false, error: 'Could not update the account' }, { status: 500 });
        }
        return NextResponse.json({
          success: true,
          message: approve ? 'Account activated' : 'Account deactivated — login disabled',
        });
      }
      case 'set-role': {
        const nextTier = String(tierInput || '').toUpperCase() === 'ADMIN' ? 'ADMIN' : 'STAFF';
        if (targetEmail === String(auth.user.email || '').toLowerCase() && nextTier !== 'ADMIN') {
          return NextResponse.json({ success: false, error: 'You cannot demote your own account' }, { status: 400 });
        }
        // Tier lives in the linked HQ_EMPLOYEE ledger row (upsert by email)
        const rows = await hqList('HQ_EMPLOYEE', { limit: 500 });
        const mine = rows.find(
          (r) =>
            String(r.fields.linkedLoginEmail || '').toLowerCase() === targetEmail ||
            String(r.fields.email || '').toLowerCase() === targetEmail
        );
        const ok = mine
          ? await hqUpdate(mine.rowId, { hqTier: nextTier })
          : (await hqInsert(
              'HQ_EMPLOYEE',
              crypto.randomUUID(),
              { id: auth.user.id, name: auth.user.name },
              {
                name: String(target.name || ''),
                email: targetEmail,
                linkedLoginEmail: targetEmail,
                hqTier: nextTier,
                status: 'Active',
              }
            )) !== null;
        if (!ok) {
          return NextResponse.json({ success: false, error: 'Could not update the tier' }, { status: 500 });
        }
        return NextResponse.json({ success: true, message: `Access tier changed to ${nextTier}` });
      }
      default:
        return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
    }
  } catch (error) {
    console.error('PUT /api/hq/accounts error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update account' }, { status: 500 });
  }
}


export async function GET(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _GETHandler(request));
}

export async function POST(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _POSTHandler(request));
}

export async function PUT(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _PUTHandler(request));
}
