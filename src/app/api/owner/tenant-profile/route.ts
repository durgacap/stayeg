/**
 * GET /api/owner/tenant-profile?bookingId=... — one-shot aggregated tenant
 * profile for the owner's tenant detail screen.
 *
 * Auth: OWNER/ADMIN (owner must own the booking's PG; ADMIN bypass).
 *
 * Aggregates: booking, tenant user (masked KYC numbers), structured KYC row,
 * room + bed, rent config (TENANT_RENT_CONFIG override → bed price), last 12
 * RENT payment records (by booking_id, falling back to user_id+pg_id),
 * complaints of this tenant in this PG, owner notes (tenant_notes), PG wifi
 * settings (owner-facing, unmasked) and the PG header info.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import { opsList, getPgOpsSettings } from '@/lib/pg-ops';
import { rentMonthOf } from '@/lib/rent';

function maskId(value?: string | null): string | null {
  if (!value) return null;
  const v = String(value).replace(/\s/g, '');
  if (v.length <= 4) return `****${v.slice(-2)}`;
  return `${v.slice(0, 2)}${'*'.repeat(Math.max(2, v.length - 4))}${v.slice(-2)}`;
}

const normRentStatus = (s: unknown): string => (String(s) === 'COMPLETED' ? 'PAID' : String(s));

interface RentRecord {
  id: string;
  month: string;
  amount: number;
  status: string;
  dueDate: string | null;
  paidDate: string | null;
  method: string | null;
}

export async function GET(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const bookingId = new URL(request.url).searchParams.get('bookingId');
  if (!bookingId) {
    return NextResponse.json({ error: 'bookingId is required' }, { status: 400 });
  }

  // 1. Booking
  const { data: bookingRow } = await supabase
    .from('bookings')
    .select('id, user_id, pg_id, bed_id, status, check_in_date, created_at')
    .eq('id', bookingId)
    .limit(1);
  const booking = bookingRow?.[0] as Record<string, unknown> | undefined;
  if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 });

  const pgId = String(booking.pg_id || '');
  const userId = String(booking.user_id || '');

  // 2. PG + ownership guard
  const { data: pgRow } = await supabase
    .from('pgs')
    .select('id, name, address, phone, owner_id')
    .eq('id', pgId)
    .limit(1);
  const pg = pgRow?.[0] as Record<string, unknown> | undefined;
  if (!pg) return NextResponse.json({ error: 'PG not found' }, { status: 404 });
  if (auth.user.role !== 'ADMIN' && pg.owner_id !== auth.user.id) {
    return NextResponse.json({ error: 'Forbidden: you do not own this PG' }, { status: 403 });
  }

  // 3. Tenant user + structured KYC (same sources as /api/owner/tenant-kyc)
  const { data: user } = await supabase
    .from('users')
    .select('id, name, email, phone, avatar, gender, occupation, is_verified, kyc_status, aadhaar_number, pan_number')
    .eq('id', userId)
    .single();
  const userRec = (user as Record<string, unknown> | null) || {};

  const { data: kycRow } = await supabase
    .from('user_kyc_verifications')
    .select('kyc_status, document_type, id_number, pan_number, occupation, current_area, permanent_address, guardian_name, front_photo_uri, back_photo_uri, selfie_photo_uri, updated_at')
    .eq('user_id', userId)
    .limit(1)
    .single();
  const kyc = (kycRow as Record<string, unknown> | null) || null;

  const kycStatus =
    (kyc?.kyc_status as string) ||
    (userRec.kyc_status as string) ||
    (userRec.aadhaar_number ? 'PENDING' : 'NOT_STARTED');

  const kycUpdatedAt = kyc ? String(kyc.updated_at || '') : '';

  // 4. Room + bed
  let bed: Record<string, unknown> | null = null;
  if (booking.bed_id) {
    const { data: bedRows } = await supabase
      .from('beds')
      .select('id, bed_number, price, status, room_id, room:rooms(id, room_code, room_type, floor)')
      .eq('id', String(booking.bed_id))
      .limit(1);
    bed = (bedRows?.[0] as Record<string, unknown> | undefined) || null;
  }
  const room = (bed?.room as Record<string, unknown> | null) || null;

  // 5. Rent config: per-booking override → bed price; due day: override → PG settings
  const overrides = await opsList('TENANT_RENT_CONFIG', { ownerId: auth.user.id, entityId: bookingId, limit: 1 });
  const cfg = ((overrides[0]?.details || {}) as Record<string, unknown>);
  const bedPrice = Number(bed?.price) > 0 ? Number(bed?.price) : 0;
  const rentAmount = Number(cfg.rentAmount) > 0 ? Number(cfg.rentAmount) : bedPrice;
  const settings = await getPgOpsSettings(pgId);
  const rentDueDay = Number(cfg.rentDueDay) > 0 ? Number(cfg.rentDueDay) : settings.rentDueDay;

  // 6. Rent records: last 12 RENT payments — match by booking_id first,
  //    fall back to user_id + pg_id (older rows carry booking_id = null)
  const toRecord = (p: Record<string, unknown>): RentRecord => ({
    id: String(p.id),
    month: rentMonthOf(p as { due_date?: string; paid_date?: string; created_at?: string }),
    amount: Number(p.amount) || 0,
    status: normRentStatus(p.status),
    dueDate: (p.due_date as string) || null,
    paidDate: (p.paid_date as string) || null,
    method: (p.method as string) || null,
  });

  let records: RentRecord[] = [];
  const byBooking = await supabase
    .from('payments')
    .select('id, amount, status, due_date, paid_date, method, created_at')
    .eq('booking_id', bookingId)
    .eq('type', 'RENT')
    .order('created_at', { ascending: false })
    .limit(12);
  records = ((byBooking.data as Record<string, unknown>[]) || []).map(toRecord);

  if (records.length === 0 && userId && pgId) {
    const byUserPg = await supabase
      .from('payments')
      .select('id, amount, status, due_date, paid_date, method, created_at')
      .eq('user_id', userId)
      .eq('pg_id', pgId)
      .eq('type', 'RENT')
      .order('created_at', { ascending: false })
      .limit(12);
    records = ((byUserPg.data as Record<string, unknown>[]) || []).map(toRecord);
  }

  const currentMonth = new Date().toISOString().slice(0, 7);
  const currentMonthStatus = records.find((r) => r.month === currentMonth)?.status || 'NO_RECORD';

  // 7. Complaints of this tenant in this PG (newest 20)
  const { data: complaintRows } = await supabase
    .from('complaints')
    .select('id, title, category, priority, status, resolution, created_at')
    .eq('user_id', userId)
    .eq('pg_id', pgId)
    .order('created_at', { ascending: false })
    .limit(20);
  const complaints = ((complaintRows as Record<string, unknown>[]) || []).map((c) => ({
    id: String(c.id),
    title: String(c.title || ''),
    category: String(c.category || 'GENERAL'),
    priority: String(c.priority || 'MEDIUM'),
    status: String(c.status || 'OPEN'),
    createdAt: String(c.created_at || ''),
    resolution: (c.resolution as string | null) ?? null,
  }));

  // 8. Owner notes (tenant_notes rows for this booking)
  const { data: noteRows } = await supabase
    .from('tenant_notes')
    .select('id, note, updated_at')
    .eq('booking_id', bookingId)
    .order('updated_at', { ascending: false });
  const tenantNotes = ((noteRows as Record<string, unknown>[]) || []).map((n) => ({
    id: String(n.id),
    note: String(n.note || ''),
    updatedAt: String(n.updated_at || ''),
  }));

  // 8b. Next follow-up reminder (ops ledger, per booking)
  const followUpRows = await opsList('TENANT_FOLLOWUP', { ownerId: auth.user.id, entityId: bookingId, limit: 1 });
  const followUp = {
    date: String(followUpRows[0]?.details?.followUpDate || ''),
    note: String(followUpRows[0]?.details?.followUpNote || ''),
  };

  return NextResponse.json({
    success: true,
    data: {
      booking: {
        id: String(booking.id),
        status: String(booking.status || ''),
        checkInDate: String(booking.check_in_date || ''),
        createdAt: String(booking.created_at || ''),
      },
      tenant: {
        id: userId,
        name: String(userRec.name || ''),
        email: String(userRec.email || ''),
        phone: String(userRec.phone || ''),
        avatar: (userRec.avatar as string | null) ?? null,
        gender: String(userRec.gender || ''),
        occupation: (kyc?.occupation as string) || (userRec.occupation as string) || null,
        isVerified: Boolean(userRec.is_verified),
        kycStatus,
        aadhaarMasked: maskId((kyc?.id_number as string) || (userRec.aadhaar_number as string)),
        panMasked: maskId((kyc?.pan_number as string) || (userRec.pan_number as string)),
      },
      kyc: {
        status: kycStatus,
        documentType: (kyc?.document_type as string) || null,
        idNumberMasked: maskId((kyc?.id_number as string) || (userRec.aadhaar_number as string)),
        panNumberMasked: maskId((kyc?.pan_number as string) || (userRec.pan_number as string)),
        occupation: (kyc?.occupation as string) || (userRec.occupation as string) || null,
        guardianName: (kyc?.guardian_name as string) || null,
        permanentAddress: (kyc?.permanent_address as string) || null,
        currentArea: (kyc?.current_area as string) || null,
        submittedAt: kyc ? kycUpdatedAt || null : null,
        verifiedAt: kycStatus === 'VERIFIED' ? kycUpdatedAt || null : null,
        documents: {
          aadhaarFront: (kyc?.front_photo_uri as string) || null,
          aadhaarBack: (kyc?.back_photo_uri as string) || null,
          selfie: (kyc?.selfie_photo_uri as string) || null,
        },
        documentsPresent: {
          // same booleans /api/owner/tenant-kyc returns
          aadhaarFront: Boolean(kyc?.front_photo_uri) || Boolean(userRec.aadhaar_number),
          aadhaarBack: Boolean(kyc?.back_photo_uri),
          selfie: Boolean(kyc?.selfie_photo_uri),
        },
        updatedAt: kyc ? kycUpdatedAt || null : null,
      },
      room: room
        ? {
            id: String(room.id || ''),
            roomCode: String(room.room_code || ''),
            roomType: String(room.room_type || ''),
            floor: (room.floor as number | null) ?? null,
          }
        : null,
      bed: bed
        ? {
            id: String(bed.id || ''),
            bedNumber: (bed.bed_number as number | null) ?? null,
            price: Number(bed.price) || 0,
            status: String(bed.status || ''),
          }
        : null,
      rent: {
        amount: rentAmount,
        rentDueDay,
        currentMonthStatus,
        records,
      },
      complaints,
      followUp,
      notes: {
        bookingNote: tenantNotes[0]?.note || null,
        tenantNotes,
      },
      wifi: {
        wifiName: settings.wifiName,
        wifiPassword: settings.wifiPassword,
        wifiNotes: settings.wifiNotes,
      },
      pg: {
        id: String(pg.id),
        name: String(pg.name || ''),
        address: String(pg.address || ''),
        phone: (pg.phone as string) || null,
      },
    },
  });
}
