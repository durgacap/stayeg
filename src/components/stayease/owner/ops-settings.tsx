'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  UserCheck, CalendarClock, Wifi, Home, Eye, EyeOff, Info,
  Loader2, Check, Save, Settings,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { toast } from '@/lib/toast';

const RENT_DUE_DAYS = [1, 5, 7, 10, 15, 20, 25];

interface PGData { id: string; name: string; }
interface SettingsState {
  autoApprove: boolean;
  rentDueDay: string;
  reminderDaysBefore: string;
  noticePeriodDays: string;
  wifiName: string;
  wifiPassword: string;
  wifiNotes: string;
  houseRules: string;
  checkInTime: string;
  checkOutTime: string;
}

const DEFAULT_SETTINGS: SettingsState = {
  autoApprove: false,
  rentDueDay: '5',
  reminderDaysBefore: '3',
  noticePeriodDays: '30',
  wifiName: '',
  wifiPassword: '',
  wifiNotes: '',
  houseRules: '',
  checkInTime: '',
  checkOutTime: '',
};

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

function normalizeSettings(s: Record<string, unknown> | null | undefined): SettingsState {
  if (!s || typeof s !== 'object') return DEFAULT_SETTINGS;
  return {
    autoApprove: !!s.autoApprove,
    rentDueDay: String(RENT_DUE_DAYS.includes(Number(s.rentDueDay)) ? Number(s.rentDueDay) : 5),
    reminderDaysBefore: String(clamp(Number(s.reminderDaysBefore ?? 3) || 0, 0, 20)),
    noticePeriodDays: String(Math.max(0, Number(s.noticePeriodDays ?? 30) || 0)),
    wifiName: String(s.wifiName || ''),
    wifiPassword: String(s.wifiPassword || ''),
    wifiNotes: String(s.wifiNotes || ''),
    houseRules: String(s.houseRules || ''),
    checkInTime: String(s.checkInTime || ''),
    checkOutTime: String(s.checkOutTime || ''),
  };
}

const sectionIcon = (Icon: typeof Wifi) => (
  <div className="bg-brand-teal/15 p-2 rounded-lg shrink-0"><Icon className="size-4 text-brand-teal" /></div>
);

/**
 * Inner form, remounted via `key` whenever the server data (or PG) changes —
 * state initializes from props instead of an effect, so there is no
 * set-state-in-effect cascade and refetches never clobber local edits
 * (the key changes only when the server snapshot actually changes).
 */
