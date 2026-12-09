import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole } from '@/lib/api-auth';
import { opsList, getPgOpsSettings } from '@/lib/pg-ops';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export async function GET(request: NextRequest) {
  try {
    // Role enforcement: analytics are owner/admin only
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const ownerId = authResult.user.id;

    // Allow admins to view other owners' analytics
    const requestedOwnerId = request.nextUrl.searchParams.get('ownerId');
    const effectiveOwnerId = requestedOwnerId && authResult.user.role === 'ADMIN' ? requestedOwnerId : ownerId;

    // ----------------------------------------------------------------
    // 1. PGs & Rooms & Beds (sequential dependency: pgs → rooms → beds)
    // ----------------------------------------------------------------
    const pgsRes = await supabase.from('pgs').select('id').eq('owner_id', effectiveOwnerId);
    const pgIds = (pgsRes.data ?? []).map((p: { id: string }) => p.id);

    let roomsRes = { data: null as { id: string; pg_id: string }[] | null };
    let bedsRes = { data: null as { id: string; status: string; room_id: string }[] | null };

    if (pgIds.length > 0) {
      const r = await supabase.from('rooms').select('id, pg_id').in('pg_id', pgIds);
      roomsRes = { data: (r.data as { id: string; pg_id: string }[] | null) ?? null };

      const roomIds = (roomsRes.data ?? []).map((rm) => rm.id);
      if (roomIds.length > 0) {
        const b = await supabase.from('beds').select('id, status, room_id').in('room_id', roomIds);
        bedsRes = { data: (b.data as { id: string; status: string; room_id: string }[] | null) ?? null };
      }
    }

    const totalPGs = pgsRes.data?.length ?? 0;
    const totalRooms = roomsRes.data?.length ?? 0;
    const beds = bedsRes.data ?? [];
    const totalBeds = beds.length;
    const occupiedBeds = beds.filter((b: { status: string }) => b.status === 'OCCUPIED').length;
    const availableBeds = totalBeds - occupiedBeds;
    const occupancyRate = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

    // ----------------------------------------------------------------
    // 2. Tenants (users with active bookings in this owner's PGs)
    // ----------------------------------------------------------------
    let totalTenants = 0;
    let activeTenants = 0;
    let pendingApprovals = 0;

    if (pgIds.length > 0) {
      const bookingsRes = await supabase
        .from('bookings')
        .select('user_id, status')
        .in('pg_id', pgIds);

      const bookings = bookingsRes.data ?? [];
      const uniqueUserIds = new Set(bookings.map((b: { user_id: string }) => b.user_id));
      totalTenants = uniqueUserIds.size;
      activeTenants = new Set(
        bookings.filter((b: { status: string }) => ['ACTIVE', 'CONFIRMED'].includes(b.status))
          .map((b: { user_id: string }) => b.user_id)
      ).size;
      // Tenants waiting in the QR / join approval queue
      pendingApprovals = bookings.filter((b: { status: string }) => b.status === 'PENDING').length;
    }

    // ----------------------------------------------------------------
    // 3. Payments — revenue & payment status
    // ----------------------------------------------------------------
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    let monthlyRevenue = 0;
    let pendingPayments = 0;
    let pendingAmount = 0;
    let collectedThisMonth = 0;

    if (pgIds.length > 0) {
      const paymentsRes = await supabase
        .from('payments')
        .select('amount, status, created_at, type')
        .in('pg_id', pgIds);

      const payments = paymentsRes.data ?? [];

      // Monthly revenue = sum of COMPLETED payments for the current month
      monthlyRevenue = payments
        .filter((p: { status: string; created_at: string }) =>
          p.status === 'COMPLETED' && p.created_at?.startsWith(currentMonth)
        )
        .reduce((sum: number, p: { amount: number }) => sum + (p.amount || 0), 0);

      // Rent actually collected this month (rent payments only)
      collectedThisMonth = payments
        .filter((p: { status: string; type: string; created_at: string }) =>
          p.status === 'COMPLETED' && p.type === 'RENT' && p.created_at?.startsWith(currentMonth)
        )
        .reduce((sum: number, p: { amount: number }) => sum + (p.amount || 0), 0);

      // Pending payments
      const pendingRecs = payments.filter((p: { status: string }) => p.status === 'PENDING');
      pendingPayments = pendingRecs.length;
      pendingAmount = pendingRecs.reduce((sum: number, p: { amount: number }) => sum + (p.amount || 0), 0);
    }

    // Expected monthly rent = sum of every active booking's bed price
    let expectedMonthly = 0;
    if (pgIds.length > 0) {
      const expectedRes = await supabase
        .from('bookings')
        .select('beds:bed_id (price)')
        .in('pg_id', pgIds)
        .in('status', ['ACTIVE', 'CONFIRMED']);
      expectedMonthly = (expectedRes.data ?? []).reduce(
        (sum: number, b: { beds?: { price?: number } | null }) => sum + (Number(b.beds?.price) || 0),
        0
      );
    }

    // ----------------------------------------------------------------
    // 4. Open complaints
    // ----------------------------------------------------------------
    let openComplaints = 0;
    if (pgIds.length > 0) {
      const complaintsRes = await supabase
        .from('complaints')
        .select('id')
        .in('pg_id', pgIds)
        .in('status', ['OPEN', 'IN_PROGRESS']);
      openComplaints = complaintsRes.data?.length ?? 0;
    }

    // ----------------------------------------------------------------
    // 5. Recent activity (from activity_log table)
    // ----------------------------------------------------------------
    let recentActivity: { action: string; description: string; createdAt: string }[] = [];

    /**
     * activity_log.details is a JSONB object — render a short human-readable
     * line per action family instead of leaking raw JSON into the dashboard.
     */
    const describeActivityLog = (action: string, details: unknown): string => {
      let d: Record<string, unknown> = {};
      if (details) {
        try {
          d = typeof details === 'string' ? JSON.parse(details) : (details as Record<string, unknown>);
        } catch {
          return typeof details === 'string' ? details.slice(0, 120) : '';
        }
      }
      const s = (k: string): string => (typeof d[k] === 'string' ? (d[k] as string) : d[k] != null ? String(d[k]) : '');
      switch (action) {
        case 'PG_CLAIM':
          return `Ownership claim submitted for ${s('directoryName') || 'a PG'}`;
        case 'PG_INTEREST':
          return `${s('name') || 'A tenant'} expressed ${String(s('type') || 'INTEREST').toLowerCase()} interest`;
        case 'PG_DIRECTORY_REVIEW':
          return s('title') || 'New directory review posted';
        case 'USER_CREDENTIAL':
          return 'Login credentials updated';
        case 'USER_NOTIFICATION':
          return s('title') || 'Notification sent';
        case 'APP_FEEDBACK':
          return `App feedback received (${s('category') || 'GENERAL'})`;
        default: {
          const name = s('pgName') || s('name') || s('directoryName') || s('title');
          return name ? `${action.replace(/_/g, ' ').toLowerCase()} — ${name}` : action.replace(/_/g, ' ').toLowerCase();
        }
      }
    };
    try {
      const logsRes = await supabase
        .from('activity_log')
        .select('action, details, created_at')
        .eq('owner_id', ownerId)
        .order('created_at', { ascending: false })
        .limit(20);

      recentActivity = (logsRes.data ?? []).map((log: { action: string; details: string | null; created_at: string }) => ({
        action: log.action,
        description: describeActivityLog(log.action, log.details),
        createdAt: log.created_at,
      }));
    } catch {
      // activity_log table may not exist yet — return empty
    }

    // ----------------------------------------------------------------
    // 6. Revenue trend (last 6 months)
    // ----------------------------------------------------------------
    const revenueTrend: { month: string; revenue: number }[] = [];
    if (pgIds.length > 0) {
      const paymentsRes = await supabase
        .from('payments')
        .select('amount, status, created_at')
        .in('pg_id', pgIds)
        .eq('status', 'COMPLETED');

      const completedPayments = paymentsRes.data ?? [];

      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const revenue = completedPayments
          .filter((p: { created_at: string }) => p.created_at?.startsWith(monthKey))
          .reduce((sum: number, p: { amount: number }) => sum + (p.amount || 0), 0);
        revenueTrend.push({
          month: MONTH_NAMES[d.getMonth()],
          revenue,
        });
      }
    }

    // ----------------------------------------------------------------
    // 7. Rent Due / Overdue
    // ----------------------------------------------------------------
    let rentDue: {
      tenantName: string;
      phone: string;
      pgName: string;
      roomLabel: string;
      bedLabel: string;
      amount: number;
      dueDate: string;
      dueDay: number;
      status: string;
    }[] = [];

    if (pgIds.length > 0) {
      const today = now.getDate();

      // Per-PG default due day (owner-configurable) + per-tenant overrides
      const opsByPg = new Map<string, number>();
      const rentConfigs = await opsList('TENANT_RENT_CONFIG', { ownerId: effectiveOwnerId, limit: 1000 });
      const overrideByBooking = new Map(rentConfigs.map((o) => [o.entity_id, o.details]));
      const dueDayForPg = async (pgId: string): Promise<number> => {
        if (!opsByPg.has(pgId)) {
          const s = await getPgOpsSettings(pgId);
          opsByPg.set(pgId, s.rentDueDay);
        }
        return opsByPg.get(pgId)!;
      };

      // Only include when rent is approaching or past due (min due day across PGs)
      const minDueDayForWindow = async () => {
        let min = 31;
        for (const pid of pgIds) min = Math.min(min, await dueDayForPg(pid));
        return min;
      };
      const windowDay = await minDueDayForWindow();

      if (today >= windowDay - 3) {
        // Fetch active bookings with user, bed (room), and pg info via Supabase joins
        const activeBookingsRes = await supabase
          .from('bookings')
          .select(`
            id, user_id, pg_id, bed_id,
            users:user_id (name, phone),
            beds:bed_id (bed_number, price, room_id, rooms:room_id (room_code)),
            pgs:pg_id (name)
          `)
          .in('pg_id', pgIds)
          .in('status', ['ACTIVE', 'CONFIRMED']);

        const activeBookings = activeBookingsRes.data ?? [];

        if (activeBookings.length > 0) {
          // Fetch all completed RENT payments for current month across owner's PGs
          const rentPaymentsRes = await supabase
            .from('payments')
            .select('booking_id, user_id, pg_id, created_at')
            .in('pg_id', pgIds)
            .eq('type', 'RENT')
            .eq('status', 'COMPLETED');

          // Build a set of keys identifying tenants who have paid this month
          // Key can be booking_id directly, or "user_id:pg_id" as fallback
          const paidKeys = new Set(
            (rentPaymentsRes.data ?? [])
              .filter((p: { created_at: string }) => p.created_at?.startsWith(currentMonth))
              .map((p: { booking_id: string; user_id: string; pg_id: string }) =>
                p.booking_id || `${p.user_id}:${p.pg_id}`
              )
          );

          for (const booking of activeBookings) {
            // Skip if already paid this month
            const bookingKey = booking.id || `${booking.user_id}:${booking.pg_id}`;
            if (paidKeys.has(bookingKey)) continue;
            // Also check the composite key even if booking.id exists
            if (booking.user_id && booking.pg_id && paidKeys.has(`${booking.user_id}:${booking.pg_id}`)) continue;

            const user = (booking.users as any) || {};
            const bed = (booking.beds as any) || {};
            const pg = (booking.pgs as any) || {};
            const room = bed.rooms || {};

            // Per-tenant due day: booking override → PG default
            const cfg = overrideByBooking.get(booking.id) || {};
            const dueDay = Number(cfg.rentDueDay) > 0 ? Number(cfg.rentDueDay) : await dueDayForPg(booking.pg_id);

            let status: string;
            if (today > dueDay) {
              status = 'OVERDUE';
            } else {
              status = 'DUE_SOON';
            }

            const dueDate = new Date(now.getFullYear(), now.getMonth(), dueDay);
            const dueDateStr = dueDate.toISOString();

            rentDue.push({
              tenantName: user.name || 'Unknown',
              phone: user.phone || '',
              pgName: pg.name || 'Unknown PG',
              roomLabel: room.room_code || '',
              bedLabel: `Bed ${bed.bed_number || ''}`,
              amount: bed.price || 0,
              dueDate: dueDateStr,
              dueDay,
              status,
            });
          }
        }
      }
    }

    // ----------------------------------------------------------------
    // 8. Dues aging buckets (from the rentDue rows above) — the money
    //    health view: how much is overdue and how badly.
    // ----------------------------------------------------------------
    const emptyBucket = { count: 0, amount: 0 };
    const duesAging = {
      upcoming: { ...emptyBucket },
      days1_15: { ...emptyBucket },
      days16_30: { ...emptyBucket },
      days31plus: { ...emptyBucket },
      overdueCount: 0,
      overdueAmount: 0,
    };
    if (rentDue.length > 0) {
      for (const r of rentDue) {
        const bucket = { count: duesAging.upcoming.count + 1, amount: duesAging.upcoming.amount + (r.amount || 0) };
        if (r.status !== 'OVERDUE') {
          duesAging.upcoming = bucket;
          continue;
        }
        const overdueDays = Math.max(0, now.getDate() - r.dueDay);
        duesAging.overdueCount += 1;
        duesAging.overdueAmount += r.amount || 0;
        const target = overdueDays <= 15 ? duesAging.days1_15 : overdueDays <= 30 ? duesAging.days16_30 : duesAging.days31plus;
        target.count += 1;
        target.amount += r.amount || 0;
      }
    }
    const collectionRate = expectedMonthly > 0 ? Math.min(100, Math.round((collectedThisMonth / expectedMonthly) * 100)) : expectedMonthly === 0 ? 100 : 0;

    // ----------------------------------------------------------------
    // Response
    // ----------------------------------------------------------------
    return NextResponse.json({
      totalPGs,
      totalRooms,
      totalBeds,
      occupiedBeds,
      availableBeds,
      vacantBeds: availableBeds,
      occupancyRate,
      totalTenants,
      activeTenants,
      pendingApprovals,
      monthlyRevenue,
      collectedThisMonth,
      expectedMonthly,
      collectionRate,
      duesAging,
      pendingPayments,
      pendingAmount,
      openComplaints,
      recentActivity,
      revenueTrend,
      rentDue,
    });
  } catch (error) {
    console.error('GET /api/analytics error:', error);
    return NextResponse.json({ error: 'Failed to fetch analytics' }, { status: 500 });
  }
}
