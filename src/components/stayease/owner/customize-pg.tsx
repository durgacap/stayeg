'use client';

import { useState, useEffect } from 'react';
import {
  Palette, ArrowLeft, Save, Loader2, RefreshCw, Sun, Moon, Monitor,
  Eye, BarChart3, Volume2, LayoutGrid, DollarSign, Calendar, Sparkles,
  Check, Bell, Globe, Type,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { toast } from 'sonner';

interface CustomizationSettings {
  primaryColor: string;
  accentColor: string;
  theme: 'light' | 'dark' | 'system';
  currency: string;
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  showOccupancy: boolean;
  showRevenue: boolean;
  autoPublishVacancy: boolean;
  notificationSound: boolean;
  compactView: boolean;
}

const DEFAULT_CUSTOM: CustomizationSettings = {
  primaryColor: '#0d9488',
  accentColor: '#f59e0b',
  theme: 'light',
  currency: 'INR',
  dateFormat: 'DD/MM/YYYY',
  showOccupancy: true,
  showRevenue: true,
  autoPublishVacancy: false,
  notificationSound: true,
  compactView: false,
};

const COLOR_PRESETS = [
  { label: 'Teal', value: '#0d9488', accent: '#f59e0b' },
  { label: 'Blue', value: '#2563eb', accent: '#8b5cf6' },
  { label: 'Green', value: '#16a34a', accent: '#eab308' },
  { label: 'Purple', value: '#7c3aed', accent: '#ec4899' },
  { label: 'Rose', value: '#e11d48', accent: '#f97316' },
  { label: 'Slate', value: '#475569', accent: '#06b6d4' },
];

const CURRENCIES = [
  { value: 'INR', label: 'INR (₹)', symbol: '₹' },
  { value: 'USD', label: 'USD ($)', symbol: '$' },
  { value: 'AED', label: 'AED (د.إ)', symbol: 'د.إ' },
  { value: 'GBP', label: 'GBP (£)', symbol: '£' },
];

const DATE_FORMATS = [
  { value: 'DD/MM/YYYY' as const, label: 'DD/MM/YYYY', example: '29/04/2026' },
  { value: 'MM/DD/YYYY' as const, label: 'MM/DD/YYYY', example: '04/29/2026' },
  { value: 'YYYY-MM-DD' as const, label: 'YYYY-MM-DD', example: '2026-04-29' },
];

export default function OwnerCustomize() {
  const { setCurrentView } = useAppStore();
  const [settings, setSettings] = useState<CustomizationSettings>(DEFAULT_CUSTOM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Load saved settings
  useEffect(() => {
    const saved = localStorage.getItem('stayeg_owner_customization');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setSettings({ ...DEFAULT_CUSTOM, ...parsed });
      } catch { /* use defaults */ }
    }
    authFetch('/api/owner-settings?section=customization')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.config) {
          setSettings({ ...DEFAULT_CUSTOM, ...data.config });
        }
      })
      .catch(() => { /* use local */ })
      .finally(() => setLoading(false));
  }, []);

  const saveSettings = async () => {
    setSaving(true);
    try {
      await authFetch('/api/owner-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ section: 'customization', config: settings }),
      });
      localStorage.setItem('stayeg_owner_customization', JSON.stringify(settings));
      toast.success('Customization settings saved!');
    } catch {
      toast.error('Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const updateSetting = <K extends keyof CustomizationSettings>(key: K, value: CustomizationSettings[K]) => {
    const updated = { ...settings, [key]: value };
    setSettings(updated);
    localStorage.setItem('stayeg_owner_customization', JSON.stringify(updated));
  };

  const applyColorPreset = (preset: typeof COLOR_PRESETS[number]) => {
    const updated = { ...settings, primaryColor: preset.value, accentColor: preset.accent };
    setSettings(updated);
    localStorage.setItem('stayeg_owner_customization', JSON.stringify(updated));
  };

  if (loading) {
    return (
      <div className="p-4 md:p-6 space-y-4">
        <div className="h-8 w-64 rounded-lg animate-pulse bg-muted" />
        <div className="h-48 rounded-xl animate-pulse bg-muted" />
        <div className="h-64 rounded-xl animate-pulse bg-muted" />
      </div>
    );
  }

  const themeOptions = [
    { value: 'light' as const, label: 'Light', icon: Sun, desc: 'Clean white background' },
    { value: 'dark' as const, label: 'Dark', icon: Moon, desc: 'Easy on the eyes' },
    { value: 'system' as const, label: 'System', icon: Monitor, desc: 'Follow your device' },
  ];

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => setCurrentView('OWNER_DASHBOARD')}>
          <ArrowLeft className="size-4" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-foreground">Customize</h1>
          <p className="text-muted-foreground mt-0.5">Personalize your dashboard look and feel</p>
        </div>
      </div>

      {/* Color Theme */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Palette className="size-4 text-brand-teal" />
            Color Theme
          </CardTitle>
          <CardDescription>Choose a color scheme for your dashboard</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
            {COLOR_PRESETS.map((preset) => (
              <button
                key={preset.label}
                onClick={() => applyColorPreset(preset)}
                className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all ${
                  settings.primaryColor === preset.value
                    ? 'border-brand-teal bg-brand-teal/10 shadow-sm'
                    : 'border-border hover:border-brand-teal/50'
                }`}
              >
                <div
                  className="size-10 rounded-full shadow-sm ring-2 ring-offset-2"
                  style={{
                    backgroundColor: preset.value,
                    boxShadow: settings.primaryColor === preset.value ? `0 0 0 2px white, 0 0 0 4px ${preset.value}` : undefined,
                  }}
                />
                <span className="text-xs font-medium text-foreground">{preset.label}</span>
                {settings.primaryColor === preset.value && (
                  <Check className="size-3.5 text-brand-teal" />
                )}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-xs">Custom Primary Color</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={settings.primaryColor}
                  onChange={(e) => updateSetting('primaryColor', e.target.value)}
                  className="w-10 h-10 rounded-lg border cursor-pointer"
                />
                <Input
                  value={settings.primaryColor}
                  onChange={(e) => updateSetting('primaryColor', e.target.value)}
                  className="flex-1 font-mono text-sm"
                  placeholder="#0d9488"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Custom Accent Color</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={settings.accentColor}
                  onChange={(e) => updateSetting('accentColor', e.target.value)}
                  className="w-10 h-10 rounded-lg border cursor-pointer"
                />
                <Input
                  value={settings.accentColor}
                  onChange={(e) => updateSetting('accentColor', e.target.value)}
                  className="flex-1 font-mono text-sm"
                  placeholder="#f59e0b"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Theme Mode */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Sun className="size-4 text-brand-teal" />
            Appearance
          </CardTitle>
          <CardDescription>Choose how your dashboard looks</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-2">
            {themeOptions.map((opt) => (
              <button
                key={opt.value}
                onClick={() => updateSetting('theme', opt.value)}
                className={`flex flex-col items-center gap-2 p-4 rounded-xl border transition-all ${
                  settings.theme === opt.value
                    ? 'border-brand-teal bg-brand-teal/10'
                    : 'border-border hover:border-brand-teal/50'
                }`}
              >
                <opt.icon className={`size-6 ${settings.theme === opt.value ? 'text-brand-teal' : 'text-muted-foreground'}`} />
                <span className="text-sm font-medium text-foreground">{opt.label}</span>
                <span className="text-[10px] text-muted-foreground">{opt.desc}</span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Display Options */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Eye className="size-4 text-brand-teal" />
            Display Options
          </CardTitle>
          <CardDescription>Control what information is shown on your dashboard</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1">
          <div className="flex items-center justify-between p-3 rounded-xl hover:bg-muted/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-50"><BarChart3 className="size-4 text-blue-600" /></div>
              <div>
                <p className="text-sm font-medium text-foreground">Show Occupancy Rate</p>
                <p className="text-xs text-muted-foreground">Display bed occupancy percentage on dashboard</p>
              </div>
            </div>
            <Switch
              checked={settings.showOccupancy}
              onCheckedChange={(v) => updateSetting('showOccupancy', v)}
            />
          </div>
          <div className="flex items-center justify-between p-3 rounded-xl hover:bg-muted/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-green-50"><DollarSign className="size-4 text-green-600" /></div>
              <div>
                <p className="text-sm font-medium text-foreground">Show Revenue</p>
                <p className="text-xs text-muted-foreground">Display monthly revenue on dashboard</p>
              </div>
            </div>
            <Switch
              checked={settings.showRevenue}
              onCheckedChange={(v) => updateSetting('showRevenue', v)}
            />
          </div>
          <div className="flex items-center justify-between p-3 rounded-xl hover:bg-muted/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-purple-50"><LayoutGrid className="size-4 text-purple-600" /></div>
              <div>
                <p className="text-sm font-medium text-foreground">Compact View</p>
                <p className="text-xs text-muted-foreground">Show more data in less space</p>
              </div>
            </div>
            <Switch
              checked={settings.compactView}
              onCheckedChange={(v) => updateSetting('compactView', v)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Automation */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Sparkles className="size-4 text-brand-teal" />
            Automation
          </CardTitle>
          <CardDescription>Configure automatic actions for your PG</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1">
          <div className="flex items-center justify-between p-3 rounded-xl hover:bg-muted/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-50"><Globe className="size-4 text-amber-600" /></div>
              <div>
                <p className="text-sm font-medium text-foreground">Auto-Publish Vacancy</p>
                <p className="text-xs text-muted-foreground">Automatically list vacant beds on StayEg when a bed becomes available</p>
              </div>
            </div>
            <Switch
              checked={settings.autoPublishVacancy}
              onCheckedChange={(v) => updateSetting('autoPublishVacancy', v)}
            />
          </div>
          <div className="flex items-center justify-between p-3 rounded-xl hover:bg-muted/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-teal-50"><Volume2 className="size-4 text-teal-600" /></div>
              <div>
                <p className="text-sm font-medium text-foreground">Notification Sound</p>
                <p className="text-xs text-muted-foreground">Play a sound when new notifications arrive</p>
              </div>
            </div>
            <Switch
              checked={settings.notificationSound}
              onCheckedChange={(v) => updateSetting('notificationSound', v)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Locale Settings */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Type className="size-4 text-brand-teal" />
            Locale Settings
          </CardTitle>
          <CardDescription>Currency and date format for your dashboard</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              <DollarSign className="size-3.5 text-muted-foreground" />
              Currency
            </Label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CURRENCIES.map((cur) => (
                <button
                  key={cur.value}
                  onClick={() => updateSetting('currency', cur.value)}
                  className={`px-3 py-2.5 rounded-lg text-sm font-medium transition-all border ${
                    settings.currency === cur.value
                      ? 'border-brand-teal bg-brand-teal/10 text-brand-teal'
                      : 'border-border text-muted-foreground hover:border-brand-teal/50 hover:text-foreground'
                  }`}
                >
                  {cur.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              <Calendar className="size-3.5 text-muted-foreground" />
              Date Format
            </Label>
            <div className="grid grid-cols-3 gap-2">
              {DATE_FORMATS.map((df) => (
                <button
                  key={df.value}
                  onClick={() => updateSetting('dateFormat', df.value)}
                  className={`px-3 py-2.5 rounded-lg text-sm transition-all border ${
                    settings.dateFormat === df.value
                      ? 'border-brand-teal bg-brand-teal/10 text-brand-teal'
                      : 'border-border text-muted-foreground hover:border-brand-teal/50 hover:text-foreground'
                  }`}
                >
                  <span className="font-mono text-xs block">{df.value}</span>
                  <span className="text-[10px] text-muted-foreground">e.g. {df.example}</span>
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Save Button */}
      <div className="sticky bottom-20 md:bottom-0 bg-background/90 backdrop-blur-sm py-3 -mx-4 px-4 md:-mx-6 md:px-6 border-t border-border/50">
        <div className="flex gap-3">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => {
              setSettings(DEFAULT_CUSTOM);
              localStorage.setItem('stayeg_owner_customization', JSON.stringify(DEFAULT_CUSTOM));
              toast.success('Settings reset to defaults');
            }}
          >
            <RefreshCw className="size-4 mr-2" />Reset
          </Button>
          <Button
            className="flex-[2] bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white"
            onClick={saveSettings}
            disabled={saving}
          >
            {saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Save className="size-4 mr-2" />}
            {saving ? 'Saving...' : 'Save Customization'}
          </Button>
        </div>
      </div>
    </div>
  );
}
