'use client';

/**
 * StayEg Company OS — Control modules (rendered inside AdminDashboard).
 *
 *  AdminAccountsView — the MAIN ADMIN creates and manages other admin
 *  accounts manually (create / reset password / disable / delete). Every
 *  admin login is ID + password only (no OTP anywhere in the admin path).
 *
 *  AgentAccessView — the MAIN ADMIN switches AI agent modules on/off
 *  (master kill switch, AI Team, tenant/owner chat, voice, Telegram).
 */

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  UserPlus, Loader2, Shield, ShieldOff, Trash2, KeyRound, Copy, Check,
  Bot, MessageSquare, Mic, Send, Power, Users, Lock, AlertTriangle, Wrench } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';


interface AdminRow {
  id: string;
  name: string;
  email: string;
  isMainAdmin: boolean;
  active: boolean;
  createdAt?: string;
}

/**
 * SECURITY: no shared secret in the client. authFetch already carries the
 * admin's real JWT; the server accepts the session or nothing.
 */
function adminSecretHeaders(json = false): HeadersInit {
  const h: Record<string, string> = {};
  if (json) h['Content-Type'] = 'application/json';
  return h as HeadersInit;
}

// ────────────────────────────────────────────────────────────
// Admin Accounts (main admin only management)
// ────────────────────────────────────────────────────────────

