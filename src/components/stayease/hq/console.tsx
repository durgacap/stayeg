'use client';

/**
 * BizMeals Management Solution Pvt Ltd — Company OS (internal HQ console).
 *
 * The single place the StayEg team runs the company: CRM pipeline, clients,
 * projects & tasks, PG owner onboarding, the real tenant support desk,
 * marketing (social/WhatsApp/communities), HR, payroll, vendors, staff login
 * management and the founder Playbook. Designed so a first-time operator can
 * run a real software company without any prior experience: every module is a
 * simple list + add form, the Playbook explains the workflow, and the
 * dashboard tells you what needs attention TODAY.
 *
 * Access: role ADMIN (founder/leads — full access incl. Accounts) and STAFF
 * (company workspace without account administration). Data is shared — this
 * is the company's single source of truth.
 */

import { useState, useMemo, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard, BookOpen, Users, Handshake, FolderKanban, ListChecks,
  DoorOpen, LifeBuoy, Megaphone, ContactRound, Wallet, Truck, ShieldCheck,
  Plus, RefreshCw, Loader2, CalendarClock, KeyRound, UserPlus, Building2,
  AlertTriangle, TrendingUp, CircleCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { HQ_MODULES, PLAYBOOK, DEPARTMENTS, type HqModuleConfig } from './modules';
import {
  StatCard, StatusBadge, RecordDialog, RecordList, ModuleToolbar,
  type HqRecord, type HqFieldDef,
} from './hq-ui';

// ── Section registry ─────────────────────────────────────────────────────

type SectionKey =
  | 'overview' | 'playbook'
  | 'leads' | 'clients' | 'projects' | 'tasks' | 'onboarding'
  | 'tickets' | 'campaigns' | 'employees' | 'payroll' | 'vendors'
  | 'accounts';

const SECTIONS: { key: SectionKey; label: string; icon: typeof LayoutDashboard; adminOnly?: boolean }[] = [
  { key: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'playbook', label: 'Playbook', icon: BookOpen },
  { key: 'leads', label: 'CRM Leads', icon: TrendingUp },
  { key: 'clients', label: 'Clients', icon: Handshake },
  { key: 'projects', label: 'Projects', icon: FolderKanban },
  { key: 'tasks', label: 'Tasks', icon: ListChecks },
  { key: 'onboarding', label: 'PG Onboarding', icon: DoorOpen },
  { key: 'tickets', label: 'Support Desk', icon: LifeBuoy },
  { key: 'campaigns', label: 'Marketing', icon: Megaphone },
  { key: 'employees', label: 'HR Team', icon: ContactRound },
  { key: 'payroll', label: 'Payroll', icon: Wallet },
  { key: 'vendors', label: 'Vendors', icon: Truck },
  { key: 'accounts', label: 'Staff Accounts', icon: ShieldCheck, adminOnly: true },
];

const SECTION_TITLES: Record<SectionKey, { title: string; subtitle: string }> = {
  overview: { title: 'Company Dashboard', subtitle: 'BizMeals Management Solution Pvt Ltd — what needs attention today' },
  playbook: { title: 'Founder Playbook', subtitle: 'How a real software company is run — the BizMeals way' },
  leads: { title: 'CRM — Leads & Enquiries', subtitle: 'Every enquiry in one pipeline' },
  clients: { title: 'Clients', subtitle: 'Client accounts and contracts' },
  projects: { title: 'Projects', subtitle: 'All company workstreams' },
  tasks: { title: 'Tasks', subtitle: 'One shared task board' },
  onboarding: { title: 'PG Owner Onboarding', subtitle: 'From enquiry to a live PG' },
  tickets: { title: 'Support Desk', subtitle: 'Real tenant complaints across all PGs' },
  campaigns: { title: 'Marketing', subtitle: 'Campaigns, social, WhatsApp, communities' },
  employees: { title: 'HR — Team', subtitle: 'Team directory' },
  payroll: { title: 'Payroll', subtitle: 'Monthly salary register' },
  vendors: { title: 'Vendors', subtitle: 'Who BizMeals buys from' },
  accounts: { title: 'Staff Accounts', subtitle: "Create and manage your team's login accounts" },
};

// ── API helpers ──────────────────────────────────────────────────────────

async function hqFetchRecords(module: string): Promise<HqRecord[]> {
  const res = await authFetch(`/api/hq/records?module=${module}`);
  if (!res.ok) throw new Error('Failed to load');
  const json = await res.json();
  return json?.success ? (json.data as HqRecord[]) : [];
}

async function hqSave(module: string, fields: Record<string, unknown>, rowId?: string): Promise<boolean> {
  const res = await authFetch('/api/hq/records', {
    method: rowId ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(rowId ? { rowId, patch: fields } : { module, fields }),
  });
  return res.ok;
}

// ── Root console ─────────────────────────────────────────────────────────

export default function HQConsole() {
  const { currentUser, showToast } = useAppStore();
  const [section, setSection] = useState<SectionKey>('overview');

  // Shared lookups: staff names + employee names + project names feed the
  // select fields across modules.
  const { data: accounts } = useQuery({
    queryKey: ['hq-accounts'],
    queryFn: async () => {
      const res = await authFetch('/api/hq/accounts');
      if (!res.ok) throw new Error('Failed');
      const json = await res.json();
      return json?.success ? (json.data as AccountRow[]) : [];
    },
  });

  // Access tier: the accounts API returns each login's hqTier from its linked
  // HR row. Company-logins created BEFORE the tier system (the founder's own
  // admin accounts) have no HR row — they keep full access via users.role.
  const selfAccount = (accounts || []).find(
    (a) => String(a.email || '').toLowerCase() === String(currentUser?.email || '').toLowerCase()
  );
  const isAdmin = selfAccount ? selfAccount.hqTier === 'ADMIN' : currentUser?.role === 'ADMIN';

  const { data: employees } = useQuery({ queryKey: ['hq-records-employees'], queryFn: () => hqFetchRecords('employees') });
  const { data: projects } = useQuery({ queryKey: ['hq-records-projects'], queryFn: () => hqFetchRecords('projects') });

  const staffNames = useMemo(
    () => Array.from(new Set((accounts || []).map((a) => a.name).filter(Boolean))).sort(),
    [accounts]
  );
  const employeeNames = useMemo(
    () => Array.from(new Set((employees || []).map((e) => String(e.fields.name || '')))).filter(Boolean).sort(),
    [employees]
  );
  const projectNames = useMemo(
    () => Array.from(new Set((projects || []).map((p) => String(p.fields.name || '')))).filter(Boolean).sort(),
    [projects]
  );
  const lookup: Record<string, string[]> = { staff: staffNames, employees: employeeNames, projects: projectNames };

  const resolveFields = useCallback(
    (config: HqModuleConfig): { fields: HqFieldDef[]; filters: HqFieldDef[]; columns: HqFieldDef[] } => {
      const fill = (f: HqFieldDef): HqFieldDef =>
        f.optionsFrom && (!f.options || f.options.length === 0)
          ? { ...f, options: lookup[f.optionsFrom] || [] }
          : f;
      return {
        fields: config.fields.map(fill),
        filters: config.filters.map((n) => fill(config.fields.find((f) => f.name === n)!)).filter(Boolean),
        columns: config.columns.map((n) => config.fields.find((f) => f.name === n)!).filter(Boolean),
      };
    },
    [lookup]
  );

  const visibleSections = SECTIONS.filter((s) => !s.adminOnly || isAdmin);

  return (
    <div className="min-h-[80vh] bg-gradient-to-b from-muted/30 to-transparent">
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-5 space-y-5">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-xl bg-gradient-to-br from-brand-deep to-brand-teal flex items-center justify-center shrink-0">
              <Building2 className="size-5 text-white" />
            </div>
            <div>
              <h2 className="text-xl md:text-2xl font-bold text-foreground">BizMeals Company OS</h2>
              <p className="text-xs md:text-sm text-muted-foreground">StayEg HQ — run the whole company from one place</p>
            </div>
          </div>
          <Badge variant="outline" className="w-fit border-brand-teal/40 text-brand-teal bg-brand-teal/5 font-medium">
            {isAdmin ? 'Admin access' : 'Staff access'}
          </Badge>
        </div>

        {/* Section nav — chips on mobile, rail on desktop */}
        <nav aria-label="Company OS sections" className="md:hidden -mx-4 px-4 flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'thin' }}>
          {visibleSections.map((s) => (
            <button
              key={s.key}
              onClick={() => setSection(s.key)}
              className={`flex items-center gap-1.5 whitespace-nowrap px-3 py-2 rounded-full text-xs font-medium border transition-colors ${
                section === s.key ? 'bg-brand-teal text-white border-brand-teal' : 'bg-card text-muted-foreground border-border'
              }`}
            >
              <s.icon className="size-3.5" /> {s.label}
            </button>
          ))}
        </nav>

        <div className="flex gap-6">
          {/* Desktop rail */}
          <aside className="hidden md:block w-52 shrink-0">
            <div className="sticky top-4 space-y-1 rounded-xl border border-border bg-card p-2">
              {visibleSections.map((s) => (
                <button
                  key={s.key}
                  onClick={() => setSection(s.key)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                    section === s.key ? 'bg-brand-teal/10 text-brand-teal' : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                  }`}
                >
                  <s.icon className="size-4 shrink-0" /> {s.label}
                </button>
              ))}
            </div>
          </aside>

          {/* Section body */}
          <main className="flex-1 min-w-0 space-y-5" aria-label={SECTION_TITLES[section].title}>
            <div>
              <h2 className="text-lg font-bold text-foreground">{SECTION_TITLES[section].title}</h2>
              <p className="text-sm text-muted-foreground">{SECTION_TITLES[section].subtitle}</p>
            </div>

            {section === 'overview' && <Overview staffNames={staffNames} onGoSection={setSection} />}
            {section === 'playbook' && <PlaybookView />}
            {section === 'tickets' && <TicketsView staffNames={staffNames} showToast={showToast} />}
            {section === 'accounts' && isAdmin && <AccountsView showToast={showToast} isAdmin={isAdmin} />}
            {HQ_MODULES.some((m) => m.key === section) && (() => {
              const config = HQ_MODULES.find((m) => m.key === section)!;
              const resolved = resolveFields(config);
              return (
                <RecordModule
                  key={config.key}
                  config={config}
                  fields={resolved.fields}
                  filters={resolved.filters}
                  columns={resolved.columns}
                  showToast={showToast}
                />
              );
            })()}
          </main>
        </div>
      </div>
    </div>
  );
}

// ── Generic module (list + add/edit + delete) ────────────────────────────

function RecordModule({
  config, fields, filters, columns, showToast,
}: {
  config: HqModuleConfig;
  fields: HqFieldDef[];
  filters: HqFieldDef[];
  columns: HqFieldDef[];
  showToast: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const queryKey = ['hq-records', config.key];
  const { data: records, isLoading, isError, refetch, isFetching } = useQuery({ queryKey, queryFn: () => hqFetchRecords(config.key) });

  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<HqRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const list = useMemo(() => {
    let rows = records || [];
    for (const f of filters) {
      const v = filterValues[f.name];
      if (v && v !== 'all') rows = rows.filter((r) => String(r.fields[f.name] || '') === v);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      rows = rows.filter((r) => columns.some((c) => String(r.fields[c.name] || '').toLowerCase().includes(q)));
    }
    return rows;
  }, [records, filters, filterValues, search, columns]);

  // Status chips for quick counts
  const statusField = config.fields.find((f) => /stage|status|priority/i.test(f.name));
  const statusCounts = useMemo(() => {
    if (!statusField?.options) return [];
    return statusField.options.map((o) => ({
      label: o,
      count: (records || []).filter((r) => String(r.fields[statusField.name] || '') === o).length,
    }));
  }, [records, statusField]);

  const save = async (values: Record<string, unknown>) => {
    setSaving(true);
    const ok = await hqSave(config.key, values, editing?.rowId);
    setSaving(false);
    if (ok) {
      queryClient.invalidateQueries({ queryKey });
      showToast(editing ? 'Record updated' : 'Record added');
      setDialogOpen(false);
      setEditing(null);
    } else {
      showToast('Could not save — please try again');
    }
  };

  const remove = async (r: HqRecord) => {
    if (!window.confirm('Delete this record? This cannot be undone.')) return;
    const res = await authFetch(`/api/hq/records?rowId=${encodeURIComponent(r.rowId)}`, { method: 'DELETE' });
    if (res.ok) {
      queryClient.invalidateQueries({ queryKey });
      showToast('Record deleted');
    } else {
      showToast('Could not delete — please try again');
    }
  };

  return (
    <div className="space-y-4">
      <ModuleToolbar
        search={search}
        onSearch={setSearch}
        filters={filters}
        filterValues={filterValues}
        onFilter={(name, v) => setFilterValues((p) => ({ ...p, [name]: v }))}
        onAdd={() => { setEditing(null); setDialogOpen(true); }}
        addLabel={config.addLabel}
      />

      {statusCounts.length > 0 && (records || []).length > 0 && (
        <div className="flex flex-wrap gap-2">
          {statusCounts.filter((s) => s.count > 0).map((s) => (
            <Badge key={s.label} variant="outline" className="gap-1.5 border-border">
              <span className="font-semibold">{s.count}</span>
              <span className="text-muted-foreground">{s.label}</span>
            </Badge>
          ))}
        </div>
      )}

      {isLoading ? (
        <Card><CardContent className="py-14 flex items-center justify-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></CardContent></Card>
      ) : isError ? (
        <Card>
          <CardContent className="py-10 text-center">
            <AlertTriangle className="size-8 text-red-500 mx-auto mb-2" />
            <p className="text-sm font-medium">Could not load records</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}><RefreshCw className="size-3.5 mr-1" /> Retry</Button>
          </CardContent>
        </Card>
      ) : (
        <RecordList
          columns={columns}
          records={list}
          onEdit={(r) => { setEditing(r); setDialogOpen(true); }}
          onDelete={remove}
        />
      )}
      {isFetching && !isLoading && <p className="text-[11px] text-muted-foreground text-center">Refreshing…</p>}

      <RecordDialog
        open={dialogOpen}
        onOpenChange={(v) => { setDialogOpen(v); if (!v) setEditing(null); }}
        title={editing ? `Edit — ${config.title}` : `${config.addLabel}`}
        fields={fields}
        initial={editing?.fields || null}
        onSubmit={save}
        submitting={saving}
      />
    </div>
  );
}

// ── Overview dashboard ───────────────────────────────────────────────────

function Overview({ staffNames, onGoSection }: { staffNames: string[]; onGoSection: (s: SectionKey) => void }) {
  const leadsQ = useQuery({ queryKey: ['hq-records-leads'], queryFn: () => hqFetchRecords('leads') });
  const tasksQ = useQuery({ queryKey: ['hq-records-tasks'], queryFn: () => hqFetchRecords('tasks') });
  const projectsQ = useQuery({ queryKey: ['hq-records-projects'], queryFn: () => hqFetchRecords('projects') });
  const employeesQ = useQuery({ queryKey: ['hq-records-employees'], queryFn: () => hqFetchRecords('employees') });
  const campaignsQ = useQuery({ queryKey: ['hq-records-campaigns'], queryFn: () => hqFetchRecords('campaigns') });
  const onboardingQ = useQuery({ queryKey: ['hq-records-onboarding'], queryFn: () => hqFetchRecords('onboarding') });
  const payrollQ = useQuery({ queryKey: ['hq-records-payroll'], queryFn: () => hqFetchRecords('payroll') });
  const ticketsQ = useQuery({
    queryKey: ['hq-tickets'],
    queryFn: async () => {
      const res = await authFetch('/api/hq/tickets');
      if (!res.ok) throw new Error('Failed');
      const json = await res.json();
      return json?.success ? (json.data as { tickets: TicketRow[]; stats: { open: number; unassigned: number; total: number } }) : null;
    },
  });

  const today = new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);

  const leads = leadsQ.data || [];
  const tasks = tasksQ.data || [];
  const employees = employeesQ.data || [];
  const payroll = payrollQ.data || [];
  const openLeads = leads.filter((l) => !['Won', 'Lost'].includes(String(l.fields.stage || '')));
  const wonThisMonth = leads.filter((l) => String(l.fields.stage) === 'Won' && String(l.createdAt || '').slice(0, 7) === month);
  const dueFollowUps = openLeads
    .filter((l) => l.fields.followUpDate && String(l.fields.followUpDate) <= today)
    .sort((a, b) => String(a.fields.followUpDate).localeCompare(String(b.fields.followUpDate)));
  const openTasks = tasks.filter((t) => String(t.fields.status) !== 'Done');
  const dueTasks = openTasks
    .filter((t) => t.fields.dueDate && String(t.fields.dueDate) <= today)
    .sort((a, b) => String(a.fields.dueDate).localeCompare(String(b.fields.dueDate)));
  const activeProjects = (projectsQ.data || []).filter((p) => String(p.fields.status) === 'Active');
  const activeTeam = employees.filter((e) => String(e.fields.status) === 'Active');
  const pendingPayroll = payroll.filter((p) => String(p.fields.status) === 'Pending');
  const runningCampaigns = (campaignsQ.data || []).filter((c) => String(c.fields.status) === 'Running');
  const onboardingActive = (onboardingQ.data || []).filter((o) => String(o.fields.stage) !== 'Live');
  const tickets = ticketsQ.data?.tickets || [];
  const openTickets = tickets.filter((t) => t.status !== 'RESOLVED');

  if (leadsQ.isLoading || tasksQ.isLoading || ticketsQ.isLoading) {
    return <Card><CardContent className="py-16 flex items-center justify-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></CardContent></Card>;
  }

  const hasAnyData = leads.length + tasks.length + employees.length > 0;

  return (
    <div className="space-y-5">
      {/* Stat grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Open leads" value={openLeads.length} tone="teal" sub={`${wonThisMonth.length} won this month`} />
        <StatCard label="Tasks due today" value={dueTasks.length} tone="amber" sub={`${openTasks.length} open total`} />
        <StatCard label="Open tickets" value={openTickets.length} tone={openTickets.length > 0 ? 'red' : 'green'} sub={`${ticketsQ.data?.stats.unassigned ?? 0} unassigned`} />
        <StatCard label="Active team" value={activeTeam.length} tone="green" sub={`${pendingPayroll.length} payroll pending`} />
        <StatCard label="Active projects" value={activeProjects.length} tone="sky" />
        <StatCard label="Running campaigns" value={runningCampaigns.length} tone="teal" />
        <StatCard label="PG onboarding in progress" value={onboardingActive.length} tone="amber" />
        <StatCard label="Follow-ups due" value={dueFollowUps.length} tone={dueFollowUps.length > 0 ? 'amber' : 'green'} sub="CRM hygiene" />
      </div>

      {!hasAnyData && (
        <Card className="border-brand-teal/30 bg-brand-teal/5">
          <CardContent className="p-5">
            <p className="font-semibold text-foreground">Welcome to your Company OS</p>
            <p className="text-sm text-muted-foreground mt-1">
              Start simple: 1) read the Playbook once, 2) create your team accounts under Staff Accounts, 3) add your first leads in CRM. The dashboard will start showing what needs attention today.
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              <Button size="sm" variant="outline" onClick={() => onGoSection('playbook')}><BookOpen className="size-3.5 mr-1" /> Read Playbook</Button>
              {staffNames.length === 0 && <Button size="sm" variant="outline" onClick={() => onGoSection('accounts')}><UserPlus className="size-3.5 mr-1" /> Create staff account</Button>}
              <Button size="sm" className="bg-gradient-to-r from-brand-deep to-brand-teal text-white" onClick={() => onGoSection('leads')}><TrendingUp className="size-3.5 mr-1" /> Add first lead</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Today panel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AttentionCard
          title={`Tasks due today (${dueTasks.length})`}
          icon={<CalendarClock className="size-4 text-amber-600" />}
          emptyText="No overdue tasks — the board is clean."
          rows={dueTasks.slice(0, 6).map((t) => ({
            key: t.rowId,
            main: String(t.fields.title || 'Untitled task'),
            meta: `${t.fields.assignee || 'Unassigned'} · due ${t.fields.dueDate}`,
            badge: <StatusBadge value={t.fields.priority} />,
            onClick: () => onGoSection('tasks'),
          }))}
        />
        <AttentionCard
          title={`Leads to follow up (${dueFollowUps.length})`}
          icon={<TrendingUp className="size-4 text-brand-teal" />}
          emptyText="All follow-ups are scheduled in the future — great CRM hygiene."
          rows={dueFollowUps.slice(0, 6).map((l) => ({
            key: l.rowId,
            main: String(l.fields.name || 'Unnamed lead'),
            meta: `${l.fields.type || ''} · ${l.fields.phone || 'no phone'} · follow-up ${l.fields.followUpDate}`,
            badge: <StatusBadge value={l.fields.stage} />,
            onClick: () => onGoSection('leads'),
          }))}
        />
        <AttentionCard
          title={`Tickets needing an owner (${openTickets.filter((t) => !t.assignee).length})`}
          icon={<LifeBuoy className="size-4 text-red-500" />}
          emptyText="Every open ticket has an owner."
          rows={openTickets.filter((t) => !t.assignee).slice(0, 5).map((t) => ({
            key: t.id,
            main: String(t.title || 'Complaint'),
            meta: `${t.pgName} · ${t.tenantName}`,
            badge: <StatusBadge value={t.priority} />,
            onClick: () => onGoSection('tickets'),
          }))}
        />
        <AttentionCard
          title={`Onboarding pipeline (${onboardingActive.length})`}
          icon={<DoorOpen className="size-4 text-sky-600" />}
          emptyText="No PG owners waiting in onboarding."
          rows={onboardingActive.slice(0, 5).map((o) => ({
            key: o.rowId,
            main: String(o.fields.pgName || o.fields.ownerName || 'PG'),
            meta: `${o.fields.assignedTo || 'Unassigned'} · target ${o.fields.targetDate || '—'}`,
            badge: <StatusBadge value={o.fields.stage} />,
            onClick: () => onGoSection('onboarding'),
          }))}
        />
      </div>
    </div>
  );
}

function AttentionCard({ title, icon, rows, emptyText }: {
  title: string;
  icon: React.ReactNode;
  emptyText: string;
  rows: { key: string; main: string; meta: string; badge?: React.ReactNode; onClick: () => void }[];
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-2 mb-3">
          {icon}
          <p className="text-sm font-semibold text-foreground">{title}</p>
        </div>
        {rows.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
            <CircleCheck className="size-4 text-emerald-500" /> {emptyText}
          </div>
        ) : (
          <div className="space-y-2">
            {rows.map((r) => (
              <button key={r.key} onClick={r.onClick} className="w-full flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-left hover:bg-muted/50 transition-colors">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{r.main}</p>
                  <p className="text-xs text-muted-foreground truncate">{r.meta}</p>
                </div>
                {r.badge}
              </button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── Playbook ─────────────────────────────────────────────────────────────

function PlaybookView() {
  return (
    <div className="space-y-4">
      {PLAYBOOK.map((section) => (
        <Card key={section.title}>
          <CardContent className="p-5">
            <h3 className="font-bold text-foreground">{section.title}</h3>
            <p className="text-sm text-muted-foreground mt-1">{section.intro}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
              {section.points.map((p) => (
                <div key={p.head} className="rounded-xl border border-border bg-muted/30 p-4">
                  <p className="text-sm font-semibold text-brand-teal">{p.head}</p>
                  <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{p.body}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ── Support desk (real tenant complaints) ────────────────────────────────

interface TicketRow {
  id: string;
  title?: string;
  description?: string;
  category?: string;
  priority?: string;
  status?: string;
  created_at?: string;
  pgName?: string;
  tenantName?: string;
  tenantPhone?: string;
  assignee?: string;
  hqNote?: string;
}

const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];
const TICKET_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

function TicketsView({ staffNames, showToast }: { staffNames: string[]; showToast: (msg: string) => void }) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['hq-tickets'],
    queryFn: async () => {
      const res = await authFetch('/api/hq/tickets');
      if (!res.ok) throw new Error('Failed');
      const json = await res.json();
      return json?.success ? (json.data as { tickets: TicketRow[]; stats: { open: number; inProgress: number; resolved: number; unassigned: number } }) : null;
    },
  });

  const [statusFilter, setStatusFilter] = useState('all');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { assignee: string; note: string }>>({});

  const tickets = (data?.tickets || []).filter((t) => statusFilter === 'all' || t.status === statusFilter);
  const stats = data?.stats;

  const patchDraft = (id: string, patch: Partial<{ assignee: string; note: string }>) =>
    setDrafts((p) => ({
      ...p,
      [id]: { assignee: p[id]?.assignee ?? '', note: p[id]?.note ?? '', ...patch },
    }));

  const saveTicket = async (t: TicketRow, patch: Record<string, string>) => {
    setSavingId(t.id);
    const res = await authFetch('/api/hq/tickets', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ complaintId: t.id, ...patch }),
    });
    setSavingId(null);
    if (res.ok) {
      queryClient.invalidateQueries({ queryKey: ['hq-tickets'] });
      setDrafts((p) => ({ ...p, [t.id]: { assignee: '', note: '' } }));
      showToast('Ticket updated');
    } else {
      showToast('Could not update ticket');
    }
  };

  if (isLoading) {
    return <Card><CardContent className="py-16 flex items-center justify-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></CardContent></Card>;
  }
  if (isError) {
    return (
      <Card><CardContent className="py-10 text-center">
        <AlertTriangle className="size-8 text-red-500 mx-auto mb-2" />
        <p className="text-sm font-medium">Could not load tickets</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}><RefreshCw className="size-3.5 mr-1" /> Retry</Button>
      </CardContent></Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Open" value={stats?.open ?? 0} tone="red" />
        <StatCard label="In progress" value={stats?.inProgress ?? 0} tone="amber" />
        <StatCard label="Resolved" value={stats?.resolved ?? 0} tone="green" />
        <StatCard label="Unassigned" value={stats?.unassigned ?? 0} tone="sky" />
      </div>

      <div className="flex flex-wrap gap-2">
        {['all', ...TICKET_STATUSES].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              statusFilter === s ? 'bg-brand-teal text-white border-brand-teal' : 'bg-card text-muted-foreground border-border'
            }`}
          >
            {s === 'all' ? 'All' : s.replace('_', ' ')}
          </button>
        ))}
      </div>

      {tickets.length === 0 ? (
        <Card><CardContent className="py-12 text-center">
          <p className="text-sm font-medium text-foreground">No tickets in this view</p>
          <p className="text-xs text-muted-foreground mt-1">Tenant complaints from all PGs appear here automatically.</p>
        </CardContent></Card>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => {
            const draft = drafts[t.id] || { assignee: '', note: '' };
            return (
              <Card key={t.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground text-sm">{t.title || 'Complaint'}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{t.description}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {t.pgName} · {t.tenantName}{t.tenantPhone ? ` · ${t.tenantPhone}` : ''} · filed {String(t.created_at || '').slice(0, 10)}
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <StatusBadge value={t.priority} />
                      <StatusBadge value={t.status} />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <Label className="text-xs text-muted-foreground">Status</Label>
                      <Select value={String(t.status || 'OPEN')} onValueChange={(v) => saveTicket(t, { status: v })}>
                        <SelectTrigger className="h-9 mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {TICKET_STATUSES.map((s) => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Priority</Label>
                      <Select value={String(t.priority || 'MEDIUM')} onValueChange={(v) => saveTicket(t, { priority: v })}>
                        <SelectTrigger className="h-9 mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {TICKET_PRIORITIES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Assign to</Label>
                      <Select
                        value={draft.assignee || String(t.assignee || '') || 'UNASSIGNED'}
                        onValueChange={(v) => patchDraft(t.id, { assignee: v === 'UNASSIGNED' ? '' : v })}
                      >
                        <SelectTrigger className="h-9 mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="UNASSIGNED">Unassigned</SelectItem>
                          {staffNames.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {(t.assignee || t.hqNote) && (
                    <p className="text-xs text-muted-foreground">
                      {t.assignee && <span>Assigned to <span className="font-medium text-foreground">{t.assignee}</span>. </span>}
                      {t.hqNote && <span>Note: {t.hqNote}</span>}
                    </p>
                  )}

                  <div className="flex gap-2">
                    <Input
                      value={draft.note}
                      onChange={(e) => patchDraft(t.id, { note: e.target.value })}
                      placeholder="Internal note — what was done / next step"
                      className="h-9 flex-1"
                    />
                    <Button
                      size="sm"
                      className="bg-gradient-to-r from-brand-deep to-brand-teal text-white h-9"
                      disabled={savingId === t.id || (!draft.note.trim() && !draft.assignee)}
                      onClick={() => {
                        const patch: Record<string, string> = {};
                        if (draft.assignee) patch.assignee = draft.assignee;
                        if (draft.note.trim()) patch.note = draft.note.trim();
                        void saveTicket(t, patch);
                      }}
                    >
                      {savingId === t.id ? <Loader2 className="size-3.5 animate-spin" /> : 'Save'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Accounts & logins (admin only) ───────────────────────────────────────

interface AccountRow {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  hqTier?: string;
  is_approved: boolean | null;
  created_at: string;
}

function AccountsView({ showToast, isAdmin }: { showToast: (msg: string) => void; isAdmin: boolean }) {
  const queryClient = useQueryClient();
  const { data: accounts, isLoading, refetch } = useQuery({
    queryKey: ['hq-accounts'],
    queryFn: async () => {
      const res = await authFetch('/api/hq/accounts');
      if (!res.ok) throw new Error('Failed');
      const json = await res.json();
      return json?.success ? (json.data as AccountRow[]) : [];
    },
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [pwdTarget, setPwdTarget] = useState<AccountRow | null>(null);
  const [newPwd, setNewPwd] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '', email: '', phone: '', password: '', role: 'STAFF',
    department: '', designation: '', joinedOn: '', salary: '',
  });

  const createAccount = async () => {
    setSaving(true);
    const res = await authFetch('/api/hq/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const json = await res.json().catch(() => null);
    setSaving(false);
    if (res.ok && json?.success) {
      showToast(json.message || 'Account created');
      queryClient.invalidateQueries({ queryKey: ['hq-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['hq-records-employees'] });
      setCreateOpen(false);
      setForm({ name: '', email: '', phone: '', password: '', role: 'STAFF', department: '', designation: '', joinedOn: '', salary: '' });
    } else {
      showToast(json?.error || 'Could not create account');
    }
  };

  const accountAction = async (userId: string, action: string, extra: Record<string, string> = {}) => {
    const res = await authFetch('/api/hq/accounts', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, action, ...extra }),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success) {
      showToast(json.message || 'Done');
      queryClient.invalidateQueries({ queryKey: ['hq-accounts'] });
    } else {
      showToast(json?.error || 'Action failed');
    }
    return res.ok && json?.success;
  };

  const createFormFieldsFilled = form.name.trim() && form.email.trim() && form.password.length >= 8;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Every teammate gets their own login. STAFF see the Company OS; ADMIN also manage accounts.</p>
        {isAdmin && (
          <Button onClick={() => setCreateOpen(true)} className="shrink-0 bg-gradient-to-r from-brand-deep to-brand-teal text-white">
            <UserPlus className="size-4 mr-1" /> Create account
          </Button>
        )}
      </div>

      {isLoading ? (
        <Card><CardContent className="py-14 flex items-center justify-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></CardContent></Card>
      ) : (
        <div className="rounded-xl border border-border bg-card overflow-hidden overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="text-left font-medium text-muted-foreground px-4 py-2.5">Name</th>
                <th className="text-left font-medium text-muted-foreground px-4 py-2.5">Login email</th>
                <th className="text-left font-medium text-muted-foreground px-4 py-2.5">Role</th>
                <th className="text-left font-medium text-muted-foreground px-4 py-2.5">Status</th>
                <th className="text-left font-medium text-muted-foreground px-4 py-2.5">Created</th>
                <th className="w-56" />
              </tr>
            </thead>
            <tbody>
              {(accounts || []).map((a) => (
                <tr key={a.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-medium text-foreground">{a.name}</td>
                  <td className="px-4 py-3 text-muted-foreground">{a.email}</td>
                  <td className="px-4 py-3"><Badge variant="outline" className={a.hqTier === 'ADMIN' ? 'bg-brand-teal/10 text-brand-teal border-brand-teal/30' : 'bg-muted text-muted-foreground border-border'}>{a.hqTier || 'STAFF'}</Badge></td>
                  <td className="px-4 py-3"><StatusBadge value={a.is_approved === false ? 'DEACTIVATED' : 'ACTIVE'} /></td>
                  <td className="px-4 py-3 text-muted-foreground">{String(a.created_at || '').slice(0, 10)}</td>
                  <td className="px-4 py-3">
                    {isAdmin && (
                      <div className="flex justify-end gap-1.5">
                        <Button variant="outline" size="sm" className="h-8" onClick={() => { setPwdTarget(a); setNewPwd(''); }}>
                          <KeyRound className="size-3.5 mr-1" /> Password
                        </Button>
                        <Select value={a.hqTier || 'STAFF'} onValueChange={(v) => void accountAction(a.id, 'set-role', { tier: v })}>
                          <SelectTrigger className="h-8 w-[92px] text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="STAFF">STAFF</SelectItem>
                            <SelectItem value="ADMIN">ADMIN</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button
                          variant="outline"
                          size="sm"
                          className={`h-8 ${a.is_approved === false ? 'text-emerald-700 border-emerald-200' : 'text-red-600 border-red-200'}`}
                          onClick={() => void accountAction(a.id, a.is_approved === false ? 'activate' : 'deactivate')}
                        >
                          {a.is_approved === false ? 'Activate' : 'Deactivate'}
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create login dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg max-h-[88vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Create a staff account</DialogTitle></DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
            {([
              ['name', 'Full name', 'text', true],
              ['email', 'Login email', 'email', true],
              ['password', 'Starting password (min 8 chars)', 'text', true],
              ['phone', 'Phone', 'tel', false],
              ['department', 'Department (creates HR row)', 'select', false],
              ['designation', 'Designation', 'text', false],
              ['joinedOn', 'Joined on', 'date', false],
              ['salary', 'Monthly salary (₹)', 'number', false],
            ] as const).map(([key, label, type, required]) => (
              <div key={key} className={key === 'designation' || key === 'department' ? '' : ''}>
                <Label className="text-xs text-muted-foreground">{label}{required && <span className="text-red-500"> *</span>}</Label>
                {type === 'select' ? (
                  <Select value={form[key] as string} onValueChange={(v) => setForm((p) => ({ ...p, [key]: v }))}>
                    <SelectTrigger className="mt-1"><SelectValue placeholder="Select department" /></SelectTrigger>
                    <SelectContent>{DEPARTMENTS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                  </Select>
                ) : (
                  <Input
                    type={type === 'number' ? 'number' : type === 'date' ? 'date' : 'text'}
                    inputMode={type === 'tel' ? 'tel' : undefined}
                    value={form[key] as string}
                    onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))}
                    className="mt-1"
                  />
                )}
              </div>
            ))}
            <div className="sm:col-span-2">
              <Label className="text-xs text-muted-foreground">Role</Label>
              <Select value={form.role} onValueChange={(v) => setForm((p) => ({ ...p, role: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="STAFF">STAFF — Company OS access</SelectItem>
                  <SelectItem value="ADMIN">ADMIN — full access + accounts</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Share the email + password privately. The team member can log in from the StayEg app right away.</p>
          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button className="flex-1 bg-gradient-to-r from-brand-deep to-brand-teal text-white" disabled={!createFormFieldsFilled || saving} onClick={createAccount}>
              {saving && <Loader2 className="size-4 mr-1 animate-spin" />} Create account
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reset password dialog */}
      <Dialog open={!!pwdTarget} onOpenChange={(v) => { if (!v) setPwdTarget(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Reset password — {pwdTarget?.name}</DialogTitle></DialogHeader>
          <div className="py-2">
            <Label className="text-xs text-muted-foreground">New password (min 8 chars)</Label>
            <Input value={newPwd} onChange={(e) => setNewPwd(e.target.value)} className="mt-1" placeholder="Type the new password" />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setPwdTarget(null)}>Cancel</Button>
            <Button
              className="flex-1 bg-gradient-to-r from-brand-deep to-brand-teal text-white"
              disabled={newPwd.length < 8 || saving}
              onClick={async () => {
                if (!pwdTarget) return;
                setSaving(true);
                const ok = await accountAction(pwdTarget.id, 'reset-password', { password: newPwd });
                setSaving(false);
                if (ok) setPwdTarget(null);
              }}
            >
              {saving && <Loader2 className="size-4 mr-1 animate-spin" />} Update password
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
