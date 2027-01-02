'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MessageCircle, MessageSquare, Phone, Check, Loader2, ArrowLeft, Send, Eye, EyeOff,
  Clock, AlertTriangle, Bell, BellOff, Users, CreditCard, Shield,
  Sparkles, RefreshCw, ChevronDown, ChevronUp, Info, ExternalLink,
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

interface WhatsAppConfig {
  enabled: boolean;
  businessPhone: string;
  notifications: {
    rentReminder: boolean;
    newBooking: boolean;
    complaintUpdate: boolean;
    paymentConfirm: boolean;
    tenantWelcome: boolean;
    overdueAlert: boolean;
  };
  templates: {
    rentReminder: string;
    bookingConfirm: string;
    welcomeMessage: string;
    complaintUpdate: string;
    overdueNotice: string;
  };
  autoSend: boolean;
  reminderDays: number;
}

const DEFAULT_CONFIG: WhatsAppConfig = {
  enabled: false,
  businessPhone: '',
  notifications: {
    rentReminder: true,
    newBooking: true,
    complaintUpdate: true,
    paymentConfirm: true,
    tenantWelcome: true,
    overdueAlert: true,
  },
  templates: {
    rentReminder: 'Hi {tenant_name}, your rent of {amount} for {month} is due on {due_date}. Please pay at the earliest. - {owner_name}, {pg_name}',
    bookingConfirm: 'Hi {tenant_name}, your booking at {pg_name} has been confirmed! Room: {room_code}, Bed: {bed_number}. Check-in: {check_in_date}. Welcome!',
    welcomeMessage: 'Welcome to {pg_name}, {tenant_name}! 🎉 We are glad to have you. For any queries, contact: {owner_phone}. Enjoy your stay!',
    complaintUpdate: 'Hi {tenant_name}, your complaint "{complaint_title}" at {pg_name} has been updated. Status: {status}. {resolution_note}',
    overdueNotice: 'URGENT: Hi {tenant_name}, your rent of {amount} for {month} at {pg_name} is overdue by {overdue_days} days. Late fee: {late_fee}. Please pay immediately.',
  },
  autoSend: false,
  reminderDays: 3,
};

const TEMPLATE_VARIABLES: Record<string, { label: string; desc: string }[]> = {
  rentReminder: [
    { label: '{tenant_name}', desc: 'Tenant full name' },
    { label: '{amount}', desc: 'Rent amount (₹)' },
    { label: '{month}', desc: 'Month name' },
    { label: '{due_date}', desc: 'Due date' },
    { label: '{owner_name}', desc: 'Owner name' },
    { label: '{pg_name}', desc: 'PG name' },
  ],
  bookingConfirm: [
    { label: '{tenant_name}', desc: 'Tenant full name' },
    { label: '{pg_name}', desc: 'PG name' },
    { label: '{room_code}', desc: 'Room code' },
    { label: '{bed_number}', desc: 'Bed number' },
    { label: '{check_in_date}', desc: 'Check-in date' },
  ],
  welcomeMessage: [
    { label: '{pg_name}', desc: 'PG name' },
    { label: '{tenant_name}', desc: 'Tenant full name' },
    { label: '{owner_phone}', desc: 'Owner phone number' },
  ],
  complaintUpdate: [
    { label: '{tenant_name}', desc: 'Tenant full name' },
    { label: '{complaint_title}', desc: 'Complaint title' },
    { label: '{pg_name}', desc: 'PG name' },
    { label: '{status}', desc: 'Current status' },
    { label: '{resolution_note}', desc: 'Resolution note' },
  ],
  overdueNotice: [
    { label: '{tenant_name}', desc: 'Tenant full name' },
    { label: '{amount}', desc: 'Rent amount (₹)' },
    { label: '{month}', desc: 'Month name' },
    { label: '{pg_name}', desc: 'PG name' },
    { label: '{overdue_days}', desc: 'Days overdue' },
    { label: '{late_fee}', desc: 'Late fee amount' },
  ],
};

