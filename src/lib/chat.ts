/**
 * StayEg — Owner ↔ Tenant Chat (server-only)
 * ==========================================
 * No dedicated chat table exists in this Supabase project (no DDL access),
 * so conversations live in the generic `activity_log` ledger following the
 * established pattern:
 *
 *   entity_type = 'OWNER_CHAT'
 *   entity_id   = '<ownerId>__<tenantId>'   (stable conversation key)
 *   details     = { from, text, at, seen: { owner: bool, tenant: bool } }
 *
 * `owner_id` on the ledger row is the AUTHOR of the message (audit), so
 * conversation rows are fetched WITHOUT an owner filter (scoped by entity_id).
 */

import { supabase } from '@/lib/supabase';

export type ChatSide = 'owner' | 'tenant';

export interface ChatMessage {
  rowId: string;
  from: string;
  fromSide: ChatSide;
  text: string;
  at: string;
  seen: boolean; // seen by the READER of this message (i.e. the other side)
}

export function conversationKey(ownerId: string, tenantId: string): string {
  return `${ownerId}__${tenantId}`;
}

function parse(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw as Record<string, unknown>;
  try {
    return JSON.parse(String(raw));
  } catch {
    return {};
  }
}

/** All messages of a conversation, oldest first. */
export async function chatFetch(entityId: string, limit = 200): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('activity_log')
    .select('id,owner_id,details,created_at')
    .eq('entity_type', 'OWNER_CHAT')
    .eq('entity_id', entityId)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) {
    console.error('chatFetch failed:', error.message);
    return [];
  }
  return ((data as Record<string, unknown>[]) ?? []).map((r) => {
    const d = parse(r.details);
    const fromSide: ChatSide = String(r.owner_id) === String(d.from) ? (String(d.side) === 'tenant' ? 'tenant' : 'owner') : 'owner';
    const seen = parse(d.seen);
    return {
      rowId: String(r.id),
      from: String(d.from || ''),
      fromSide,
      text: String(d.text || ''),
      at: String(d.at || r.created_at),
      seen: fromSide === 'owner' ? seen.owner === true : seen.tenant === true,
    };
  });
}

/** Insert one chat message. Returns row id or null. */
export async function chatInsert(
  ownerId: string,
  tenantId: string,
  fromUserId: string,
  fromSide: ChatSide,
  text: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from('activity_log')
    .insert({
      owner_id: fromUserId, // author (audit)
      pg_id: null,
      action: 'OWNER_CHAT',
      entity_type: 'OWNER_CHAT',
      entity_id: conversationKey(ownerId, tenantId),
      details: JSON.stringify({
        from: fromUserId,
        side: fromSide,
        text: text.slice(0, 2000),
        at: new Date().toISOString(),
        seen: { owner: fromSide === 'owner', tenant: fromSide === 'tenant' },
      }),
    })
    .select('id')
    .single();
  if (error) {
    console.error('chatInsert failed:', error.message);
    return null;
  }
  return (data?.id as string) || null;
}

/** Mark the READER's counterpart messages as seen. Returns count updated. */
export async function chatMarkSeen(entityId: string, readerSide: ChatSide): Promise<number> {
  const messages = await chatFetch(entityId, 300);
  const unseen = messages.filter((m) => !m.seen && m.fromSide !== readerSide);
  let updated = 0;
  for (const m of unseen) {
    const { data } = await supabase
      .from('activity_log')
      .select('details')
      .eq('id', m.rowId)
      .single();
    if (!data) continue;
    const d = parse(data.details);
    const seen = parse(d.seen);
    const next = {
      ...d,
      seen: { ...seen, [readerSide]: true } as Record<string, unknown>,
    };
    const { error } = await supabase
      .from('activity_log')
      .update({ details: JSON.stringify(next) })
      .eq('id', m.rowId);
    if (!error) updated++;
  }
  return updated;
}

/** Last message + unread count for one conversation (reader = fromSide). */
export async function chatSummary(
  entityId: string,
  readerSide: ChatSide
): Promise<{ lastText: string; lastAt: string; unread: number }> {
  const messages = await chatFetch(entityId, 100);
  const last = messages[messages.length - 1];
  const unread = messages.filter((m) => !m.seen && m.fromSide !== readerSide).length;
  return {
    lastText: last?.text || '',
    lastAt: last?.at || '',
    unread,
  };
}
