'use client';

import { useState, useMemo, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Send, Eye, EyeOff, Sparkles, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { useAppStore } from '@/store/use-app-store';
import { getWhatsAppLink } from '@/lib/whatsapp';
import { DEMO_TENANTS } from './tenants-screen';

const TEMPLATE_TYPES = [
  { key: 'rent', label: 'Rent Reminder', icon: '💰', desc: 'Monthly rent due reminder' },
  { key: 'maintenance', label: 'Maintenance', icon: '🔧', desc: 'Scheduled maintenance notice' },
  { key: 'welcome', label: 'Welcome', icon: '🏠', desc: 'Welcome new tenant' },
  { key: 'general', label: 'General', icon: '📢', desc: 'General announcement' },
  { key: 'custom', label: 'Custom', icon: '✏️', desc: 'Write your own message' },
];

const TEMPLATES: Record<string, string> = {
  rent: 'Hi {{name}}, this is a reminder that your rent of ₹{{amount}} for {{pgName}} is due. Please pay at your earliest convenience. - StayEg',
  maintenance: 'Hi {{name}}, there will be maintenance work at {{pgName}} on [date]. Please cooperate. Thank you! - StayEg',
  welcome: 'Hi {{name}}, welcome to {{pgName}}! We are excited to have you. For any queries, feel free to reach out. - StayEg',
  general: 'Hi {{name}}, this is an important announcement from {{pgName}}. [Your message here] - StayEg',
  custom: '',
};

const CHANNELS = [
  { key: 'both', label: 'Both', desc: 'WhatsApp + App', color: 'bg-brand-teal' },
  { key: 'whatsapp', label: 'WhatsApp', desc: 'Opens WhatsApp', color: 'bg-green-500' },
  { key: 'in-app', label: 'In-App', desc: 'App message', color: 'bg-blue-500' },
];

function fillTemplate(template: string, tenantId: string | undefined): string {
  if (!template) return '';
  const tenant = DEMO_TENANTS.find((t) => t.id === tenantId);
  const name = tenant?.name?.split(' ')[0] || '{{name}}';
  const amount = String(tenant?.rent || '{{amount}}');
  const pgName = tenant?.pgName || '{{pgName}}';
  return template.replace('{{name}}', name).replace('{{amount}}', amount).replace('{{pgName}}', pgName);
}

export default function NewMessageScreen() {
  const { newMessageContext, setCurrentView, showToast, currentUser } = useAppStore();
  const [recipientType, setRecipientType] = useState<'individual' | 'all'>('individual');
  const [selectedTenantId, setSelectedTenantId] = useState(newMessageContext?.recipientId || '');
  const [templateType, setTemplateType] = useState(newMessageContext?.templateType || 'rent');
  const [channel, setChannel] = useState<'both' | 'whatsapp' | 'in-app'>('both');
  const [showPreview, setShowPreview] = useState(false);
  const [sending, setSending] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  const initMsg = fillTemplate(TEMPLATES[(newMessageContext?.templateType as string) || 'rent'] || '', newMessageContext?.recipientId as string | undefined);
  const [message, setMessage] = useState(initMsg);

  const selectedTenant = useMemo(
    () => DEMO_TENANTS.find((t) => t.id === selectedTenantId),
    [selectedTenantId]
  );

  const handleTemplateChange = useCallback((key: string) => {
    setTemplateType(key);
    setMessage(fillTemplate(TEMPLATES[key] || '', selectedTenantId as string | undefined));
  }, [selectedTenantId]);

  const handleTenantSelect = useCallback((tenantId: string) => {
    setSelectedTenantId(tenantId);
    setMessage(fillTemplate(TEMPLATES[templateType] || '', tenantId));
  }, [templateType]);

  const handleAIDraft = async () => {
    if (!selectedTenant) {
      showToast('Please select a tenant first');
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: 'You are a helpful assistant. Draft a short, warm, professional PG management message. Return ONLY the message text, no explanations.' },
            { role: 'user', content: `Draft a ${templateType} message for tenant "${selectedTenant.name}" at "${selectedTenant.pgName}", room ${selectedTenant.room}, rent ₹${selectedTenant.rent}. Keep it under 100 words.` },
          ],
          userId: currentUser?.id || 'owner-1',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setMessage(data.response || 'Could not generate message. Please try again.');
        showToast('AI draft generated!');
      } else {
        showToast('AI is currently unavailable');
      }
    } catch {
      showToast('Connection error. Please try again.');
    }
    setAiLoading(false);
  };

  const handleSend = async () => {
    if (!message.trim()) {
      showToast('Please write a message');
      return;
    }

    setSending(true);

    try {
      const res = await fetch('/api/messages/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser?.id || 'owner-1',
          recipientType: recipientType === 'all' ? 'all' : 'individual',
          recipientIds: recipientType === 'individual' && selectedTenantId ? [selectedTenantId] : undefined,
          title: `${templateType} - ${selectedTenant?.name || 'All Tenants'}`,
          message,
          channel,
          pgName: selectedTenant?.pgName,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        showToast(errData?.error || 'Failed to send message');
        setSending(false);
        return;
      }
    } catch {
      showToast('Connection error. Failed to send message.');
      setSending(false);
      return;
    }

    if ((channel === 'whatsapp' || channel === 'both') && selectedTenant?.phone) {
      const link = getWhatsAppLink(selectedTenant.phone, message);
      window.open(link, '_blank');
    }

    setSending(false);
    showToast('Message sent successfully!');
    setCurrentView('MESSAGES');
  };

  const handleSelectAll = () => {
    setRecipientType('all');
    setSelectedTenantId('');
    const template = TEMPLATES[templateType] || '';
    setMessage(template.replace('{{name}}', 'Everyone').replace('{{amount}}', '{{amount}}').replace('{{pgName}}', 'StayEg'));
  };

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Recipient */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4 space-y-3">
            <h3 className="text-sm font-semibold text-foreground">To</h3>
            <div className="flex gap-2">
              <button
                onClick={() => setRecipientType('individual')}
                className={`flex-1 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${
                  recipientType === 'individual'
                    ? 'bg-brand-teal text-white'
                    : 'bg-muted text-muted-foreground'
                }`}
              >
                Individual
              </button>
              <button
                onClick={handleSelectAll}
                className={`flex-1 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${
                  recipientType === 'all'
                    ? 'bg-brand-teal text-white'
                    : 'bg-muted text-muted-foreground'
                }`}
              >
                All Tenants
              </button>
            </div>

            {recipientType === 'individual' && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {DEMO_TENANTS.filter((t) => t.status === 'ACTIVE').map((t) => (
                  <button
                    key={t.id}
                    onClick={() => handleTenantSelect(t.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl transition-colors text-left min-h-[44px] ${
                      selectedTenantId === t.id ? 'bg-brand-teal/10 border border-brand-teal/30' : 'hover:bg-muted'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{t.name}</p>
                      <p className="text-xs text-muted-foreground">{t.pgName} · {t.room}</p>
                    </div>
                    {selectedTenantId === t.id && (
                      <Badge className="bg-brand-teal text-white text-[10px]">Selected</Badge>
                    )}
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Message Type */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4 space-y-3">
            <h3 className="text-sm font-semibold text-foreground">Message Type</h3>
            <div className="grid grid-cols-3 gap-2">
              {TEMPLATE_TYPES.slice(0, 4).map((t) => (
                <button
                  key={t.key}
                  onClick={() => handleTemplateChange(t.key)}
                  className={`flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl text-xs transition-colors min-h-[44px] ${
                    templateType === t.key
                      ? 'bg-brand-teal/10 border border-brand-teal/30 text-brand-teal font-medium'
                      : 'bg-muted text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <span className="text-base">{t.icon}</span>
                  <span>{t.label}</span>
                </button>
              ))}
              <button
                onClick={() => handleTemplateChange('custom')}
                className={`flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl text-xs transition-colors min-h-[44px] ${
                  templateType === 'custom'
                    ? 'bg-brand-teal/10 border border-brand-teal/30 text-brand-teal font-medium'
                    : 'bg-muted text-muted-foreground hover:text-foreground'
                }`}
              >
                <span className="text-base">✏️</span>
                <span>Custom</span>
              </button>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Message with AI Draft */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">Message</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleAIDraft}
                  disabled={aiLoading}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-violet-500/10 text-violet-600 text-xs font-medium hover:bg-violet-500/15 transition-colors min-h-[36px] disabled:opacity-50"
                >
                  {aiLoading ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="size-3.5" />
                  )}
                  AI Draft
                </button>
                <button
                  onClick={() => setShowPreview(!showPreview)}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground min-h-[36px]"
                >
                  {showPreview ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  {showPreview ? 'Edit' : 'Preview'}
                </button>
              </div>
            </div>

            {showPreview ? (
              <div className="bg-muted/50 rounded-xl p-4 min-h-[120px]">
                <div className="flex gap-2">
                  <div className="size-8 rounded-full bg-brand-teal/10 flex items-center justify-center shrink-0">
                    <span className="text-xs font-bold text-brand-teal">S</span>
                  </div>
                  <div className="bg-card rounded-2xl rounded-tl-sm p-3 max-w-[85%] shadow-sm">
                    <p className="text-sm text-foreground whitespace-pre-wrap">{message || 'Your message will appear here...'}</p>
                    <p className="text-[10px] text-muted-foreground mt-1 text-right">Now</p>
                  </div>
                </div>
              </div>
            ) : (
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type your message here..."
                className="min-h-[120px] text-sm rounded-xl resize-none"
              />
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Channel */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4 space-y-3">
            <h3 className="text-sm font-semibold text-foreground">Send Via</h3>
            <div className="flex gap-2">
              {CHANNELS.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setChannel(c.key as typeof channel)}
                  className={`flex-1 px-2 py-2.5 rounded-xl text-xs font-medium transition-colors min-h-[44px] text-center ${
                    channel === c.key
                      ? `${c.color} text-white`
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  <div>{c.label}</div>
                  <div className={`text-[9px] ${channel === c.key ? 'text-white/70' : 'text-muted-foreground/70'}`}>{c.desc}</div>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Send Button */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
        <Button
          onClick={handleSend}
          disabled={sending || !message.trim()}
          className="w-full h-12 bg-gradient-to-r from-brand-deep to-brand-teal text-white rounded-xl font-semibold min-h-[48px]"
        >
          {sending ? (
            <div className="size-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <span className="flex items-center gap-2">
              <Send className="size-4" />
              {recipientType === 'all' ? `Send to All Tenants` : `Send Message`}
            </span>
          )}
        </Button>
      </motion.div>
    </div>
  );
}