export default function WhatsAppSettings() {
  const { setCurrentView, goBack, currentUser } = useAppStore();
  const [config, setConfig] = useState<WhatsAppConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expandedTemplate, setExpandedTemplate] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  // Load saved config
  useEffect(() => {
    const saved = localStorage.getItem('stayeg_whatsapp_config');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setConfig({ ...DEFAULT_CONFIG, ...parsed });
      } catch { /* use defaults */ }
    }
    // Also try loading from server
    authFetch(`/api/owner-settings?section=whatsapp`)
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.config) {
          setConfig({ ...DEFAULT_CONFIG, ...data.config });
        }
      })
      .catch(() => { /* use local */ })
      .finally(() => setLoading(false));
  }, []);

  const saveConfig = useCallback(async (newConfig: WhatsAppConfig) => {
    setConfig(newConfig);
    localStorage.setItem('stayeg_whatsapp_config', JSON.stringify(newConfig));
    // Sync to server
    try {
      await authFetch('/api/owner-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ section: 'whatsapp', config: newConfig }),
      });
    } catch { /* local save is fine */ }
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await authFetch('/api/owner-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ section: 'whatsapp', config: config }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || 'Failed to save settings');
      }
      localStorage.setItem('stayeg_whatsapp_config', JSON.stringify(config));
      toast.success('WhatsApp settings saved successfully!');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to save settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestMessage = () => {
    if (!config.businessPhone) {
      toast.error('Please enter your WhatsApp business number first');
      return;
    }
    const raw = config.businessPhone.replace(/\D/g, '');
    const phone = raw.length === 10 ? `91${raw}` : raw;
    const testMsg = encodeURIComponent(
      'Hi! This is a test message from StayEg. Your WhatsApp integration is working correctly! ✅'
    );
    window.open(`https://wa.me/${phone}?text=${testMsg}`, '_blank');
    toast.success('Test message opened in WhatsApp!');
  };

  const updateNotification = (key: keyof WhatsAppConfig['notifications'], value: boolean) => {
    saveConfig({
      ...config,
      notifications: { ...config.notifications, [key]: value },
    });
  };

  const updateTemplate = (key: keyof WhatsAppConfig['templates'], value: string) => {
    saveConfig({
      ...config,
      templates: { ...config.templates, [key]: value },
    });
  };

  const resetTemplate = (key: keyof WhatsAppConfig['templates']) => {
    saveConfig({
      ...config,
      templates: { ...config.templates, [key]: DEFAULT_CONFIG.templates[key] },
    });
    toast.success('Template reset to default');
  };

  const restoreDefaults = () => {
    saveConfig(DEFAULT_CONFIG);
    toast.success('All settings restored to defaults');
  };

  const notificationItems = [
    { key: 'rentReminder' as const, label: 'Rent Due Reminders', desc: 'Auto-remind tenants before rent due date', icon: CreditCard, color: 'text-amber-600 bg-amber-50' },
    { key: 'overdueAlert' as const, label: 'Overdue Alerts', desc: 'Notify when rent is past due', icon: AlertTriangle, color: 'text-red-600 bg-red-50' },
    { key: 'newBooking' as const, label: 'New Booking Alerts', desc: 'Get notified for every new booking', icon: Bell, color: 'text-blue-600 bg-blue-50' },
    { key: 'paymentConfirm' as const, label: 'Payment Confirmations', desc: 'Notify on successful rent payment', icon: Check, color: 'text-green-600 bg-green-50' },
    { key: 'complaintUpdate' as const, label: 'Complaint Updates', desc: 'Notify when complaint status changes', icon: MessageCircle, color: 'text-purple-600 bg-purple-50' },
    { key: 'tenantWelcome' as const, label: 'Tenant Welcome', desc: 'Auto-send welcome to new tenants', icon: Users, color: 'text-teal-600 bg-teal-50' },
  ];

  const templateItems = [
    { key: 'rentReminder' as const, label: 'Rent Reminder', desc: 'Sent before rent due date', icon: CreditCard, color: 'border-amber-200 bg-amber-50/50' },
    { key: 'overdueNotice' as const, label: 'Overdue Notice', desc: 'Sent when rent is overdue', icon: AlertTriangle, color: 'border-red-200 bg-red-50/50' },
    { key: 'bookingConfirm' as const, label: 'Booking Confirmation', desc: 'Sent when booking is confirmed', icon: Check, color: 'border-green-200 bg-green-50/50' },
    { key: 'welcomeMessage' as const, label: 'Welcome Message', desc: 'Sent when tenant moves in', icon: Sparkles, color: 'border-teal-200 bg-teal-50/50' },
    { key: 'complaintUpdate' as const, label: 'Complaint Update', desc: 'Sent on complaint status change', icon: MessageCircle, color: 'border-purple-200 bg-purple-50/50' },
  ];

  if (loading) {
    return (
      <div className="p-4 md:p-6 space-y-4">
        <div className="h-8 w-64 rounded-lg animate-pulse bg-muted" />
        <div className="h-48 rounded-xl animate-pulse bg-muted" />
        <div className="h-64 rounded-xl animate-pulse bg-muted" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => goBack()}>
          <ArrowLeft className="size-4" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-foreground">WhatsApp Integration</h1>
          <p className="text-muted-foreground mt-0.5">Configure WhatsApp notifications & message templates</p>
        </div>
        <Button variant="outline" size="sm" onClick={restoreDefaults} className="text-muted-foreground">
          <RefreshCw className="size-3.5 mr-1.5" />Reset
        </Button>
      </div>

      {/* Master Toggle & Phone */}
      <Card className={`border-2 transition-colors ${config.enabled ? 'border-green-300 bg-green-50/30' : 'border-border'}`}>
        <CardContent className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl ${config.enabled ? 'bg-green-100' : 'bg-muted'}`}>
                <MessageCircle className={`size-5 ${config.enabled ? 'text-green-600' : 'text-muted-foreground'}`} />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">WhatsApp Business</h3>
                <p className="text-sm text-muted-foreground">Send automated messages to tenants</p>
              </div>
            </div>
            <Switch
              checked={config.enabled}
              onCheckedChange={(checked) => saveConfig({ ...config, enabled: checked })}
            />
          </div>

          <AnimatePresence>
            {config.enabled && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-4"
              >
                <Separator />
                <div className="space-y-2">
                  <Label>WhatsApp Business Number</Label>
                  <div className="flex gap-2">
                    <div className="flex items-center gap-2 px-3 bg-muted rounded-lg text-sm text-muted-foreground">
                      <span>+91</span>
                    </div>
                    <Input
                      placeholder="98765 43210"
                      value={config.businessPhone}
                      onChange={(e) => saveConfig({ ...config, businessPhone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                      className="flex-1"
                    />
                    <Button variant="outline" size="icon" onClick={handleTestMessage} title="Send test message">
                      <Send className="size-4" />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">This number will receive reply messages. Tenants will see your number when you send reminders.</p>
                </div>

                <div className="flex items-center gap-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                  <Info className="size-4 text-blue-600 shrink-0" />
                  <p className="text-xs text-blue-700">
                    StayEg uses WhatsApp deep links (wa.me) to open WhatsApp with pre-filled messages. 
                    No WhatsApp Business API setup required — works with any WhatsApp account.
                  </p>
                </div>

                <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                  <div className="flex items-center gap-2">
                    <Clock className="size-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium text-foreground">Auto-send Reminders</p>
                      <p className="text-xs text-muted-foreground">Automatically open WhatsApp with reminder on due date</p>
                    </div>
                  </div>
                  <Switch
                    checked={config.autoSend}
                    onCheckedChange={(checked) => saveConfig({ ...config, autoSend: checked })}
                  />
                </div>

                {config.autoSend && (
                  <div className="flex items-center gap-3 pl-10">
                    <Label className="text-sm text-muted-foreground whitespace-nowrap">Remind before due:</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={1}
                        max={7}
                        value={config.reminderDays}
                        onChange={(e) => saveConfig({ ...config, reminderDays: parseInt(e.target.value) || 3 })}
                        className="w-20 h-9 text-center"
                      />
                      <span className="text-sm text-muted-foreground">days before</span>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* Notification Preferences */}
      {config.enabled && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Bell className="size-4 text-brand-teal" />
                Notification Preferences
              </CardTitle>
              <CardDescription>Choose which events trigger WhatsApp notifications</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1">
              {notificationItems.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between p-3 rounded-xl hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${item.color}`}>
                      <item.icon className="size-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{item.label}</p>
                      <p className="text-xs text-muted-foreground">{item.desc}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {config.notifications[item.key] ? (
                      <Badge className="bg-green-100 text-green-700 text-[10px] px-2 py-0">Active</Badge>
                    ) : (
                      <Badge className="bg-gray-100 text-gray-500 text-[10px] px-2 py-0">Off</Badge>
                    )}
                    <Switch
                      checked={config.notifications[item.key]}
                      onCheckedChange={(checked) => updateNotification(item.key, checked)}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Message Templates */}
      {config.enabled && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <MessageSquare className="size-4 text-brand-teal" />
                    Message Templates
                  </CardTitle>
                  <CardDescription className="mt-1">Customize automated WhatsApp messages</CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowPreview(!showPreview)}
                  className="text-xs"
                >
                  {showPreview ? <EyeOff className="size-3.5 mr-1" /> : <Eye className="size-3.5 mr-1" />}
                  {showPreview ? 'Edit' : 'Preview'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {templateItems.map((item) => {
                const isExpanded = expandedTemplate === item.key;
                const vars = TEMPLATE_VARIABLES[item.key];
                const templateText = config.templates[item.key];

                return (
                  <div key={item.key} className={`rounded-xl border ${item.color} overflow-hidden`}>
                    <button
                      onClick={() => setExpandedTemplate(isExpanded ? null : item.key)}
                      className="w-full flex items-center justify-between p-3 text-left hover:bg-white/50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <item.icon className="size-4 text-foreground" />
                        <div>
                          <p className="text-sm font-medium text-foreground">{item.label}</p>
                          <p className="text-xs text-muted-foreground">{item.desc}</p>
                        </div>
                      </div>
                      {isExpanded ? <ChevronUp className="size-4 text-muted-foreground" /> : <ChevronDown className="size-4 text-muted-foreground" />}
                    </button>

                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <div className="px-3 pb-3 space-y-3">
                            {showPreview ? (
                              /* Preview mode */
                              <div className="bg-white rounded-lg p-4 border border-gray-200 shadow-sm">
                                <div className="flex items-start gap-2 mb-2">
                                  <div className="size-8 rounded-full bg-green-500 flex items-center justify-center shrink-0">
                                    <MessageCircle className="size-4 text-white" />
                                  </div>
                                  <div className="flex-1 bg-green-50 rounded-xl rounded-tl-none p-3">
                                    <p className="text-sm text-foreground whitespace-pre-wrap">
                                      {templateText
                                        .replace('{tenant_name}', 'Rahul Sharma')
                                        .replace('{amount}', '₹8,500')
                                        .replace('{month}', 'January 2026')
                                        .replace('{due_date}', '5th January')
                                        .replace('{owner_name}', currentUser?.name || 'Owner')
                                        .replace('{pg_name}', 'Green Valley PG')
                                        .replace('{room_code}', 'A-101')
                                        .replace('{bed_number}', 'Bed 2')
                                        .replace('{check_in_date}', '15th January 2026')
                                        .replace('{owner_phone}', currentUser?.phone || '+91 98765 43210')
                                        .replace('{complaint_title}', 'AC not working')
                                        .replace('{status}', 'In Progress')
                                        .replace('{resolution_note}', 'Technician will visit today')
                                        .replace('{overdue_days}', '5')
                                        .replace('{late_fee}', '₹200')}
                                    </p>
                                    <p className="text-[10px] text-muted-foreground text-right mt-1">Just now</p>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              /* Edit mode */
                              <>
                                <Textarea
                                  value={templateText}
                                  onChange={(e) => updateTemplate(item.key, e.target.value)}
                                  rows={3}
                                  className="text-sm resize-none bg-white"
                                />
                                <div className="flex flex-wrap gap-1.5">
                                  <span className="text-[10px] text-muted-foreground self-center">Variables:</span>
                                  {vars.map((v) => (
                                    <button
                                      key={v.label}
                                      onClick={() => {
                                        const textarea = document.querySelector(`textarea[data-template="${item.key}"]`) as HTMLTextAreaElement;
                                        if (textarea) {
                                          const start = textarea.selectionStart;
                                          const newVal = templateText.slice(0, start) + v.label + templateText.slice(start);
                                          updateTemplate(item.key, newVal);
                                        }
                                      }}
                                      className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-gray-200 text-muted-foreground hover:bg-brand-teal/10 hover:text-brand-teal hover:border-brand-teal/30 transition-colors"
                                      title={v.desc}
                                    >
                                      {v.label}
                                    </button>
                                  ))}
                                </div>
                                <div className="flex justify-end">
                                  <Button variant="ghost" size="sm" onClick={() => resetTemplate(item.key)} className="text-xs text-muted-foreground">
                                    <RefreshCw className="size-3 mr-1" />Reset to default
                                  </Button>
                                </div>
                              </>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Quick Actions */}
      {config.enabled && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Shield className="size-4 text-brand-teal" />
                Quick Actions
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button
                variant="outline"
                className="w-full justify-start text-left h-auto py-3"
                onClick={handleTestMessage}
              >
                <Phone className="size-4 mr-3 text-green-600" />
                <div>
                  <p className="text-sm font-medium text-foreground">Send Test Message</p>
                  <p className="text-xs text-muted-foreground">Verify your WhatsApp integration is working</p>
                </div>
                <ExternalLink className="size-3.5 ml-auto text-muted-foreground" />
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start text-left h-auto py-3"
                onClick={() => {
                  const phone = config.businessPhone.replace(/\D/g, '');
                  if (phone) {
                    window.open(`https://wa.me/${phone}`, '_blank');
                  } else {
                    toast.error('Please enter your WhatsApp number first');
                  }
                }}
              >
                <MessageCircle className="size-4 mr-3 text-green-600" />
                <div>
                  <p className="text-sm font-medium text-foreground">Open WhatsApp Chat</p>
                  <p className="text-xs text-muted-foreground">Open WhatsApp Web for your business number</p>
                </div>
                <ExternalLink className="size-3.5 ml-auto text-muted-foreground" />
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Save Button */}
      <div className="sticky bottom-20 md:bottom-0 bg-background/90 backdrop-blur-sm py-3 -mx-4 px-4 md:-mx-6 md:px-6 border-t border-border/50">
        <Button
          className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Check className="size-4 mr-2" />}
          {saving ? 'Saving...' : 'Save WhatsApp Settings'}
        </Button>
      </div>
    </div>
  );
}
