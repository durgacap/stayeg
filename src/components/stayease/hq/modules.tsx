'use client';

/**
 * BizMeals Company OS — module configuration + the founder Playbook.
 * Each module is a small config (fields, columns, filters, statuses) rendered
 * by the generic RecordModule in console.tsx. The Playbook is the operating
 * manual of the company written the way a real software CTO runs a startup.
 */

import type { HqFieldDef } from './hq-ui';

// ── Shared option lists ──────────────────────────────────────────────────

export const DEPARTMENTS = ['Tech', 'Sales', 'Marketing', 'Operations', 'Support', 'BPO', 'Finance', 'HR'] as const;
export const STAGES = {
  lead: ['New', 'Contacted', 'Visit Scheduled', 'Negotiating', 'Won', 'Lost'],
  client: ['Prospect', 'Active', 'On Hold', 'Churned'],
  project: ['Planning', 'Active', 'On Hold', 'Completed'],
  task: ['To Do', 'In Progress', 'Review', 'Done'],
  onboarding: ['Docs Pending', 'Listing Created', 'Photos Pending', 'Verification', 'Live'],
  campaign: ['Planned', 'Running', 'Paused', 'Completed'],
  employee: ['Active', 'Notice Period', 'Exited'],
  payroll: ['Pending', 'Paid'],
  vendor: ['Active', 'One-time', 'Blacklisted'],
} as const;

// ── Module definitions ───────────────────────────────────────────────────

export interface HqModuleConfig {
  key: string;            // API module name + section id
  title: string;
  subtitle: string;
  addLabel: string;
  fields: HqFieldDef[];   // full definition (form + columns share it)
  columns: string[];      // field names shown in the list
  filters: string[];      // field names used as filter dropdowns
}

