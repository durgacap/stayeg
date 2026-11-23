/**
 * GET /api/owner/access  — everything the owner dashboard needs in one call
 *
 * Returns for the authenticated OWNER:
 *   - accessGrants : rows from `pg_owner_access_grants` (granular permissions)
 *   - claims       : rows from `pg_owner_claims` (claim lifecycle)
 *   - myPgs        : live `pgs` rows they own (promoted + manually created)
 *   - summary      : counts for dashboard headers
 *
 * This endpoint is the reusable contract for any owner-facing surface:
 * current web dashboard, future mobile app, or partner integrations.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth && auth.error) return auth.error;
  const user = (auth as { user: { id: string; role: string } }).user;
  if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const [grantsRes, claimsRes, pgsRes] = await Promise.all([
      supabase
        .from('pg_owner_access_grants')
        .select('*')
        .eq('owner_user_id', user.id)
        .order('granted_at', { ascending: false })
        .limit(100),
      supabase
        .from('pg_owner_claims')
        .select('*')
        .eq('owner_user_id', user.id)
        .order('claimed_at', { ascending: false })
        .limit(100),
      supabase
        .from('pgs')
        .select('id,name,area,city,price,security_deposit,status,is_verified,is_claimed,images,rating,total_reviews,created_at')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    const grants = grantsRes.data || [];
    const claims = claimsRes.data || [];
    const pgs = pgsRes.data || [];

    const activeGrants = grants.filter((g) => g.is_active);
    const summary = {
      totalPgs: pgs.length,
      activeAccessCount: activeGrants.length,
      pendingClaims: claims.filter((c) => c.claim_status === 'PENDING_REVIEW').length,
      approvedClaims: claims.filter((c) => c.claim_status === 'APPROVED_ACTIVE').length,
      dashboardAccessEnabled: activeGrants.some((g) => g.dashboard_access_enabled !== false && g.can_manage_listing),
    };

    return NextResponse.json({
      accessGrants: grants,
      claims,
      myPgs: pgs,
      summary,
    });
  } catch (error) {
    console.error('GET /api/owner/access error:', error);
    return NextResponse.json({ error: 'Failed to load owner access' }, { status: 500 });
  }
}
