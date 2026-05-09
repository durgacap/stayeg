'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Palette, Clock, CreditCard, Home, FileText, MessageSquare, Users,
  Save, Loader2, ArrowLeft, Check, Plus, Trash2, GripVertical,
  Building2, BedDouble, LogIn, LogOut, Shield, Image as ImageIcon,
  Type, DollarSign, Bell,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { toast } from 'sonner';

interface PGCustomization {
  // Branding
  primaryColor: string;
  accentColor: string;
  displayName: string;
  tagline: string;
  logoUrl: string;
  // Rent Settings
  rentDueDay: number;
  gracePeriodDays: number;
  lateFeeAmount: number;
  lateFeeType: 'fixed' | 'percentage';
  // Payment Methods
  paymentMethods: {
    cash: boolean;
    upi: boolean;
    upiId: string;
    bankTransfer: boolean;
    bankName: string;
    bankAccount: string;
    bankIfsc: string;
    razorpay: boolean;
  };
  // Timing
  checkInTime: string;
  checkOutTime: string;
  officeHours: string;
  // House Rules
  houseRules: string[];
  autoReplyMessage: string;
  // Tenant Onboarding
  requireKYC: boolean;
  requireDeposit: boolean;
  depositAmount: number;
  minStayMonths: number;
  noticePeriodDays: number;
  // Display
  showPhone: boolean;
  showEmail: boolean;
  allowDirectBooking: boolean;
  autoApproveBookings: boolean;
}

const COLORS = [
  { name: 'Teal', value: '#0d9488' },
  { name: 'Emerald', value: '#059669' },
  { name: 'Blue', value: '#2563eb' },
  { name: 'Indigo', value: '#4f46e5' },
  { name: 'Purple', value: '#7c3aed' },
  { name: 'Rose', value: '#e11d48' },
  { name: 'Orange', value: '#ea580c' },
  { name: 'Amber', value: '#d97706' },
  { name: 'Slate', value: '#475569' },
  { name: 'Stone', value: '#78716c' },
];

const ACCENT_COLORS = [
  { name: 'Gold', value: '#d4a017' },
  { name: 'Coral', value: '#ff6b6b' },
  { name: 'Mint', value: '#6ee7b7' },
  { name: 'Sky', value: '#38bdf8' },
  { name: 'Lavender', value: '#a78bfa' },
  { name: 'Peach', value: '#fbbf24' },
];

const DEFAULT_RULES = [
  'No smoking inside the premises',
  'Maintain cleanliness in common areas',
  'Visitors allowed only during visiting hours (10 AM - 8 PM)',
  'No loud music after 10 PM',
  'Monthly rent to be paid before the 5th of every month',
  'Security deposit is refundable at the time of vacating',
  'Inform management 15 days before vacating',
  'Any damage to property will be charged',
];

const DEFAULT_CUSTOMIZATION: PGCustomization = {
  primaryColor: '#0d9488',
  accentColor: '#d4a017',
  displayName: '',
  tagline: '',
  logoUrl: '',
  rentDueDay: 5,
  gracePeriodDays: 3,
  lateFeeAmount: 200,
  lateFeeType: 'fixed',
  paymentMethods: {
    cash: true,
    upi: true,
    upiId: '',
    bankTransfer: false,
    bankName: '',
    bankAccount: '',
    bankIfsc: '',
    razorpay: false,
  },
  checkInTime: '12:00',
  checkOutTime: '10:00',
  officeHours: '9:00 AM - 7:00 PM',
  houseRules: [...DEFAULT_RULES],
  autoReplyMessage: 'Thank you for your interest in our PG! We will get back to you shortly. For urgent queries, please call us directly.',
  requireKYC: true,
  requireDeposit: true,
  depositAmount: 5000,
  minStayMonths: 1,
  noticePeriodDays: 15,
  showPhone: true,
  showEmail: false,
  allowDirectBooking: true,
  autoApproveBookings: false,
};

