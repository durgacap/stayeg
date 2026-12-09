/**
 * Complaint SLA engine — shared by the API and the UI so owners and the
 * dashboard always agree on what "overdue" means.
 *
 * Every complaint gets a resolution deadline derived from its priority.
 * A complaint that is still OPEN / IN_PROGRESS past its deadline is
 * "breached"; past 2x the deadline it is "escalated" (needs the owner).
 */

export const SLA_HOURS: Record<string, number> = {
  URGENT: 4,
  HIGH: 24,
  MEDIUM: 48,
  LOW: 72,
};

export const DEFAULT_SLA_HOURS = SLA_HOURS.MEDIUM;

export interface SlaInfo {
  /** Resolution deadline (ISO string) */
  dueAt: string;
  /** Hours allowed by the priority tier */
  slaHours: number;
  /** True when the complaint is still open and past its deadline */
  breached: boolean;
  /** True when open past 2x the deadline — hard escalation */
  escalated: boolean;
  /** Hours left (positive) or hours overdue (negative), rounded to 1 decimal */
  remainingHours: number;
  /** Human label for badges: "4h left" / "2d overdue" */
  label: string;
}

const HOUR_MS = 3600 * 1000;

function humanHours(hours: number): string {
  const abs = Math.abs(hours);
  if (abs < 1) return `${Math.max(1, Math.round(abs * 60))}m`;
  if (abs < 48) return `${Math.round(abs)}h`;
  return `${Math.round(abs / 24)}d`;
}

export function computeSla(
  complaint: { createdAt?: string; created_at?: string; priority?: string; status?: string },
  now: Date = new Date()
): SlaInfo {
  const createdRaw = complaint.createdAt || complaint.created_at || '';
  const created = new Date(createdRaw);
  const slaHours = SLA_HOURS[String(complaint.priority || '').toUpperCase()] || DEFAULT_SLA_HOURS;
  const isOpen = complaint.status === 'OPEN' || complaint.status === 'IN_PROGRESS';

  const dueMs = created.getTime() + slaHours * HOUR_MS;
  const nowMs = now.getTime();
  const diffHours = Number(((dueMs - nowMs) / HOUR_MS).toFixed(1));

  const breached = isOpen && diffHours < 0;
  const escalated = isOpen && diffHours < -slaHours; // past 2x deadline

  let label: string;
  if (!isOpen) label = 'Closed';
  else if (escalated) label = `Escalated · ${humanHours(diffHours)} overdue`;
  else if (breached) label = `${humanHours(diffHours)} overdue`;
  else label = `${humanHours(diffHours)} left`;

  return {
    dueAt: new Date(dueMs).toISOString(),
    slaHours,
    breached,
    escalated,
    remainingHours: diffHours,
    label,
  };
}

/** Severity rank for sorting open complaints: breached first, then closest to deadline. */
export function slaSeverity(s: SlaInfo): number {
  if (s.escalated) return 3;
  if (s.breached) return 2;
  if (s.remainingHours < 12) return 1;
  return 0;
}
