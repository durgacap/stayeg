'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  User, Building2, Phone, Shield, HelpCircle, LogOut,
  ChevronRight, CheckCircle, Bell, Globe, MessageCircle,
  CreditCard, Star, Lock, Info, Mail, Send, Loader2, Sparkles,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from '@/components/ui/sheet';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { useAppStore } from '@/store/use-app-store';

// ---------------------------------------------------------------------------
// localStorage helpers
// ---------------------------------------------------------------------------
function lsGet<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function lsSet(key: string, value: unknown) {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

// ---------------------------------------------------------------------------
// Notification Settings Sheet
// ---------------------------------------------------------------------------
function NotificationSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const defaultSettings = {
    rentReminders: true,
    paymentUpdates: true,
    complaintUpdates: true,
    promotional: false,
  };
  const [settings, setSettings] = useState(() => lsGet('stayeg_notif_settings', defaultSettings));

  const toggle = (key: keyof typeof settings) => {
    const next = { ...settings, [key]: !settings[key] };
    setSettings(next);
    lsSet('stayeg_notif_settings', next);
  };

  const currentSettings = open ? lsGet('stayeg_notif_settings', settings) : settings;

  const items = [
    { key: 'rentReminders' as const, label: 'Rent Due Reminders', desc: 'Get notified before rent is due' },
    { key: 'paymentUpdates' as const, label: 'Payment Updates', desc: 'Payment confirmations & receipts' },
    { key: 'complaintUpdates' as const, label: 'Complaint Updates', desc: 'Status changes on your complaints' },
    { key: 'promotional' as const, label: 'Promotional', desc: 'Offers, tips, and announcements' },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[80vh] rounded-t-2xl">
        <SheetHeader>
          <SheetTitle>Notification Settings</SheetTitle>
          <SheetDescription>Choose what you want to be notified about</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 mt-4">
          {items.map((item) => (
            <div key={item.key} className="flex items-center justify-between gap-3">
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">{item.label}</p>
                <p className="text-xs text-muted-foreground">{item.desc}</p>
              </div>
              <Switch checked={currentSettings[item.key]} onCheckedChange={() => toggle(item.key)} />
            </div>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Subscription Dialog
// ---------------------------------------------------------------------------
function SubscriptionDialog({ open, onOpenChange, onUpgrade }: { open: boolean; onOpenChange: (v: boolean) => void; onUpgrade: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm mx-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Subscription Plan</DialogTitle>
          <DialogDescription>Manage your StayEg plan</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          {/* Current Plan */}
          <div className="rounded-xl border-2 border-brand-teal bg-brand-teal/5 p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Sparkles className="size-5 text-brand-teal" />
                <span className="font-bold text-foreground">Free Plan</span>
              </div>
              <Badge className="bg-brand-teal/10 text-brand-teal border-0 text-xs">Current</Badge>
            </div>
            <p className="text-2xl font-bold text-foreground mb-1">₹0<span className="text-sm font-normal text-muted-foreground">/month</span></p>
            <ul className="space-y-1 mt-3">
              {['Up to 25 tenants', 'WhatsApp messaging', 'Basic rent tracking', 'In-app support'].map((f) => (
                <li key={f} className="flex items-center gap-2 text-xs text-muted-foreground">
                  <CheckCircle className="size-3 text-brand-teal shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
          </div>

          {/* Pro Plan */}
          <div className="rounded-xl border border-muted p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-foreground">Pro Plan</span>
              <Badge className="bg-amber-500/10 text-amber-600 border-0 text-xs">Popular</Badge>
            </div>
            <p className="text-2xl font-bold text-foreground mb-1">₹499<span className="text-sm font-normal text-muted-foreground">/month</span></p>
            <ul className="space-y-1 mt-3">
              {['Unlimited tenants', 'AI message drafting', 'Advanced analytics', 'Priority support', 'Custom branding'].map((f) => (
                <li key={f} className="flex items-center gap-2 text-xs text-muted-foreground">
                  <CheckCircle className="size-3 text-amber-500 shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => { onUpgrade(); onOpenChange(false); }} className="w-full rounded-xl h-11">
            <Sparkles className="size-4 mr-2" />
            Upgrade to Pro
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Language Dialog
// ---------------------------------------------------------------------------
const LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिंदी' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
];

function LanguageDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void; onPick?: (lang: string) => void }) {
  const [selected, setSelected] = useState(() => lsGet('stayeg_language', 'en'));

  const handlePick = () => {
    const lang = LANGUAGES.find((l) => l.code === selected);
    lsSet('stayeg_language', selected);
    onOpenChange(false);
    return lang?.label || 'English';
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm mx-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Choose Language</DialogTitle>
          <DialogDescription>Select your preferred language</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 mt-2">
          {LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              onClick={() => setSelected(lang.code)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-colors text-left min-h-[48px] ${
                selected === lang.code
                  ? 'border-brand-teal bg-brand-teal/5'
                  : 'border-muted hover:bg-muted/50'
              }`}
            >
              <span className="flex-1 text-sm font-medium text-foreground">{lang.label}</span>
              <span className="text-xs text-muted-foreground">{lang.native}</span>
              {selected === lang.code && <CheckCircle className="size-4 text-brand-teal" />}
            </button>
          ))}
        </div>
        <DialogFooter>
          <Button onClick={handlePick} className="w-full rounded-xl h-11">
            Save Language
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Privacy & Security Dialog
// ---------------------------------------------------------------------------
function PrivacyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [settings, setSettings] = useState(() => lsGet('stayeg_privacy_settings', {
    profileVisible: true,
    showPhone: true,
    showEmail: false,
    onlineStatus: true,
  }));

  const toggle = (key: keyof typeof settings) => {
    const next = { ...settings, [key]: !settings[key] };
    setSettings(next);
    lsSet('stayeg_privacy_settings', next);
  };

  const items = [
    { key: 'profileVisible' as const, label: 'Profile Visible', desc: 'Others can see your profile' },
    { key: 'showPhone' as const, label: 'Show Phone Number', desc: 'Display phone on your profile' },
    { key: 'showEmail' as const, label: 'Show Email', desc: 'Display email on your profile' },
    { key: 'onlineStatus' as const, label: 'Online Status', desc: 'Show when you are active' },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm mx-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Privacy & Security</DialogTitle>
          <DialogDescription>Control who can see your information</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          {items.map((item) => (
            <div key={item.key} className="flex items-center justify-between gap-3">
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">{item.label}</p>
                <p className="text-xs text-muted-foreground">{item.desc}</p>
              </div>
              <Switch checked={settings[item.key]} onCheckedChange={() => toggle(item.key)} />
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} className="w-full rounded-xl h-11" variant="outline">
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Rating Dialog
// ---------------------------------------------------------------------------
function RatingDialog({ open, onOpenChange, onSubmit }: { open: boolean; onOpenChange: (v: boolean) => void; onSubmit: (rating: number) => void }) {
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [prevOpen, setPrevOpen] = useState(open);
  if (open && !prevOpen) setRating(0);
  if (open !== prevOpen) setPrevOpen(open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm mx-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-center">Rate StayEg</DialogTitle>
          <DialogDescription className="text-center">
            How would you rate your experience?
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-center gap-2 py-4">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              onMouseEnter={() => setHovered(star)}
              onMouseLeave={() => setHovered(0)}
              onClick={() => setRating(star)}
              className="p-1 transition-transform active:scale-90"
              aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
            >
              <Star
                className={`size-10 transition-colors ${
                  star <= (hovered || rating)
                    ? 'text-amber-400 fill-amber-400'
                    : 'text-muted-foreground/30'
                }`}
              />
            </button>
          ))}
        </div>
        {rating > 0 && (
          <p className="text-center text-sm text-muted-foreground mb-2">
            {rating === 1 && 'Poor'}
            {rating === 2 && 'Fair'}
            {rating === 3 && 'Good'}
            {rating === 4 && 'Very Good'}
            {rating === 5 && 'Excellent'}
          </p>
        )}
        <DialogFooter>
          <Button
            onClick={() => { onSubmit(rating); onOpenChange(false); }}
            disabled={rating === 0}
            className="w-full rounded-xl h-11"
          >
            Submit Rating
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Contact Support Dialog
// ---------------------------------------------------------------------------
function ContactSupportDialog({ open, onOpenChange, onSubmit }: { open: boolean; onOpenChange: (v: boolean) => void; onSubmit: (message: string) => void }) {
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);
  if (open && !prevOpen) setMessage('');
  if (open !== prevOpen) setPrevOpen(open);

  const handleSubmit = async () => {
    if (!message.trim()) return;
    setSending(true);
    await onSubmit(message.trim());
    setSending(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm mx-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Contact Support</DialogTitle>
          <DialogDescription>We&apos;re here to help you</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          {/* Support info */}
          <div className="space-y-2">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/50">
              <Mail className="size-4 text-brand-teal shrink-0" />
              <div>
                <p className="text-xs text-muted-foreground">Email</p>
                <p className="text-sm font-medium text-foreground">support@stayeg.in</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/50">
              <Phone className="size-4 text-brand-teal shrink-0" />
              <div>
                <p className="text-xs text-muted-foreground">Phone</p>
                <p className="text-sm font-medium text-foreground">+91-1800-123-STAY</p>
              </div>
            </div>
          </div>
          <Separator />
          <div className="space-y-2">
            <Label htmlFor="support-msg">Message</Label>
            <Textarea
              id="support-msg"
              placeholder="Describe your issue or question..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={4}
              className="rounded-xl resize-none"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            onClick={handleSubmit}
            disabled={!message.trim() || sending}
            className="w-full rounded-xl h-11"
          >
            {sending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Send className="size-4 mr-2" />}
            Send Message
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Main Settings Screen
// ---------------------------------------------------------------------------
export default function SettingsScreen() {
  const { currentUser, currentRole, whatsappNumber, whatsappVerified, logout, setCurrentView, showToast } = useAppStore();

  // Dialog states
  const [notifOpen, setNotifOpen] = useState(false);
  const [subOpen, setSubOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  // Language display from localStorage
  const code = lsGet<string>('stayeg_language', 'en');
  const langObj = LANGUAGES.find((l) => l.code === code);
  const languageDisplay = langObj?.label || 'English';

  const roleLabel = currentRole === 'TENANT' ? 'Tenant' : currentRole === 'VENDOR' ? 'Vendor' : 'PG Owner';
  const appTagline = currentRole === 'TENANT' ? 'Made with care for Tenants' : currentRole === 'VENDOR' ? 'Made with care for Vendors' : 'Made with care for PG Owners';

  const handleLogout = () => {
    logout();
    showToast('Logged out successfully');
  };

  const handleShowGuide = () => {
    setCurrentView('HELP_GUIDE');
  };

  const handleWhatsAppSetup = () => {
    setCurrentView('WHATSAPP_SETUP');
  };

  const handleUpgrade = () => {
    showToast('Upgrade request received! Our team will contact you shortly.');
  };

  const handleRateSubmit = (rating: number) => {
    lsSet('stayeg_rating', { value: rating, date: new Date().toISOString() });
    showToast(`Thank you for rating us ${rating} star${rating > 1 ? 's' : ''}! 🎉`);
  };

  const handleSupportSubmit = async (message: string) => {
    try {
      const res = await fetch('/api/messages/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser?.id || 'unknown',
          recipientType: 'all',
          title: 'Support Request',
          message,
          channel: 'in_app',
        }),
      });
      if (res.ok) {
        showToast('Message sent! We\'ll get back to you soon.');
      } else {
        showToast('Failed to send. Please email support@stayeg.in');
      }
    } catch {
      showToast('Network error. Please try again later.');
    }
  };

  const profileItems = [
    { icon: User, label: 'Full Name', value: currentUser?.name || 'Rajesh Kumar' },
    { icon: Phone, label: 'Phone', value: currentUser?.phone?.replace('+91', '') || '98765 43210' },
    { icon: Building2, label: 'Email', value: currentUser?.email || 'rajesh@stayeg.in' },
  ];

  const menuItems = [
    {
      icon: Phone,
      label: 'WhatsApp Number',
      value: whatsappVerified ? 'Verified' : 'Not set',
      badge: whatsappVerified ? 'verified' : 'warning',
      action: handleWhatsAppSetup,
    },
    { icon: Bell, label: 'Notifications', value: 'On', action: () => setNotifOpen(true) },
    { icon: CreditCard, label: 'Subscription', value: 'Free Plan', action: () => setSubOpen(true) },
    { icon: Globe, label: 'Language', value: languageDisplay, action: () => setLangOpen(true) },
    { icon: Lock, label: 'Privacy & Security', value: '', action: () => setPrivacyOpen(true) },
    { icon: Star, label: 'Rate StayEg', value: '', action: () => setRateOpen(true) },
    { icon: HelpCircle, label: 'Help & User Guide', action: handleShowGuide },
    { icon: MessageCircle, label: 'Contact Support', value: '', action: () => setSupportOpen(true) },
    { icon: Info, label: 'About StayEg', value: 'v1.0.0' },
  ];

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Profile Card */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-5 text-center">
            <Avatar className="size-20 mx-auto mb-3">
              <AvatarImage src={currentUser?.avatar} alt={currentUser?.name} />
              <AvatarFallback className="bg-brand-teal/10 text-brand-teal text-2xl font-bold">
                {currentUser?.name?.charAt(0) || 'R'}
              </AvatarFallback>
            </Avatar>
            <h2 className="text-lg font-bold text-foreground">{currentUser?.name || 'User'}</h2>
            <p className="text-sm text-muted-foreground">{roleLabel}</p>
            <div className="flex items-center justify-center gap-2 mt-2">
              <Badge className="bg-brand-teal/10 text-brand-teal hover:bg-brand-teal/20 text-xs">Free Plan</Badge>
              {whatsappVerified && (
                <Badge className="bg-green-500/10 text-green-600 hover:bg-green-500/20 text-xs">
                  <CheckCircle className="size-3 mr-1" />
                  WhatsApp
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Settings Menu */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-0">
            {menuItems.map((item, i) => (
              <div key={item.label}>
                <button
                  onClick={item.action ? item.action : () => showToast(`${item.label} — Coming soon!`)}
                  className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-muted/50 transition-colors min-h-[52px] text-left"
                >
                  <div className="size-9 rounded-xl bg-muted flex items-center justify-center shrink-0">
                    <item.icon className="size-4 text-muted-foreground" />
                  </div>
                  <span className="flex-1 text-sm text-foreground">{item.label}</span>
                  {item.badge === 'verified' && (
                    <Badge className="bg-emerald-500/10 text-emerald-600 text-[10px] mr-1">
                      <CheckCircle className="size-3 mr-1" />
                      Verified
                    </Badge>
                  )}
                  {item.badge === 'warning' && (
                    <Badge className="bg-amber-500/10 text-amber-600 text-[10px] mr-1">
                      Setup
                    </Badge>
                  )}
                  {item.value && !item.badge && (
                    <span className="text-xs text-muted-foreground mr-2">{item.value}</span>
                  )}
                  <ChevronRight className="size-4 text-muted-foreground/50" />
                </button>
                {i < menuItems.length - 1 && <Separator className="ml-16" />}
              </div>
            ))}
          </CardContent>
        </Card>
      </motion.div>

      {/* Logout */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <Button
          onClick={handleLogout}
          variant="outline"
          className="w-full h-12 rounded-xl font-semibold text-red-500 border-red-200 hover:bg-red-500/5 hover:text-red-500 min-h-[48px]"
        >
          <LogOut className="size-4 mr-2" />
          Logout
        </Button>
      </motion.div>

      {/* App Version */}
      <p className="text-center text-xs text-muted-foreground pb-4">
        StayEg v1.0.0 · {appTagline}
      </p>

      {/* Dialogs & Sheets */}
      <NotificationSheet open={notifOpen} onOpenChange={setNotifOpen} />
      <SubscriptionDialog open={subOpen} onOpenChange={setSubOpen} onUpgrade={handleUpgrade} />
      <LanguageDialog open={langOpen} onOpenChange={setLangOpen} />
      <PrivacyDialog open={privacyOpen} onOpenChange={setPrivacyOpen} />
      <RatingDialog open={rateOpen} onOpenChange={setRateOpen} onSubmit={handleRateSubmit} />
      <ContactSupportDialog open={supportOpen} onOpenChange={setSupportOpen} onSubmit={handleSupportSubmit} />
    </div>
  );
}
