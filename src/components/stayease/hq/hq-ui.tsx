'use client';

/**
 * BizMeals Company OS — shared HQ UI primitives.
 * Small, opinionated building blocks so every module looks and behaves the
 * same: status chips, stat cards, config-driven forms, and a responsive
 * table/cards list. Kept dependency-light on purpose.
 */

import { useState } from 'react';
import { Pencil, Trash2, Plus, Search, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

// ── Types ────────────────────────────────────────────────────────────────

export interface HqFieldDef {
  name: string;
  label: string;
  type: 'text' | 'tel' | 'email' | 'number' | 'date' | 'month' | 'textarea' | 'select';
  options?: string[];
  required?: boolean;
  /** Resolve options at render time (e.g. staff names, employee names). */
  optionsFrom?: 'staff' | 'employees' | 'projects';
  placeholder?: string;
  /** Hide in the add/edit dialog but still editable? default shown */
  hideInForm?: boolean;
  /** Column width hint for desktop tables */
  className?: string;
}

export interface HqRecord {
  rowId: string;
  entityId?: string;
  fields: Record<string, unknown>;
  createdAt: string;
}

// ── Status colour system ─────────────────────────────────────────────────

const GREEN = 'bg-emerald-100 text-emerald-700 border-emerald-200';
const AMBER = 'bg-amber-100 text-amber-800 border-amber-200';
const RED = 'bg-red-100 text-red-700 border-red-200';
const TEAL = 'bg-teal-100 text-teal-800 border-teal-200';
const SKY = 'bg-sky-100 text-sky-800 border-sky-200';
const GRAY = 'bg-muted text-muted-foreground border-border';

const STATUS_COLORS: Record<string, string> = {
  // lifecycle
  ACTIVE: GREEN, LIVE: GREEN, CONFIRMED: GREEN, PAID: GREEN, DONE: GREEN,
  WON: GREEN, RESOLVED: GREEN, APPROVED: GREEN, COMPLETED: GREEN,
  // attention
  PENDING: AMBER, 'IN PROGRESS': AMBER, IN_PROGRESS: AMBER, REVIEW: AMBER,
  CONTACTED: AMBER, 'NOTICE PERIOD': AMBER, 'ON HOLD': AMBER, PAUSED: AMBER,
  PLANNED: AMBER, RUNNING: AMBER, 'VISIT SCHEDULED': AMBER, NEGOTIATING: AMBER,
  MEDIUM: AMBER, HIGH: AMBER,
  // negative
  LOST: RED, EXITED: RED, OVERDUE: RED, URGENT: RED, CHURNED: RED,
  CANCELLED: RED, REJECTED: RED, BLACKLISTED: RED, OPEN: RED,
  // fresh / neutral
  NEW: TEAL, PROSPECT: TEAL, 'TO DO': TEAL,
  // informational
  DOCSPENDING: SKY, 'LISTING CREATED': SKY, 'PHOTOS PENDING': SKY,
  VERIFICATION: SKY, 'ONE-TIME': SKY,
};

export function statusColor(status: string): string {
  const key = String(status || '').trim().toUpperCase();
  return STATUS_COLORS[key] || GRAY;
}

export function StatusBadge({ value }: { value: unknown }) {
  const text = String(value || '—');
  if (!value) return <Badge variant="outline" className={GRAY}>—</Badge>;
  return <Badge variant="outline" className={`${statusColor(text)} border font-medium whitespace-nowrap`}>{text}</Badge>;
}

// ── Stat card ────────────────────────────────────────────────────────────

export function StatCard({ label, value, tone = 'teal', sub }: { label: string; value: number | string; tone?: 'teal' | 'amber' | 'red' | 'green' | 'sky'; sub?: string }) {
  const tones: Record<string, string> = {
    teal: 'from-brand-deep to-brand-teal',
    amber: 'from-amber-500 to-orange-500',
    red: 'from-red-500 to-rose-500',
    green: 'from-emerald-500 to-green-600',
    sky: 'from-teal-500 to-cyan-500',
  };
  return (
    <div className="rounded-xl border border-border bg-card p-4 relative overflow-hidden">
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${tones[tone]}`} />
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold text-foreground mt-1">{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  );
}

// ── Config-driven record form ────────────────────────────────────────────

export function RecordDialog({
  open, onOpenChange, title, fields, initial, onSubmit, submitting,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  fields: HqFieldDef[];
  initial?: Record<string, unknown> | null;
  onSubmit: (values: Record<string, unknown>) => void;
  submitting?: boolean;
}) {
  const [values, setValues] = useState<Record<string, unknown>>({});

  // Reset the draft whenever the dialog target changes
  const [trackedKey, setTrackedKey] = useState('');
  const dialogKey = `${title}|${JSON.stringify(initial || {})}`;
  if (open && trackedKey !== dialogKey) {
    setTrackedKey(dialogKey);
    const seed: Record<string, unknown> = {};
    for (const f of fields) seed[f.name] = initial?.[f.name] ?? '';
    setValues(seed);
  }

  const setField = (name: string, v: unknown) => setValues((p) => ({ ...p, [name]: v }));

  const submit = () => {
    const payload: Record<string, unknown> = {};
    let missing: string | null = null;
    for (const f of fields) {
      const v = values[f.name];
      if (f.required && (v === undefined || String(v).trim() === '')) {
        missing = missing || f.label;
      }
      payload[f.name] = v === '' ? '' : v;
    }
    if (missing) return; // button is disabled anyway; belt & braces
    onSubmit(payload);
  };

  const canSubmit = fields.filter((f) => f.required).every((f) => String(values[f.name] ?? '').trim() !== '');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
          {fields.map((f) => (
            <div key={f.name} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
              <Label className="text-xs text-muted-foreground">
                {f.label}{f.required && <span className="text-red-500"> *</span>}
              </Label>
              {f.type === 'textarea' ? (
                <Textarea
                  value={String(values[f.name] ?? '')}
                  onChange={(e) => setField(f.name, e.target.value)}
                  placeholder={f.placeholder}
                  className="mt-1 min-h-[70px]"
                />
              ) : f.type === 'select' ? (
                <Select value={String(values[f.name] ?? '')} onValueChange={(v) => setField(f.name, v)}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder={`Select ${f.label.toLowerCase()}`} /></SelectTrigger>
                  <SelectContent>
                    {(f.options || []).map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  type={f.type === 'tel' ? 'tel' : f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'month' ? 'month' : 'text'}
                  inputMode={f.type === 'tel' ? 'tel' : undefined}
                  value={String(values[f.name] ?? '')}
                  onChange={(e) => setField(f.name, e.target.value)}
                  placeholder={f.placeholder}
                  className="mt-1"
                />
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-2 pt-1">
          <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            className="flex-1 bg-gradient-to-r from-brand-deep to-brand-teal text-white"
            disabled={!canSubmit || submitting}
            onClick={submit}
          >
            {submitting && <Loader2 className="size-4 mr-1 animate-spin" />}
            {initial ? 'Save changes' : 'Add record'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Desktop table row + mobile card ──────────────────────────────────────

export function RecordList({
  columns, records, onEdit, onDelete,
}: {
  columns: HqFieldDef[];
  records: HqRecord[];
  onEdit: (r: HqRecord) => void;
  onDelete: (r: HqRecord) => void;
}) {
  if (records.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="text-sm font-medium text-foreground">Nothing here yet</p>
          <p className="text-xs text-muted-foreground mt-1">Use the <span className="inline-flex items-center gap-1 font-medium">Add<Plus className="size-3" /></span> button to create the first record.</p>
        </CardContent>
      </Card>
    );
  }

  const renderCell = (r: HqRecord, col: HqFieldDef) => {
    const v = r.fields[col.name];
    const isStatus = /status|stage|priority/i.test(col.name);
    if (isStatus) return <StatusBadge value={v} />;
    if (v === undefined || v === null || String(v) === '') return <span className="text-muted-foreground">—</span>;
    return <span className="text-foreground">{String(v)}</span>;
  };

  return (
    <>
      {/* Desktop table */}
      <div className="hidden md:block rounded-xl border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                {columns.map((c) => (
                  <th key={c.name} className={`text-left font-medium text-muted-foreground px-4 py-2.5 whitespace-nowrap ${c.className || ''}`}>{c.label}</th>
                ))}
                <th className="w-24" />
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.rowId} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                  {columns.map((c) => (
                    <td key={c.name} className={`px-4 py-3 align-middle ${c.className || ''}`}>
                      <div className="max-w-[240px] truncate" title={String(r.fields[c.name] ?? '')}>
                        {renderCell(r, c)}
                      </div>
                    </td>
                  ))}
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="size-8" onClick={() => onEdit(r)} aria-label="Edit record">
                        <Pencil className="size-3.5 text-muted-foreground" />
                      </Button>
                      <Button variant="ghost" size="icon" className="size-8" onClick={() => onDelete(r)} aria-label="Delete record">
                        <Trash2 className="size-3.5 text-red-500" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile cards */}
      <div className="md:hidden space-y-3">
        {records.map((r) => (
          <Card key={r.rowId}>
            <CardContent className="p-4 space-y-2">
              {columns.map((c) => (
                <div key={c.name} className="flex items-start justify-between gap-3">
                  <span className="text-xs text-muted-foreground shrink-0 pt-0.5">{c.label}</span>
                  <div className="text-right text-sm font-medium min-w-0">{renderCell(r, c)}</div>
                </div>
              ))}
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="outline" size="sm" className="h-8" onClick={() => onEdit(r)}>
                  <Pencil className="size-3.5 mr-1" /> Edit
                </Button>
                <Button variant="outline" size="sm" className="h-8 text-red-600 border-red-200" onClick={() => onDelete(r)}>
                  <Trash2 className="size-3.5 mr-1" /> Delete
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}

// ── Toolbar (search + filters) ───────────────────────────────────────────

export function ModuleToolbar({
  search, onSearch, filters, filterValues, onFilter, onAdd, addLabel,
}: {
  search: string;
  onSearch: (v: string) => void;
  filters: HqFieldDef[];
  filterValues: Record<string, string>;
  onFilter: (name: string, v: string) => void;
  onAdd: () => void;
  addLabel: string;
}) {
  return (
    <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
      <div className="relative flex-1 min-w-0">
        <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
        <Input value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Search..." className="pl-9" />
      </div>
      {filters.map((f) => (
        <Select key={f.name} value={filterValues[f.name] || 'all'} onValueChange={(v) => onFilter(f.name, v)}>
          <SelectTrigger className="w-full sm:w-44 shrink-0"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All {f.label.toLowerCase()}</SelectItem>
            {(f.options || []).map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
          </SelectContent>
        </Select>
      ))}
      <Button onClick={onAdd} className="shrink-0 bg-gradient-to-r from-brand-deep to-brand-teal text-white">
        <Plus className="size-4 mr-1" /> {addLabel}
      </Button>
    </div>
  );
}