export function AdminAccountsView() {
  const queryClient = useQueryClient();
  const { showToast } = useAppStore();
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [createError, setCreateError] = useState('');
  const [resetTarget, setResetTarget] = useState<AdminRow | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminRow | null>(null);
  const [copied, setCopied] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-accounts'],
    queryFn: async () => {
      const res = await authFetch('/api/admin/accounts');
      if (!res.ok) throw new Error('Failed to load admin accounts');
      return res.json() as Promise<{ admins: AdminRow[]; mainAdminEmail: string; canManage: boolean }>;
    },
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-accounts'] });
    queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await authFetch('/api/admin/accounts', {
        method: 'POST',
        headers: adminSecretHeaders(true),
        body: JSON.stringify({ email: newEmail.trim(), name: newName.trim(), password: newPassword }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to create admin');
      return body;
    },
    onSuccess: () => {
      invalidate();
      setCreateOpen(false);
      setNewEmail(''); setNewName(''); setNewPassword(''); setCreateError('');
      showToast('Admin access granted');
    },
    onError: (e: Error) => setCreateError(e.message),
  });

  const actionMutation = useMutation({
    mutationFn: async ({ adminId, action, password }: { adminId: string; action: string; password?: string }) => {
      const res = await authFetch('/api/admin/accounts', {
        method: 'PATCH',
        headers: adminSecretHeaders(true),
        body: JSON.stringify({ adminId, action, password }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Action failed');
      return body;
    },
    onSuccess: (_d, v) => {
      invalidate();
      showToast(v.action === 'reset-password' ? 'Password updated' : v.action === 'disable' ? 'Admin disabled' : 'Admin enabled');
      setResetTarget(null); setResetPassword('');
    },
    onError: (e: Error) => showToast(e.message || 'Action failed'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (adminId: string) => {
      const res = await authFetch(`/api/admin/accounts?adminId=${encodeURIComponent(adminId)}`, {
        method: 'DELETE',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to remove admin');
      return body;
    },
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      showToast('Admin account removed');
    },
    onError: (e: Error) => showToast(e.message || 'Failed to remove admin'),
  });

  const admins: AdminRow[] = data?.admins || [];
  const canManage = data?.canManage !== false;
  const busy = createMutation.isPending || actionMutation.isPending || deleteMutation.isPending;

  return (
    <div className="space-y-4 max-w-4xl">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="text-base flex items-center gap-2">
                <Users className="size-4.5 text-brand-teal" /> Access Control
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-1">
                Only you (durgabizmeals@gmail.com) can grant access. Everyone else — including you — signs in with an email + password. No OTP.
              </p>
            </div>
            {canManage && (
              <Button onClick={() => setCreateOpen(true)} size="sm" className="shrink-0 gap-1.5">
                <UserPlus className="size-4" /> New Admin
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 flex justify-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
          ) : (
            <div className="divide-y max-h-96 overflow-y-auto hq-scroll">
              {admins.map((a) => (
                <div key={a.id} className="flex items-center gap-3 px-4 py-3">
                  <div className={cn(
                    'size-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 text-white',
                    a.isMainAdmin ? 'bg-gradient-to-br from-brand-deep to-brand-teal' : 'bg-muted-foreground/60',
                  )}>
                    {(a.name || a.email || 'A').charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-foreground truncate">{a.name || a.email}</p>
                      {a.isMainAdmin ? (
                        <Badge className="bg-brand-teal/10 text-brand-teal border-brand-teal/30 text-[10px]" variant="outline">Founder (Main Admin)</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">Granted access</Badge>
                      )}
                      {!a.active && <Badge variant="outline" className="text-[10px] border-red-400/40 text-red-500">Disabled</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{a.email}</p>
                  </div>
                  <button
                    onClick={() => { setCopied(a.email); navigator.clipboard?.writeText(a.email).catch(() => {}); showToast('Email copied'); }}
                    className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    aria-label={`Copy email ${a.email}`}
                    title="Copy email"
                  >
                    {copied === a.email ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
                  </button>
                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost" size="icon" className="size-8"
                        title="Reset password" aria-label={`Reset password for ${a.email}`}
                        onClick={() => { setResetTarget(a); setResetPassword(''); }}
                      >
                        <KeyRound className="size-3.5" />
                      </Button>
                      {!a.isMainAdmin && (
                        <>
                          <Button
                            variant="ghost" size="icon" className="size-8"
                            title={a.active ? 'Disable access' : 'Enable access'}
                            aria-label={`${a.active ? 'Disable' : 'Enable'} ${a.email}`}
                            onClick={() => actionMutation.mutate({ adminId: a.id, action: a.active ? 'disable' : 'enable' })}
                            disabled={busy}
                          >
                            {a.active ? <ShieldOff className="size-3.5 text-amber-500" /> : <Shield className="size-3.5 text-emerald-500" />}
                          </Button>
                          <Button
                            variant="ghost" size="icon" className="size-8"
                            title="Remove access" aria-label={`Remove ${a.email}`}
                            onClick={() => setDeleteTarget(a)}
                            disabled={busy}
                          >
                            <Trash2 className="size-3.5 text-red-500" />
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {admins.length === 0 && (
                <p className="px-4 py-8 text-center text-sm text-muted-foreground">No admin accounts found yet.</p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {!canManage && (
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <Lock className="size-3.5" /> Only the founder (durgabizmeals@gmail.com) can grant or remove access.
        </p>
      )}

      {/* Create admin dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Grant dashboard access</DialogTitle>
          </DialogHeader>
          <div className="space-y-3.5 pt-1">
            <div className="space-y-1.5">
              <Label htmlFor="new-admin-id">Email (their login)</Label>
              <Input
                id="new-admin-id" value={newEmail} type="email"
                onChange={(e) => setNewEmail(e.target.value.trim())}
                placeholder="person@example.com" autoComplete="off"
              />
              <p className="text-[11px] text-muted-foreground">They will sign in on the admin page with this email and the password you set.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-admin-name">Display name</Label>
              <Input id="new-admin-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Operations Lead" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-admin-password">Password</Label>
              <Input id="new-admin-password" type="text" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 8 characters" autoComplete="off" />
              <p className="text-[11px] text-muted-foreground">Share it privately. They can change it later via password reset.</p>
            </div>
            {createError && (
              <p role="alert" className="text-sm text-red-500 flex items-center gap-1.5">
                <AlertTriangle className="size-4 shrink-0" /> {createError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button
                onClick={() => createMutation.mutate()}
                disabled={createMutation.isPending || !newEmail.trim() || newPassword.length < 8}
              >
                {createMutation.isPending && <Loader2 className="size-4 animate-spin" />} Create Admin
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reset password dialog */}
      <Dialog open={!!resetTarget} onOpenChange={(v) => !v && setResetTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reset password — {resetTarget?.email}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3.5 pt-1">
            <div className="space-y-1.5">
              <Label htmlFor="reset-password">New password</Label>
              <Input id="reset-password" type="text" value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} placeholder="At least 8 characters" autoComplete="off" />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setResetTarget(null)}>Cancel</Button>
              <Button
                onClick={() => resetTarget && actionMutation.mutate({ adminId: resetTarget.id, action: 'reset-password', password: resetPassword })}
                disabled={actionMutation.isPending || resetPassword.length < 8}
              >
                {actionMutation.isPending && <Loader2 className="size-4 animate-spin" />} Update Password
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {deleteTarget?.email}?</AlertDialogTitle>
            <AlertDialogDescription>
              This person will lose dashboard access immediately. This cannot be undone — you can grant access again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending && <Loader2 className="size-4 animate-spin" />} Remove Admin
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// AI Agents Access control
// ────────────────────────────────────────────────────────────

interface AccessFlags {
  master: boolean;
  ai_team: boolean;
  chat: boolean;
  voice: boolean;
  telegram: boolean;
  ops_autofix: boolean;
}

const MODULES: { key: keyof AccessFlags; label: string; desc: string; icon: typeof Bot }[] = [
  { key: 'ops_autofix', label: 'Auto-Fix Tech Team', desc: 'Agents monitor the platform, diagnose failures and fix them automatically', icon: Wrench },
  { key: 'ai_team', label: 'AI Agent Team', desc: 'The 14-agent team console (Nitya & co.)', icon: Bot },
  { key: 'chat', label: 'AI Chat Assistants', desc: 'Tenant & PG Owner AI chat brains', icon: MessageSquare },
  { key: 'voice', label: 'Voice AI', desc: 'Speech-to-text + text-to-speech features', icon: Mic },
  { key: 'telegram', label: 'Telegram Bridge', desc: 'AI agents answering inside Telegram', icon: Send },
];

export function AgentAccessView() {
  const queryClient = useQueryClient();
  const { showToast } = useAppStore();
  const [draft, setDraft] = useState<AccessFlags | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['agent-access'],
    queryFn: async () => {
      const res = await authFetch('/api/admin/agents-access', { headers: adminSecretHeaders() });
      if (!res.ok) throw new Error('Failed to load AI access flags');
      return res.json() as Promise<{ flags: AccessFlags; canManage: boolean }>;
    },
  });

  const flags: AccessFlags = draft ?? data?.flags ?? { master: true, ai_team: true, chat: true, voice: true, telegram: true, ops_autofix: true };
  const canManage = data?.canManage !== false;
  const dirty = draft !== null;

  const saveMutation = useMutation({
    mutationFn: async (patch: Partial<AccessFlags>) => {
      const res = await authFetch('/api/admin/agents-access', {
        method: 'PUT',
        headers: adminSecretHeaders(true),
        body: JSON.stringify(patch),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to save');
      return body;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agent-access'] });
      setDraft(null);
      showToast('AI access updated — changes are live in ~30 seconds');
    },
    onError: (e: Error) => showToast(e.message || 'Failed to save'),
  });

  const toggle = (key: keyof AccessFlags, value: boolean) => {
    if (key === 'master') {
      // Master switch drives everything
      setDraft({ ...flags, master: value, ai_team: value, chat: value, voice: value, telegram: value });
    } else {
      const next = { ...flags, [key]: value };
      // If every module is ON again, the master comes back ON automatically
      next.master = next.ai_team && next.chat && next.voice && next.telegram;
      setDraft(next);
    }
  };

  const effectiveOn = (key: keyof AccessFlags) => flags.master && flags[key];

  return (
    <div className="space-y-4 max-w-4xl">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Power className="size-4.5 text-brand-teal" /> AI Agents Access
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            The main admin controls every AI brain. Switch a module off and it stops answering everywhere (app + Telegram) within ~30 seconds.
          </p>
        </CardHeader>
        <CardContent className="space-y-1">
          {isLoading ? (
            <div className="py-10 flex justify-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
          ) : (
            <>
              {/* Master switch */}
              <div className={cn(
                'flex items-center gap-3 rounded-xl border px-4 py-3.5 transition-colors',
                flags.master ? 'border-brand-teal/40 bg-brand-teal/5' : 'border-red-400/40 bg-red-500/5',
              )}>
                <div className={cn(
                  'size-10 rounded-lg flex items-center justify-center shrink-0',
                  flags.master ? 'bg-brand-teal/15 text-brand-teal' : 'bg-red-500/15 text-red-500',
                )}>
                  <Power className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">Master switch — all AI agents</p>
                  <p className="text-xs text-muted-foreground">{flags.master ? 'Every AI brain is powered on' : 'ALL AI brains are switched off'}</p>
                </div>
                <Switch
                  checked={flags.master}
                  onCheckedChange={(v) => toggle('master', v)}
                  disabled={!canManage}
                  aria-label="Master AI switch"
                />
              </div>

              <Separator className="my-3" />

              {/* Per-module switches */}
              <div className="space-y-2">
                {MODULES.map((m) => {
                  const on = effectiveOn(m.key);
                  return (
                    <div key={m.key} className="flex items-center gap-3 rounded-xl border px-4 py-3">
                      <div className={cn(
                        'size-10 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                        on ? 'bg-brand-teal/10 text-brand-teal' : 'bg-muted text-muted-foreground',
                      )}>
                        <m.icon className="size-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground">{m.label}</p>
                        <p className="text-xs text-muted-foreground">{flags.master ? m.desc : 'Blocked by the master switch'}</p>
                      </div>
                      <Switch
                        checked={flags[m.key]}
                        onCheckedChange={(v) => toggle(m.key, v)}
                        disabled={!canManage}
                        aria-label={`Toggle ${m.label}`}
                      />
                    </div>
                  );
                })}
              </div>

              {dirty && (
                <div className="flex items-center justify-end gap-2 pt-3">
                  <Button variant="outline" size="sm" onClick={() => setDraft(null)} disabled={saveMutation.isPending}>
                    Discard
                  </Button>
                  <Button size="sm" onClick={() => saveMutation.mutate(flags)} disabled={saveMutation.isPending}>
                    {saveMutation.isPending && <Loader2 className="size-4 animate-spin" />} Save changes
                  </Button>
                </div>
              )}

              {!canManage && (
                <p className="text-xs text-muted-foreground flex items-center gap-1.5 pt-2">
                  <Lock className="size-3.5" /> Only the main admin can change AI access.
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">How the switches work</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground space-y-1.5">
          <p>Think of it like the main electrical board of the office: the master switch cuts power to every AI employee at once, and each small switch controls one room.</p>
          <p>When a module is off, users see a clear message: &quot;switched off by the main admin&quot; — nothing breaks silently.</p>
        </CardContent>
      </Card>
    </div>
  );
}