function SettingsForm({ pgId, initial }: { pgId: string; initial: SettingsState }) {
  const { showToast } = useAppStore();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);
  const [settings, setSettings] = useState<SettingsState>(initial);
  const [savedSnapshot, setSavedSnapshot] = useState(JSON.stringify(initial));

  const updateField = <K extends keyof SettingsState>(key: K, value: SettingsState[K]) =>
    setSettings((p) => ({ ...p, [key]: value } as SettingsState));

  const isDirty = JSON.stringify(settings) !== savedSnapshot;

  const autoApproveMutation = useMutation({
    mutationFn: async (value: boolean) => {
      const res = await authFetch('/api/owner/ops-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pgId, autoApprove: value }),
      });
      if (!res.ok) throw new Error('Failed to update setting');
      return res.json();
    },
    onSuccess: (_data, value) => {
      showToast(`Auto-approve turned ${value ? 'ON' : 'OFF'}`);
      queryClient.invalidateQueries({ queryKey: ['owner-ops-settings', pgId] });
    },
    onError: (_error, value) => {
      toast.error('Failed to update auto-approve');
      setSettings((p) => ({ ...p, autoApprove: !value }));
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        pgId,
        autoApprove: settings.autoApprove,
        rentDueDay: RENT_DUE_DAYS.includes(Number(settings.rentDueDay)) ? Number(settings.rentDueDay) : 5,
        reminderDaysBefore: clamp(Number(settings.reminderDaysBefore) || 0, 0, 20),
        noticePeriodDays: Math.max(0, Number(settings.noticePeriodDays) || 0),
        wifiName: settings.wifiName.trim(),
        wifiPassword: settings.wifiPassword,
        wifiNotes: settings.wifiNotes.trim(),
        houseRules: settings.houseRules,
        checkInTime: settings.checkInTime.trim(),
        checkOutTime: settings.checkOutTime.trim(),
      };
      const res = await authFetch('/api/owner/ops-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Failed to save settings');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-ops-settings', pgId] });
      toast.success('Settings saved');
      setSavedSnapshot(JSON.stringify(settings));
    },
    onError: () => toast.error('Failed to save settings'),
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* a) Tenant Onboarding */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0 }} className="h-full">
          <Card className="h-full">
            <CardContent className="p-4 space-y-4">
              <div className="flex items-center gap-2">
                {sectionIcon(UserCheck)}
                <h3 className="font-semibold text-foreground">Tenant Onboarding</h3>
              </div>
              <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
                <div className="space-y-1">
                  <Label>Auto-approve new tenants</Label>
                  <p className="text-xs text-muted-foreground">ON: tenants who scan your PG QR join instantly. OFF: their request waits in Tenants → Approvals for your confirmation.</p>
                </div>
                <Switch
                  checked={settings.autoApprove}
                  onCheckedChange={(checked) => { updateField('autoApprove', checked); autoApproveMutation.mutate(checked); }}
                  disabled={!pgId || autoApproveMutation.isPending}
                />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* b) Rent Cycle */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="h-full">
          <Card className="h-full">
            <CardContent className="p-4 space-y-4">
              <div className="flex items-center gap-2">
                {sectionIcon(CalendarClock)}
                <h3 className="font-semibold text-foreground">Rent Cycle</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2"><Label>Rent due day</Label>
                  <Select value={settings.rentDueDay} onValueChange={(v) => updateField('rentDueDay', v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{RENT_DUE_DAYS.map((d) => <SelectItem key={d} value={String(d)}>{ordinal(d)} of month</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Reminder days before</Label>
                  <Input type="number" min="0" max="20" value={settings.reminderDaysBefore} onChange={(e) => updateField('reminderDaysBefore', e.target.value)} />
                  <p className="text-xs text-muted-foreground">Days before due day to remind tenants</p>
                </div>
                <div className="space-y-2">
                  <Label>Notice period (days)</Label>
                  <Input type="number" min="0" value={settings.noticePeriodDays} onChange={(e) => updateField('noticePeriodDays', e.target.value)} />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* c) WiFi for Tenants */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="h-full">
          <Card className="h-full">
            <CardContent className="p-4 space-y-4">
              <div className="flex items-center gap-2">
                {sectionIcon(Wifi)}
                <h3 className="font-semibold text-foreground">WiFi for Tenants</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>WiFi name</Label>
                  <Input placeholder="WiFi network name" value={settings.wifiName} onChange={(e) => updateField('wifiName', e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>WiFi password</Label>
                  <div className="relative">
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="WiFi password"
                      className="pr-10"
                      value={settings.wifiPassword}
                      onChange={(e) => updateField('wifiPassword', e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Router location / notes</Label>
                  <Input placeholder="Router location / notes" value={settings.wifiNotes} onChange={(e) => updateField('wifiNotes', e.target.value)} />
                </div>
              </div>
              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Info className="size-3.5" />Tenants see these in My Stay → Property Info.
              </p>
            </CardContent>
          </Card>
        </motion.div>

        {/* d) House & Timings */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="h-full">
          <Card className="h-full">
            <CardContent className="p-4 space-y-4">
              <div className="flex items-center gap-2">
                {sectionIcon(Home)}
                <h3 className="font-semibold text-foreground">House &amp; Timings</h3>
              </div>
              <div className="space-y-2">
                <Label>House rules</Label>
                <Textarea
                  rows={4}
                  placeholder={'One rule per line, e.g.\nQuiet hours after 10 PM\nNo smoking inside rooms'}
                  value={settings.houseRules}
                  onChange={(e) => updateField('houseRules', e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Check-in time</Label>
                  <Input placeholder="10:00 AM" value={settings.checkInTime} onChange={(e) => updateField('checkInTime', e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Check-out time</Label>
                  <Input placeholder="10:00 AM" value={settings.checkOutTime} onChange={(e) => updateField('checkOutTime', e.target.value)} />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Sticky global save bar */}
      <div className="sticky bottom-4 z-10">
        <Card className="shadow-lg border-brand-teal/20 bg-background/95 backdrop-blur">
          <CardContent className="p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2 text-sm">
              {isDirty ? (
                <><span className="size-2 rounded-full bg-amber-500" /><span className="font-medium text-amber-600">Unsaved changes</span></>
              ) : (
                <><Check className="size-4 text-brand-teal" /><span className="text-muted-foreground">All changes saved</span></>
              )}
            </div>
            <Button
              className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white"
              onClick={() => saveMutation.mutate()}
              disabled={!pgId || saveMutation.isPending}
            >
              {saveMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Save className="size-4 mr-2" />}
              Save Settings
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function OpsSettings() {
  const { currentUser } = useAppStore();
  const [pgId, setPgId] = useState('');

  // The logged-in owner — never fetch a foreign owner's identity
  const ownerId = currentUser?.id || null;

  const { data: pgs } = useQuery({
    queryKey: ['owner-pgs-ops-settings', ownerId],
    queryFn: async () => {
      const res = await authFetch(`/api/pgs?ownerId=${ownerId}`);
      if (!res.ok) throw new Error('Failed to fetch PGs');
      return res.json();
    },
    enabled: !!ownerId,
    retry: 2,
  });
  // Array guard: a non-array payload (e.g. an error object) must never leak into .map()
  const pgList: PGData[] = Array.isArray(pgs) ? pgs : [];

  // Derived selection (no effect): fall back to the first PG
  const activePgId = pgId || pgList[0]?.id || '';

  const { data: settingsData, isLoading, isError, refetch } = useQuery({
    queryKey: ['owner-ops-settings', activePgId],
    queryFn: async () => {
      const res = await authFetch(`/api/owner/ops-settings?pgId=${activePgId}`);
      if (!res.ok) throw new Error('Failed to load settings');
      return res.json();
    },
    enabled: !!activePgId,
    retry: 2,
    staleTime: 30_000,
  });

  const initialSettings = useMemo(
    () => normalizeSettings(settingsData?.settings),
    [settingsData]
  );

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">PG Settings</h1>
          <p className="text-muted-foreground mt-1">Approvals, WiFi, house rules &amp; rent cycle</p>
        </div>
      </div>

      {/* PG selector */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <Label className="text-sm text-muted-foreground sm:w-24 shrink-0">Property</Label>
        <Select value={activePgId} onValueChange={setPgId}>
          <SelectTrigger className="w-full sm:w-64"><SelectValue placeholder="Select PG..." /></SelectTrigger>
          <SelectContent>
            {pgList.map((pg) => <SelectItem key={pg.id} value={pg.id}>{pg.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {pgList.length === 0 ? (
        <Card className="border-dashed"><CardContent className="p-12 text-center">
          <Settings className="size-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-muted-foreground">No PG Properties</h3>
          <p className="text-sm text-muted-foreground mt-1">Add a PG property first to configure its settings</p>
        </CardContent></Card>
      ) : isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[...Array(4)].map((_, i) => <Card key={i} className="animate-pulse"><CardContent className="p-6"><div className="h-40 bg-muted rounded" /></CardContent></Card>)}
        </div>
      ) : isError ? (
        /* Visible failure state — the page must never blank out silently */
        <Card className="border-dashed border-destructive/40"><CardContent className="p-12 text-center">
          <Settings className="size-12 text-destructive/60 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-foreground">Couldn&apos;t load settings</h3>
          <p className="text-sm text-muted-foreground mt-1 mb-4">A temporary network or server issue interrupted this page.</p>
          <Button onClick={() => refetch()} className="bg-gradient-to-r from-brand-deep to-brand-teal text-white">Try Again</Button>
        </CardContent></Card>
      ) : (
        <SettingsForm key={`${activePgId}|${initialSettings.wifiName}|${initialSettings.autoApprove}|${initialSettings.rentDueDay}|${initialSettings.houseRules.length}`} pgId={activePgId} initial={initialSettings} />
      )}
    </div>
  );
}