export const HQ_MODULES: HqModuleConfig[] = [
  {
    key: 'leads',
    title: 'CRM — Leads & Enquiries',
    subtitle: 'PG owner enquiries, tenant leads, partners and BPO clients — every enquiry in one pipeline.',
    addLabel: 'Add lead',
    fields: [
      { name: 'name', label: 'Lead name / PG name', type: 'text', required: true, placeholder: 'e.g. Sri Ganesh PG or Ramesh Kumar' },
      { name: 'phone', label: 'Phone', type: 'tel', placeholder: '10-digit mobile' },
      { name: 'type', label: 'Lead type', type: 'select', required: true, options: ['PG Owner', 'Tenant', 'Partner', 'BPO Client'] },
      { name: 'source', label: 'Source', type: 'select', options: ['WhatsApp', 'Instagram', 'Website', 'Referral', 'Walk-in', 'Google', 'Field Visit'] },
      { name: 'stage', label: 'Stage', type: 'select', required: true, options: [...STAGES.lead] },
      { name: 'value', label: 'Value (PGs or ₹)', type: 'text', placeholder: 'e.g. 12 beds / ₹60,000' },
      { name: 'assignedTo', label: 'Assigned to', type: 'select', optionsFrom: 'staff' },
      { name: 'followUpDate', label: 'Next follow-up', type: 'date' },
      { name: 'notes', label: 'Notes', type: 'textarea', placeholder: 'What was discussed, next step...' },
    ],
    columns: ['name', 'phone', 'type', 'source', 'stage', 'assignedTo', 'followUpDate', 'notes'],
    filters: ['stage', 'type'],
  },
  {
    key: 'clients',
    title: 'Clients',
    subtitle: 'BizMeals client accounts — PG management, BPO and service contracts.',
    addLabel: 'Add client',
    fields: [
      { name: 'name', label: 'Client / company name', type: 'text', required: true },
      { name: 'contactPerson', label: 'Contact person', type: 'text' },
      { name: 'phone', label: 'Phone', type: 'tel' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'service', label: 'Service', type: 'select', required: true, options: ['PG Management', 'BPO', 'Marketing', 'Tech', 'Other'] },
      { name: 'status', label: 'Status', type: 'select', required: true, options: [...STAGES.client] },
      { name: 'monthlyValue', label: 'Monthly value (₹)', type: 'number' },
      { name: 'assignedTo', label: 'Account owner', type: 'select', optionsFrom: 'staff' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    columns: ['name', 'contactPerson', 'phone', 'service', 'status', 'monthlyValue', 'assignedTo'],
    filters: ['status', 'service'],
  },
  {
    key: 'projects',
    title: 'Projects',
    subtitle: 'Every company workstream — StayEg app, BPO projects, marketing pushes.',
    addLabel: 'Add project',
    fields: [
      { name: 'name', label: 'Project name', type: 'text', required: true, placeholder: 'e.g. StayEg Android v2' },
      { name: 'client', label: 'Client / for whom', type: 'text', placeholder: 'e.g. Internal / Zylox BPO' },
      { name: 'lead', label: 'Project lead', type: 'select', optionsFrom: 'staff' },
      { name: 'status', label: 'Status', type: 'select', required: true, options: [...STAGES.project] },
      { name: 'deadline', label: 'Deadline', type: 'date' },
      { name: 'notes', label: 'Scope / notes', type: 'textarea' },
    ],
    columns: ['name', 'client', 'lead', 'status', 'deadline', 'notes'],
    filters: ['status'],
  },
  {
    key: 'tasks',
    title: 'Tasks',
    subtitle: 'One shared task board — if it is not here, it does not exist.',
    addLabel: 'Add task',
    fields: [
      { name: 'title', label: 'Task', type: 'text', required: true, placeholder: 'What exactly must be done?' },
      { name: 'project', label: 'Project', type: 'select', optionsFrom: 'projects' },
      { name: 'assignee', label: 'Assignee', type: 'select', optionsFrom: 'staff' },
      { name: 'priority', label: 'Priority', type: 'select', required: true, options: ['Low', 'Medium', 'High', 'Urgent'] },
      { name: 'status', label: 'Status', type: 'select', required: true, options: [...STAGES.task] },
      { name: 'dueDate', label: 'Due date', type: 'date' },
      { name: 'notes', label: 'Details', type: 'textarea' },
    ],
    columns: ['title', 'project', 'assignee', 'priority', 'status', 'dueDate'],
    filters: ['status', 'priority'],
  },
  {
    key: 'onboarding',
    title: 'PG Owner Onboarding',
    subtitle: 'The pipeline from first enquiry to a live PG listing on StayEg.',
    addLabel: 'Add owner',
    fields: [
      { name: 'ownerName', label: 'PG owner name', type: 'text', required: true },
      { name: 'pgName', label: 'PG name', type: 'text', required: true },
      { name: 'phone', label: 'Phone', type: 'tel' },
      { name: 'stage', label: 'Stage', type: 'select', required: true, options: [...STAGES.onboarding] },
      { name: 'assignedTo', label: 'Onboarding buddy', type: 'select', optionsFrom: 'staff' },
      { name: 'targetDate', label: 'Target live date', type: 'date' },
      { name: 'notes', label: 'Checklist status', type: 'textarea', placeholder: 'Docs? Photos? Rooms & beds entered? QR printed?' },
    ],
    columns: ['ownerName', 'pgName', 'phone', 'stage', 'assignedTo', 'targetDate'],
    filters: ['stage'],
  },
  {
    key: 'campaigns',
    title: 'Marketing',
    subtitle: 'Campaigns, social media, communities and WhatsApp outreach — planned and measured.',
    addLabel: 'Add campaign',
    fields: [
      { name: 'name', label: 'Campaign / post title', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', required: true, options: ['Campaign', 'Content Post', 'WhatsApp Blast', 'Community Event', 'Referral Push'] },
      { name: 'channel', label: 'Channel', type: 'select', required: true, options: ['Instagram', 'WhatsApp', 'Communities', 'Google Ads', 'YouTube', 'Facebook', 'Field/Offline'] },
      { name: 'status', label: 'Status', type: 'select', required: true, options: [...STAGES.campaign] },
      { name: 'owner', label: 'Owner', type: 'select', optionsFrom: 'staff' },
      { name: 'startDate', label: 'Start', type: 'date' },
      { name: 'endDate', label: 'End', type: 'date' },
      { name: 'budget', label: 'Budget (₹)', type: 'number' },
      { name: 'leadsGenerated', label: 'Leads generated', type: 'number' },
      { name: 'notes', label: 'Notes / links', type: 'textarea' },
    ],
    columns: ['name', 'type', 'channel', 'status', 'owner', 'startDate', 'budget', 'leadsGenerated'],
    filters: ['status', 'channel'],
  },
  {
    key: 'employees',
    title: 'HR — Team',
    subtitle: 'The BizMeals team directory — departments, roles, join dates and status.',
    addLabel: 'Add employee',
    fields: [
      { name: 'name', label: 'Full name', type: 'text', required: true },
      { name: 'phone', label: 'Phone', type: 'tel' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'department', label: 'Department', type: 'select', required: true, options: [...DEPARTMENTS] },
      { name: 'designation', label: 'Designation', type: 'text', placeholder: 'e.g. Sales Executive' },
      { name: 'joinedOn', label: 'Joined on', type: 'date' },
      { name: 'salary', label: 'Monthly salary (₹)', type: 'number' },
      { name: 'status', label: 'Status', type: 'select', required: true, options: [...STAGES.employee] },
      { name: 'linkedLoginEmail', label: 'Login email (if any)', type: 'email' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    columns: ['name', 'department', 'designation', 'phone', 'joinedOn', 'salary', 'status'],
    filters: ['status', 'department'],
  },
  {
    key: 'payroll',
    title: 'Payroll',
    subtitle: 'Monthly salary register — mark paid, keep audit-ready.',
    addLabel: 'Add payroll entry',
    fields: [
      { name: 'month', label: 'Month', type: 'month', required: true },
      { name: 'employee', label: 'Employee', type: 'select', required: true, optionsFrom: 'employees' },
      { name: 'amount', label: 'Amount (₹)', type: 'number', required: true },
      { name: 'status', label: 'Status', type: 'select', required: true, options: [...STAGES.payroll] },
      { name: 'paidOn', label: 'Paid on', type: 'date' },
      { name: 'notes', label: 'Notes (advance, deduction...)', type: 'textarea' },
    ],
    columns: ['month', 'employee', 'amount', 'status', 'paidOn', 'notes'],
    filters: ['status'],
  },
  {
    key: 'vendors',
    title: 'Vendors',
    subtitle: 'Companies and people BizMeals buys from — internet, food, maintenance, tools.',
    addLabel: 'Add vendor',
    fields: [
      { name: 'name', label: 'Vendor name', type: 'text', required: true },
      { name: 'service', label: 'Service / what they supply', type: 'text', required: true },
      { name: 'phone', label: 'Phone', type: 'tel' },
      { name: 'amount', label: 'Typical amount (₹)', type: 'number' },
      { name: 'status', label: 'Status', type: 'select', required: true, options: [...STAGES.vendor] },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    columns: ['name', 'service', 'phone', 'amount', 'status', 'notes'],
    filters: ['status'],
  },
];

// ── The Playbook — how a real software company runs ─────────────────────

export interface PlaybookSection {
  title: string;
  intro: string;
  points: { head: string; body: string }[];
}

export const PLAYBOOK: PlaybookSection[] = [
  {
    title: 'The company in one page',
    intro: 'BizMeals Management Solution Pvt Ltd runs two engines: StayEg (the tenant-side PG platform — listings, QR check-ins, rent, complaints) and services (PG owner onboarding, BPO work, marketing for clients). Everything below is how you run both without chaos.',
    points: [
      { head: 'One number that matters', body: 'Live PGs on StayEg with at least one bookable bed. Every team feeds it: Sales fills CRM, Onboarding pushes owners to Live, Marketing fills the top of the funnel, Support keeps tenants from leaving.' },
      { head: 'Single source of truth', body: 'Google Sheets caused version chaos. This Company OS is now the only place: leads, clients, tasks, payroll, tickets. If it is not in the system, it officially does not exist.' },
      { head: 'Small teams, clear owners', body: 'Every lead, task, project and ticket has exactly one named owner. Two owners = no owner. Use Staff Accounts to give every teammate a login so actions are attributable.' },
    ],
  },
  {
    title: 'Weekly operating rhythm',
    intro: 'Run the company on a fixed rhythm — same day, same review, same numbers. This is what real CTOs/founders actually do.',
    points: [
      { head: 'Daily (15 min standup)', body: 'Each team member says: what I finished, what I do today, what is blocked. Review the Tasks board filtered to In Progress + Review. Nothing stays In Progress beyond 3 days without a reason.' },
      { head: 'Monday — pipeline review', body: 'Open CRM: every lead with a follow-up date in the past is handled today. Won/Lost must be updated honestly — the pipeline value only means something if stages are real.' },
      { head: 'Wednesday — support & onboarding', body: 'Support desk: all OPEN tickets get an owner and a next action. Onboarding: every PG owner in Docs Pending / Photos Pending gets a WhatsApp nudge.' },
      { head: 'Friday — numbers + payroll prep', body: 'Review Dashboard: new leads, leads won, live PGs, tickets resolved, tasks done. Month-end: create next month payroll entries from the HR Team module and mark Paid on pay day.' },
    ],
  },
  {
    title: 'CRM discipline (sales engine)',
    intro: 'Leads decay fast — an enquiry answered in 5 minutes converts many times better than one answered next day.',
    points: [
      { head: 'Every enquiry becomes a lead row', body: 'WhatsApp, Instagram, walk-in, referral — the moment it arrives, Add lead. Source matters: it tells you which marketing channel actually works.' },
      { head: 'Same-day first contact', body: 'New → Contacted within the day. Set the next follow-up date ALWAYS — a lead without a follow-up date is a forgotten lead.' },
      { head: 'Visit Scheduled = money stage', body: 'Push PG owners to a property visit/demo. Most PG owners decide after seeing how the app works — show QR check-in live during the visit.' },
      { head: 'Win honestly, lose politely', body: 'Mark Won only when onboarding actually starts. Mark Lost with a reason in Notes — lost reasons are next quarter\u2019s product roadmap.' },
    ],
  },
  {
    title: 'PG owner onboarding flow',
    intro: 'From Won in CRM to a Live listing — the onboarding buddy owns the whole path.',
    points: [
      { head: 'Stage 1 — Docs Pending', body: 'Collect: owner name, PG photos, room/bed counts and prices, amenities. WhatsApp checklist template, confirm receipt in the row notes.' },
      { head: 'Stage 2 — Listing Created', body: 'Create the PG in StayEg with rooms & beds. Use the owner\u2019s real prices — do not guess.' },
      { head: 'Stage 3 — Photos Pending', body: 'Good photos double conversions. If the owner cannot shoot, schedule a field visit — this is what the onboarding team is for.' },
      { head: 'Stage 4 — Verification', body: 'Submit for admin approval (Admin Dashboard → PG Verification). Respond within 24 hours — owners feel the delay.' },
      { head: 'Stage 5 — Live + QR printed', body: 'Generate the PG QR (Owner Dashboard → QR Check-in), print it, stick it at the gate. Teach the owner: scan → join → approve. That loop is the product.' },
    ],
  },
  {
    title: 'Support desk SLAs',
    intro: 'Tenant complaints are retention. A PG with fast complaint resolution keeps its beds full — and keeps the owner paying attention to StayEg.',
    points: [
      { head: 'Acknowledge in hours, not days', body: 'Every OPEN ticket gets an assignee the same day. The tenant sees status move — silence is how churn starts.' },
      { head: 'Priority meaning', body: 'Urgent = safety, water, electricity, lock-out. High = appliances, cleanliness, internet. Everything else Medium/Low. Set it honestly in the ticket.' },
      { head: 'Resolve = tenant confirmed', body: 'Only mark RESOLVED after the tenant says it is fixed (call or WhatsApp). Note what fixed it — repeated issues per PG is an owner-quality signal for the sales team.' },
    ],
  },
  {
    title: 'Marketing engine',
    intro: 'Marketing has one job: fill the CRM with qualified leads at the lowest cost. Every campaign exists in the Marketing module with its real numbers.',
    points: [
      { head: 'WhatsApp is the workhorse', body: 'PG owner outreach in Bangalore happens on WhatsApp. Log every blast as a WhatsApp Blast with date + count — response rate tells you when to repeat.' },
      { head: 'Communities beat ads', body: 'Kannada/Telugu/Hindi community groups, PG owner associations, local Telegram groups — cheaper and warmer than paid ads. Track each community as a channel.' },
      { head: 'Content rhythm', body: 'Minimum: 3 Instagram posts + 1 reel per week about tenant life, rent transparency and QR check-in. Batch-create on Monday, schedule across the week.' },
      { head: 'Measure leads, not likes', body: 'The only campaign metric that matters is Leads generated. If a channel gives zero leads in 4 weeks, cut it.' },
    ],
  },
  {
    title: 'People & payroll',
    intro: 'Hire slowly, pay on time, document everything. The HR Team + Payroll modules are your register.',
    points: [
      { head: 'First 10 hires', body: 'Priority order for StayEg: 1 onboarding/sales field person, 1 support, 1 content/marketing, 1 tech (part-time is fine), then BPO delivery staff per client contract.' },
      { head: 'Every hire gets a login', body: 'Staff Accounts → Create account. Department + designation create the HR row automatically. Role STAFF sees the Company OS but not account management; ADMIN is for founders/leads only.' },
      { head: 'Payroll on the 1st', body: 'Create the month\u2019s payroll entries on the 1st, pay by the 3rd-5th, mark Paid with the date. Salary paid late is the fastest way to lose good people.' },
      { head: 'Exit = status change', body: 'When someone leaves, set Notice Period then Exited — deactivate their login the same day. Keep the row for history.' },
    ],
  },
  {
    title: 'Software delivery (the CTO part)',
    intro: 'StayEg itself is built like a product: small releases, real-user testing, security first.',
    points: [
      { head: 'Projects → Tasks', body: 'Every feature is a Project with tasks. A task without a due date and assignee is a wish. Review the board daily; ship small improvements weekly instead of big rewrites yearly.' },
      { head: 'Test like a tenant', body: 'Before any release, walk the golden paths: signup → explore → book → QR join → owner approves → rent → complaint. Break one, fix one.' },
      { head: 'Data discipline', body: 'Test on test accounts (never on real owners\u2019 data). Backups matter more than features — the ledger data IS the company\u2019s memory.' },
      { head: 'Security basics', body: 'Passwords are hashed, logins are real accounts with roles, deactivated logins stop working immediately. Never share one admin login between people.' },
    ],
  },
  {
    title: 'BPO project delivery',
    intro: 'BPO clients pay for reliability. Treat each client as a Project with a weekly delivery number.',
    points: [
      { head: 'Contract = project row', body: 'Client, scope, deadline and monthly value live in Projects + Clients. Delivery team works from Tasks with daily quotas.' },
      { head: 'Quality gates', body: 'Sample-check 10% of BPO output weekly. Log defects as tasks — patterns become training material.' },
      { head: 'Renewal talks start mid-month', body: 'Do not wait for contract end. Mid-month, review delivery numbers with the client and agree the next month in writing.' },
    ],
  },
];
