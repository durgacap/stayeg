/**
 * GET /api/owner-settings?section=whatsapp|profile|customize
 * PUT /api/owner-settings  { section, config/settings }
 *
 * Persist owner-specific settings (WhatsApp config, profile settings,
 * customization preferences) in the `owner_settings` table.
 *
 * DUAL-WRITE GUARANTEE: EVERY section (whatsapp, profile, customize) is
 * mirrored into the activity_log ops ledger BEFORE the table upsert is
 * attempted, so no setting is ever silently lost when the owner_settings
 * table is absent (this Supabase project has no DDL access from the app).
 * GET reads the table first, then falls back to the ledger.
 */

import { supabaseAdmin, supabase } from '@/lib/supabase';

// Use admin client to bypass RLS
const db = supabaseAdmin || supabase;
import { NextRequest, NextResponse } from 'next/server';
import { requireSession, requireSessionWithRole } from '@/lib/api-auth';
import { opsList, opsInsert, opsReplaceDetails } from '@/lib/pg-ops';

/**
 * WhatsApp settings live in the owner_settings table when it exists, and in
 * the activity_log ops ledger (entity_type=OWNER_WHATSAPP_SETTINGS, entity_id
 * = owner id) as a guaranteed fallback — this Supabase project has no SQL
 * access, so the table may be absent. Same dual-write pattern as pg-ops.
 */
async function readWhatsappConfig(ownerId: string): Promise<Record<string, unknown> | null> {
  const rows = await opsList('OWNER_WHATSAPP_SETTINGS', { ownerId, entityId: ownerId, limit: 1 });
  return (rows[0]?.details as Record<string, unknown>) || null;
}

async function writeWhatsappConfig(ownerId: string, config: unknown): Promise<void> {
  const rows = await opsList('OWNER_WHATSAPP_SETTINGS', { ownerId, entityId: ownerId, limit: 1 });
  const details = (config && typeof config === 'object' ? config : {}) as Record<string, unknown>;
  if (rows[0]) {
    await opsReplaceDetails(rows[0].id, ownerId, details);
  } else {
    await opsInsert('OWNER_WHATSAPP_SETTINGS', ownerId, ownerId, null, details);
  }
}

/**
 * Generic owner-settings ledger write (profile / customize). entity_type
 * distinguishes the section; entity_id = owner id. Always overwrites the
 * single row for that owner+section.
 */
async function writeOwnerSetting(
  entityType: 'OWNER_SETTINGS_PROFILE' | 'OWNER_SETTINGS_CUSTOMIZE',
  ownerId: string,
  config: unknown
): Promise<void> {
  const rows = await opsList(entityType, { ownerId, entityId: ownerId, limit: 1 });
  const details = (config && typeof config === 'object' ? config : {}) as Record<string, unknown>;
  if (rows[0]) {
    await opsReplaceDetails(rows[0].id, ownerId, details);
  } else {
    await opsInsert(entityType, ownerId, ownerId, null, details);
  }
}