export default function OwnerCustomize() {
  const { setCurrentView, currentUser } = useAppStore();
  const [config, setConfig] = useState<PGCustomization>(DEFAULT_CUSTOMIZATION);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newRule, setNewRule] = useState('');

  useEffect(() => {
    const saved = localStorage.getItem('stayeg_customize_config');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setConfig({ ...DEFAULT_CUSTOMIZATION, ...parsed, paymentMethods: { ...DEFAULT_CUSTOMIZATION.paymentMethods, ...parsed.paymentMethods } });
      } catch { /* ignore */ }
    }
    authFetch(`/api/owner-settings?section=customize`)
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.config) {
          setConfig({ ...DEFAULT_CUSTOMIZATION, ...data.config, paymentMethods: { ...DEFAULT_CUSTOMIZATION.paymentMethods, ...data.config.paymentMethods } });
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const updateConfig = (updates: Partial<PGCustomization>) => {
    const newConfig = { ...config, ...updates };
    setConfig(newConfig);
    localStorage.setItem('stayeg_customize_config', JSON.stringify(newConfig));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await authFetch('/api/owner-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ section: 'customize', config }),
      });
      localStorage.setItem('stayeg_customize_config', JSON.stringify(config));
      toast.success('Customization settings saved!');
    } catch {
      toast.error('Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const addRule = () => {
    if (newRule.trim()) {
      updateConfig({ houseRules: [...config.houseRules, newRule.trim()] });
      setNewRule('');
    }
  };

  const removeRule = (index: number) => {
    updateConfig({ houseRules: config.houseRules.filter((_, i) => i !== index) });
  };

  const resetDefaults = () => {
    updateConfig(DEFAULT_CUSTOMIZATION);
    toast.success('Settings reset to defaults');
  };

  if (loading) {
    return (
      <div className="p-4 md:p-6 space-y-4">
        <div className="h-8 w-48 rounded-lg animate-pulse bg-muted" />
        <div className="h-64 rounded-xl animate-pulse bg-muted" />
        <div className="h-48 rounded-xl animate-pulse bg-muted" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => setCurrentView('OWNER_DASHBOARD')}>
          <ArrowLeft className="size-4" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-foreground">Customization</h1>
          <p className="text-muted-foreground mt-0.5">Personalize your PG settings, branding & policies</p>
        </div>
        <Button variant="outline" size="sm" onClick={resetDefaults} className="text-muted-foreground">
          Reset Defaults
        </Button>
      </div>

      {/* PG Branding */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Palette className="size-4 text-brand-teal" />
            PG Branding
          </CardTitle>
          <CardDescription>Customize how your PG appears to tenants</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>Display Name</Label>
            <Input
              placeholder="Your PG Brand Name (optional)"
              value={config.displayName}
              onChange={(e) => updateConfig({ displayName: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label>Tagline / Slogan</Label>
            <Input
              placeholder="e.g., Your Home Away From Home"
              value={config.tagline}
              onChange={(e) => updateConfig({ tagline: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label>Logo URL</Label>
            <Input
              placeholder="https://example.com/logo.png"
              value={config.logoUrl}
              onChange={(e) => updateConfig({ logoUrl: e.target.value })}
            />
          </div>

          <Separator />

          {/* Primary Color */}
          <div>
            <Label className="mb-2 block">Primary Color</Label>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((color) => (
                <button
                  key={color.value}
                  onClick={() => updateConfig({ primaryColor: color.value })}
                  className={`relative size-8 rounded-full border-2 transition-all hover:scale-110 ${
                    config.primaryColor === color.value ? 'border-foreground ring-2 ring-foreground/20 scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: color.value }}
                  title={color.name}
                >
                  {config.primaryColor === color.value && (
                    <Check className="size-3.5 text-white absolute inset-0 m-auto" />
                  )}
                </button>
              ))}
              <div className="flex items-center gap-2 ml-1">
                <Input
                  type="color"
                  value={config.primaryColor}
                  onChange={(e) => updateConfig({ primaryColor: e.target.value })}
                  className="size-8 w-8 p-0 border-0 cursor-pointer"
                />
                <span className="text-xs text-muted-foreground">{config.primaryColor}</span>
              </div>
            </div>
          </div>

          {/* Accent Color */}
          <div>
            <Label className="mb-2 block">Accent Color</Label>
            <div className="flex flex-wrap gap-2">
              {ACCENT_COLORS.map((color) => (
                <button
                  key={color.value}
                  onClick={() => updateConfig({ accentColor: color.value })}
                  className={`relative size-8 rounded-full border-2 transition-all hover:scale-110 ${
                    config.accentColor === color.value ? 'border-foreground ring-2 ring-foreground/20 scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: color.value }}
                  title={color.name}
                >
                  {config.accentColor === color.value && (
                    <Check className="size-3.5 text-white absolute inset-0 m-auto" />
                  )}
                </button>
              ))}
              <div className="flex items-center gap-2 ml-1">
                <Input
                  type="color"
                  value={config.accentColor}
                  onChange={(e) => updateConfig({ accentColor: e.target.value })}
                  className="size-8 w-8 p-0 border-0 cursor-pointer"
                />
                <span className="text-xs text-muted-foreground">{config.accentColor}</span>
              </div>
            </div>
          </div>

          {/* Preview */}
          <div className="p-4 rounded-xl border border-border bg-muted/30">
            <p className="text-xs text-muted-foreground mb-2 font-medium">Preview</p>
            <div className="flex items-center gap-3">
              {config.logoUrl ? (
                <img src={config.logoUrl} alt="Logo" className="size-10 rounded-lg object-cover" />
              ) : (
                <div className="size-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: config.primaryColor }}>
                  <Building2 className="size-5 text-white" />
                </div>
              )}
              <div>
                <p className="font-bold text-sm text-foreground">{config.displayName || 'Your PG Name'}</p>
                <p className="text-xs text-muted-foreground">{config.tagline || 'Your tagline here'}</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Rent & Payment Settings */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <DollarSign className="size-4 text-brand-teal" />
            Rent & Payment Settings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="space-y-2">
              <Label>Rent Due Day</Label>
              <Input
                type="number"
                min={1}
                max={31}
                value={config.rentDueDay}
                onChange={(e) => updateConfig({ rentDueDay: parseInt(e.target.value) || 5 })}
                className="text-center"
              />
              <p className="text-[10px] text-muted-foreground">of every month</p>
            </div>
            <div className="space-y-2">
              <Label>Grace Period</Label>
              <Input
                type="number"
                min={0}
                max={15}
                value={config.gracePeriodDays}
                onChange={(e) => updateConfig({ gracePeriodDays: parseInt(e.target.value) || 0 })}
                className="text-center"
              />
              <p className="text-[10px] text-muted-foreground">days after due date</p>
            </div>
            <div className="space-y-2">
              <Label>Late Fee</Label>
              <Input
                type="number"
                min={0}
                value={config.lateFeeAmount}
                onChange={(e) => updateConfig({ lateFeeAmount: parseInt(e.target.value) || 0 })}
                className="text-center"
              />
              <p className="text-[10px] text-muted-foreground">{config.lateFeeType === 'fixed' ? 'flat amount' : '% of rent'}</p>
            </div>
            <div className="space-y-2">
              <Label>Late Fee Type</Label>
              <div className="flex rounded-lg border border-border overflow-hidden">
                <button
                  onClick={() => updateConfig({ lateFeeType: 'fixed' })}
                  className={`flex-1 py-2 text-xs font-medium transition-colors ${config.lateFeeType === 'fixed' ? 'bg-brand-teal text-white' : 'bg-background text-muted-foreground'}`}
                >
                  Fixed (₹)
                </button>
                <button
                  onClick={() => updateConfig({ lateFeeType: 'percentage' })}
                  className={`flex-1 py-2 text-xs font-medium transition-colors ${config.lateFeeType === 'percentage' ? 'bg-brand-teal text-white' : 'bg-background text-muted-foreground'}`}
                >
                  Percentage (%)
                </button>
              </div>
            </div>
          </div>

          <Separator />

          {/* Payment Methods */}
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Accepted Payment Methods</p>
            <div className="space-y-3">
              {/* Cash */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-green-50 text-green-600"><DollarSign className="size-4" /></div>
                  <div>
                    <p className="text-sm font-medium text-foreground">Cash</p>
                    <p className="text-xs text-muted-foreground">Accept cash payments</p>
                  </div>
                </div>
                <Switch checked={config.paymentMethods.cash} onCheckedChange={(c) => updateConfig({ paymentMethods: { ...config.paymentMethods, cash: c } })} />
              </div>

              {/* UPI */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-purple-50 text-purple-600"><CreditCard className="size-4" /></div>
                  <div>
                    <p className="text-sm font-medium text-foreground">UPI</p>
                    <p className="text-xs text-muted-foreground">Google Pay, PhonePe, Paytm, etc.</p>
                  </div>
                </div>
                <Switch checked={config.paymentMethods.upi} onCheckedChange={(c) => updateConfig({ paymentMethods: { ...config.paymentMethods, upi: c } })} />
              </div>
              {config.paymentMethods.upi && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="pl-10">
                  <Label className="text-xs">UPI ID</Label>
                  <Input
                    placeholder="yourname@upi"
                    value={config.paymentMethods.upiId}
                    onChange={(e) => updateConfig({ paymentMethods: { ...config.paymentMethods, upiId: e.target.value } })}
                    className="mt-1"
                  />
                </motion.div>
              )}

              {/* Bank Transfer */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600"><Building2 className="size-4" /></div>
                  <div>
                    <p className="text-sm font-medium text-foreground">Bank Transfer (NEFT/IMPS)</p>
                    <p className="text-xs text-muted-foreground">Direct bank transfer</p>
                  </div>
                </div>
                <Switch checked={config.paymentMethods.bankTransfer} onCheckedChange={(c) => updateConfig({ paymentMethods: { ...config.paymentMethods, bankTransfer: c } })} />
              </div>
              {config.paymentMethods.bankTransfer && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="pl-10 space-y-2">
                  <div>
                    <Label className="text-xs">Bank Name</Label>
                    <Input placeholder="State Bank of India" value={config.paymentMethods.bankName} onChange={(e) => updateConfig({ paymentMethods: { ...config.paymentMethods, bankName: e.target.value } })} className="mt-1" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">Account Number</Label>
                      <Input placeholder="1234567890" value={config.paymentMethods.bankAccount} onChange={(e) => updateConfig({ paymentMethods: { ...config.paymentMethods, bankAccount: e.target.value } })} className="mt-1" />
                    </div>
                    <div>
                      <Label className="text-xs">IFSC Code</Label>
                      <Input placeholder="SBIN0001234" value={config.paymentMethods.bankIfsc} onChange={(e) => updateConfig({ paymentMethods: { ...config.paymentMethods, bankIfsc: e.target.value.toUpperCase() } })} className="mt-1" />
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Razorpay */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600"><Shield className="size-4" /></div>
                  <div>
                    <p className="text-sm font-medium text-foreground">Razorpay Online</p>
                    <p className="text-xs text-muted-foreground">Accept online card, UPI & netbanking payments</p>
                  </div>
                </div>
                <Switch checked={config.paymentMethods.razorpay} onCheckedChange={(c) => updateConfig({ paymentMethods: { ...config.paymentMethods, razorpay: c } })} />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Timing & Schedule */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Clock className="size-4 text-brand-teal" />
            Timing & Schedule
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5"><LogIn className="size-3.5 text-green-600" />Check-in Time</Label>
              <Input
                type="time"
                value={config.checkInTime}
                onChange={(e) => updateConfig({ checkInTime: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5"><LogOut className="size-3.5 text-red-600" />Check-out Time</Label>
              <Input
                type="time"
                value={config.checkOutTime}
                onChange={(e) => updateConfig({ checkOutTime: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5"><Clock className="size-3.5" />Office Hours</Label>
            <Input
              placeholder="9:00 AM - 7:00 PM"
              value={config.officeHours}
              onChange={(e) => updateConfig({ officeHours: e.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      {/* House Rules */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Home className="size-4 text-brand-teal" />
            House Rules
          </CardTitle>
          <CardDescription>Rules displayed to tenants on your PG listing</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {config.houseRules.map((rule, index) => (
              <div key={index} className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/50 group">
                <span className="size-5 rounded-full bg-brand-teal/10 text-brand-teal text-[10px] font-bold flex items-center justify-center shrink-0">
                  {index + 1}
                </span>
                <p className="flex-1 text-sm text-foreground">{rule}</p>
                <button
                  onClick={() => removeRule(index)}
                  className="p-1 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 opacity-0 group-hover:opacity-100 transition-all"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Add a new rule..."
              value={newRule}
              onChange={(e) => setNewRule(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addRule()}
            />
            <Button variant="outline" size="icon" onClick={addRule} disabled={!newRule.trim()}>
              <Plus className="size-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Auto Reply & Onboarding */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <MessageSquare className="size-4 text-brand-teal" />
            Auto Reply & Tenant Onboarding
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>Auto-Reply Message</Label>
            <Textarea
              placeholder="Message sent when tenants inquire about your PG..."
              value={config.autoReplyMessage}
              onChange={(e) => updateConfig({ autoReplyMessage: e.target.value })}
              rows={3}
            />
          </div>

          <Separator />

          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Onboarding Requirements</p>
            <div className="space-y-1">
              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600"><Shield className="size-4" /></div>
                  <div>
                    <p className="text-sm font-medium text-foreground">Require KYC Verification</p>
                    <p className="text-xs text-muted-foreground">Ask for ID proof during onboarding</p>
                  </div>
                </div>
                <Switch checked={config.requireKYC} onCheckedChange={(c) => updateConfig({ requireKYC: c })} />
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600"><DollarSign className="size-4" /></div>
                  <div>
                    <p className="text-sm font-medium text-foreground">Require Security Deposit</p>
                    <p className="text-xs text-muted-foreground">Collect deposit before move-in</p>
                  </div>
                </div>
                <Switch checked={config.requireDeposit} onCheckedChange={(c) => updateConfig({ requireDeposit: c })} />
              </div>
              {config.requireDeposit && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="pl-10">
                  <Label className="text-xs">Security Deposit Amount (₹)</Label>
                  <Input
                    type="number"
                    placeholder="5000"
                    value={config.depositAmount}
                    onChange={(e) => updateConfig({ depositAmount: parseInt(e.target.value) || 0 })}
                    className="mt-1 w-40"
                  />
                </motion.div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Minimum Stay</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={config.minStayMonths}
                  onChange={(e) => updateConfig({ minStayMonths: parseInt(e.target.value) || 1 })}
                  className="w-20 text-center"
                />
                <span className="text-sm text-muted-foreground">month(s)</span>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Notice Period</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={7}
                  max={90}
                  value={config.noticePeriodDays}
                  onChange={(e) => updateConfig({ noticePeriodDays: parseInt(e.target.value) || 15 })}
                  className="w-20 text-center"
                />
                <span className="text-sm text-muted-foreground">days</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Display & Booking Settings */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Users className="size-4 text-brand-teal" />
            Display & Booking Settings
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-1">
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
              <div>
                <p className="text-sm font-medium text-foreground">Show Phone Number</p>
                <p className="text-xs text-muted-foreground">Display your phone on PG listing</p>
              </div>
              <Switch checked={config.showPhone} onCheckedChange={(c) => updateConfig({ showPhone: c })} />
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
              <div>
                <p className="text-sm font-medium text-foreground">Show Email Address</p>
                <p className="text-xs text-muted-foreground">Display your email on PG listing</p>
              </div>
              <Switch checked={config.showEmail} onCheckedChange={(c) => updateConfig({ showEmail: c })} />
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
              <div>
                <p className="text-sm font-medium text-foreground">Allow Direct Booking</p>
                <p className="text-xs text-muted-foreground">Tenants can book without approval</p>
              </div>
              <Switch checked={config.allowDirectBooking} onCheckedChange={(c) => updateConfig({ allowDirectBooking: c })} />
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
              <div>
                <p className="text-sm font-medium text-foreground">Auto-Approve Bookings</p>
                <p className="text-xs text-muted-foreground">Automatically approve new bookings</p>
              </div>
              <Switch checked={config.autoApproveBookings} onCheckedChange={(c) => updateConfig({ autoApproveBookings: c })} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Save Button */}
      <div className="sticky bottom-20 md:bottom-0 bg-background/90 backdrop-blur-sm py-3 -mx-4 px-4 md:-mx-6 md:px-6 border-t border-border/50">
        <Button
          className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Save className="size-4 mr-2" />}
          {saving ? 'Saving...' : 'Save Customization Settings'}
        </Button>
      </div>
    </div>
  );
}