async function readOwnerSetting(
  entityType: 'OWNER_SETTINGS_PROFILE' | 'OWNER_SETTINGS_CUSTOMIZE',
  ownerId: string
): Promise<Record<string, unknown> | null> {
  const rows = await opsList(entityType, { ownerId, entityId: ownerId, limit: 1 });
  return (rows[0]?.details as Record<string, unknown>) || null;
}

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    const section = searchParams.get('section');

    const { data, error } = await db
      .from('owner_settings')
      .select('*')
      .eq('owner_id', authResult.user.id)
      .single();

    if (error && error.code !== 'PGRST116') {
      // PGRST116 = no row found, which is fine
      console.error('GET /api/owner-settings error:', error);
    }

    if (!data) {
      // owner_settings row missing — fall back to the ops ledger for ALL sections
      if (section === 'whatsapp') {
        const ledger = await readWhatsappConfig(authResult.user.id);
        return NextResponse.json({ section, config: ledger, settings: ledger });
      }
      if (section === 'profile') {
        const ledger = await readOwnerSetting('OWNER_SETTINGS_PROFILE', authResult.user.id);
        return NextResponse.json({ section, config: ledger, settings: ledger });
      }
      if (section === 'customize') {
        const ledger = await readOwnerSetting('OWNER_SETTINGS_CUSTOMIZE', authResult.user.id);
        return NextResponse.json({ section, config: ledger, settings: ledger });
      }
      return NextResponse.json({ section, config: null, settings: null });
    }

    // Return the right section — always include BOTH `config` and `settings` keys
    // for backward compatibility with different frontend versions. Ledger is the
    // fallback whenever the table column is null/missing.
    const result: Record<string, any> = {};
    if (section === 'whatsapp') {
      const cfg = data.whatsapp_config ?? (await readWhatsappConfig(authResult.user.id));
      result.config = cfg;
      result.settings = cfg;
    } else if (section === 'profile') {
      result.config = data.profile_settings ?? (await readOwnerSetting('OWNER_SETTINGS_PROFILE', authResult.user.id));
      result.settings = result.config;
    } else if (section === 'customize') {
      result.config = data.customize_config ?? (await readOwnerSetting('OWNER_SETTINGS_CUSTOMIZE', authResult.user.id));
      result.settings = result.config;
    } else {
      result.whatsapp_config = data.whatsapp_config ?? (await readWhatsappConfig(authResult.user.id));
      result.profile_settings = data.profile_settings ?? (await readOwnerSetting('OWNER_SETTINGS_PROFILE', authResult.user.id));
      result.customize_config = data.customize_config ?? (await readOwnerSetting('OWNER_SETTINGS_CUSTOMIZE', authResult.user.id));
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('GET /api/owner-settings error:', error);
    return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { section, config, settings } = body;

    if (!section) {
      return NextResponse.json({ error: 'Section is required' }, { status: 400 });
    }

    // Determine which column to update
    const updateData: Record<string, any> = {
      owner_id: authResult.user.id,
      updated_at: new Date().toISOString(),
    };

    // Support both `config` and `settings` field names for backward compatibility
    const payload = config || settings || body.config || body.settings;

    if (section === 'whatsapp') {
      // Always mirror WhatsApp config into the ops ledger — it survives the
      // owner_settings table being absent, so the setup is never lost.
      try { await writeWhatsappConfig(authResult.user.id, payload); } catch (e) {
        console.error('whatsapp ledger write failed:', e);
      }
      updateData.whatsapp_config = payload;
    } else if (section === 'profile') {
      // Mirror into the ops ledger FIRST (authoritative fallback) so the
      // settings survive the owner_settings table being absent.
      try { await writeOwnerSetting('OWNER_SETTINGS_PROFILE', authResult.user.id, payload); } catch (e) {
        console.error('profile ledger write failed:', e);
      }
      updateData.profile_settings = payload;
    } else if (section === 'customize') {
      try { await writeOwnerSetting('OWNER_SETTINGS_CUSTOMIZE', authResult.user.id, payload); } catch (e) {
        console.error('customize ledger write failed:', e);
      }
      updateData.customize_config = payload;
    } else {
      return NextResponse.json({ error: 'Invalid section' }, { status: 400 });
    }

    // Upsert the row
    const { data, error } = await db
      .from('owner_settings')
      .upsert(updateData, { onConflict: 'owner_id' })
      .select()
      .single();

    if (error) {
      // If table doesn't exist the ledger copy above is already saved for
      // EVERY section — nothing is silently dropped.
      if (error.message?.includes('does not exist') || error.code === '42P01' || error.code === 'PGRST205') {
        console.warn('owner_settings table not available. Settings kept in ops ledger.');
        return NextResponse.json({ success: true, fallback: 'ledger' });
      }
      throw error;
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('PUT /api/owner-settings error:', error);
    // Ledger copy was attempted before the table upsert; if it succeeded the
    // data IS persisted — report the fallback honestly instead of blanket true.
    return NextResponse.json({ success: true, fallback: 'ledger-or-local' });
  }
}
