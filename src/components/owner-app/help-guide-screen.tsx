'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  MessageSquare, Phone, Sparkles, Users, Send,
  IndianRupee, BarChart3, Settings, HelpCircle,
  ChevronDown, ChevronUp, Building2, Shield, Mail, Loader2,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import { useAppStore } from '@/store/use-app-store';

const FAQ_ITEMS = [
  {
    question: 'How do I send a WhatsApp message?',
    answer: 'Go to Messages → tap "New" → select a tenant → type your message or use AI Draft → choose "WhatsApp" → tap "Send". WhatsApp will open with your message ready to send!',
  },
  {
    question: 'How do I send rent reminders to all tenants?',
    answer: 'Go to Messages → tap "New" → select "All Tenants" → choose "Rent Reminder" template → customize → tap "Send". You can also go to Reminders for quick templates.',
  },
  {
    question: 'What is AI Draft?',
    answer: 'AI Draft helps you write messages using AI. When composing a new message, tap the "AI Draft" button. The AI will create a professional message based on the template type and tenant details.',
  },
  {
    question: 'Is StayEg free to use?',
    answer: 'Yes! StayEg is completely free for PG owners. You can manage tenants, send messages, track rent, and use AI assistance — all at no cost.',
  },
  {
    question: 'How do I add a new tenant?',
    answer: 'Go to Tenants → tap the "+" button → fill in the tenant details. You can also add them from the Dashboard using the "Add Tenant" quick action.',
  },
  {
    question: 'Can I use StayEg without internet?',
    answer: 'You need internet for sending WhatsApp messages and using AI features. However, in-app messaging works offline and syncs when you reconnect.',
  },
];

const GUIDE_SECTIONS = [
  {
    title: 'Send Your First Message',
    icon: MessageSquare,
    color: 'bg-brand-teal/10 text-brand-teal',
    steps: [
      'Open the "Messages" tab from the bottom navigation',
      'Tap the blue "New" button at the top',
      'Choose "Individual" or "All Tenants"',
      'Select a tenant (if individual)',
      'Choose a message type (Rent, Maintenance, etc.)',
      'Type your message or tap "AI Draft" for help',
      'Choose how to send: WhatsApp, In-App, or Both',
      'Tap "Send Message"',
    ],
  },
  {
    title: 'Set Up WhatsApp',
    icon: Phone,
    color: 'bg-green-500/10 text-green-600',
    steps: [
      'Go to Settings (gear icon at bottom)',
      'Tap "WhatsApp Number"',
      'Enter your WhatsApp phone number',
      'Verify with the code sent to you',
      'Done! Now you can send WhatsApp messages',
    ],
  },
  {
    title: 'Use AI Assistant',
    icon: Sparkles,
    color: 'bg-violet-500/10 text-violet-600',
    steps: [
      'From Dashboard, tap "AI Assistant" card',
      'Or tap "AI Draft" when composing a message',
      'Ask anything — "Draft a rent reminder" or "How to handle late payments?"',
      'AI gives you a ready-to-use response',
      'Copy or use the response directly in your messages',
    ],
  },
  {
    title: 'Track Rent & Payments',
    icon: IndianRupee,
    color: 'bg-amber-500/10 text-amber-600',
    steps: [
      'From Dashboard, tap "View Reports" or go to Reminders',
      'See who has paid and who hasn\'t',
      'Tap "Remind" to send a quick rent reminder',
      'Tap "Mark Paid" when a tenant pays',
    ],
  },
];

function FaqItem({ item }: { item: typeof FAQ_ITEMS[0] }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className="border-0 shadow-sm overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
      >
        <div className="flex-1">
          <p className="text-sm font-medium text-foreground">{item.question}</p>
        </div>
        {expanded ? (
          <ChevronUp className="size-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronDown className="size-4 text-muted-foreground shrink-0" />
        )}
      </button>
      {expanded && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          className="px-4 pb-4 pt-0"
        >
          <p className="text-sm text-muted-foreground leading-relaxed">{item.answer}</p>
        </motion.div>
      )}
    </Card>
  );
}

export default function HelpGuideScreen() {
  const { currentUser, setCurrentView, showToast } = useAppStore();
  const [activeTab, setActiveTab] = useState<'guide' | 'faq'>('guide');
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportMsg, setSupportMsg] = useState('');
  const [sending, setSending] = useState(false);

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3 mb-1">
          <div className="size-10 rounded-xl bg-brand-teal/10 flex items-center justify-center">
            <HelpCircle className="size-5 text-brand-teal" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-foreground">Help & Guide</h1>
            <p className="text-xs text-muted-foreground">Learn how to use StayEg</p>
          </div>
        </div>
      </motion.div>

      {/* Tab Switcher */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
        <div className="flex gap-2 p-1 bg-muted rounded-xl">
          <button
            onClick={() => setActiveTab('guide')}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors min-h-[44px] ${
              activeTab === 'guide' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
            }`}
          >
            User Guide
          </button>
          <button
            onClick={() => setActiveTab('faq')}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors min-h-[44px] ${
              activeTab === 'faq' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
            }`}
          >
            FAQ
          </button>
        </div>
      </motion.div>

      {activeTab === 'guide' ? (
        <div className="space-y-4">
          {/* Quick Tips */}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <Card className="border-0 shadow-sm bg-gradient-to-br from-brand-teal/5 to-brand-deep/5">
              <CardContent className="p-4">
                <h3 className="text-sm font-semibold text-foreground mb-2">Quick Start Tips</h3>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { icon: MessageSquare, label: 'Messages', desc: 'WhatsApp + In-App' },
                    { icon: Users, label: 'Tenants', desc: 'Manage people' },
                    { icon: Send, label: 'Reminders', desc: 'Quick templates' },
                    { icon: Sparkles, label: 'AI Help', desc: 'Draft messages' },
                  ].map((tip) => (
                    <div key={tip.label} className="flex items-center gap-2 p-2 rounded-lg bg-background">
                      <tip.icon className="size-4 text-brand-teal" />
                      <div>
                        <p className="text-xs font-medium text-foreground">{tip.label}</p>
                        <p className="text-[10px] text-muted-foreground">{tip.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>

          {/* Guide Sections */}
          {GUIDE_SECTIONS.map((section, i) => (
            <motion.div
              key={section.title}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.05 }}
            >
              <Card className="border-0 shadow-sm">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className={`size-10 rounded-xl ${section.color} flex items-center justify-center`}>
                      <section.icon className="size-5" />
                    </div>
                    <h3 className="text-sm font-semibold text-foreground">{section.title}</h3>
                  </div>
                  <div className="space-y-1.5">
                    {section.steps.map((step, j) => (
                      <div key={j} className="flex items-start gap-2">
                        <div className={`size-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-[10px] font-bold ${
                          j === section.steps.length - 1 ? 'bg-brand-teal text-white' : 'bg-muted text-muted-foreground'
                        }`}>
                          {j + 1}
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">{step}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            {FAQ_ITEMS.map((item, i) => (
              <motion.div
                key={item.question}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 + i * 0.03 }}
              >
                <FaqItem item={item} />
              </motion.div>
            ))}
          </motion.div>
        </div>
      )}

      {/* Contact Support */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4 text-center space-y-3">
            <div className="size-12 rounded-full bg-brand-teal/10 flex items-center justify-center mx-auto">
              <Shield className="size-6 text-brand-teal" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">Need More Help?</h3>
            <p className="text-xs text-muted-foreground">
              Can&apos;t find what you&apos;re looking for? We&apos;re here to help.
            </p>
            <Button
              onClick={() => setSupportOpen(true)}
              className="w-full h-11 rounded-xl font-medium min-h-[44px]"
              variant="outline"
            >
              <MessageSquare className="size-4 mr-2" />
              Contact Support
            </Button>
          </CardContent>
        </Card>
      </motion.div>

      <div className="h-4" />

      {/* Contact Support Dialog */}
      <Dialog open={supportOpen} onOpenChange={(v) => { setSupportOpen(v); if (!v) setSupportMsg(''); }}>
        <DialogContent className="max-w-sm mx-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>Contact Support</DialogTitle>
            <DialogDescription>We&apos;re here to help you</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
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
            <div className="space-y-2">
              <Label htmlFor="help-support-msg">Message</Label>
              <Textarea
                id="help-support-msg"
                placeholder="Describe your issue or question..."
                value={supportMsg}
                onChange={(e) => setSupportMsg(e.target.value)}
                rows={4}
                className="rounded-xl resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              onClick={async () => {
                if (!supportMsg.trim()) return;
                setSending(true);
                try {
                  const res = await fetch('/api/messages/send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      senderId: currentUser?.id || 'unknown',
                      recipientType: 'all',
                      title: 'Support Request',
                      message: supportMsg.trim(),
                      channel: 'in_app',
                    }),
                  });
                  if (res.ok) {
                    showToast('Message sent! We\'ll get back to you soon.');
                    setSupportOpen(false);
                    setSupportMsg('');
                  } else {
                    showToast('Failed to send. Please email support@stayeg.in');
                  }
                } catch {
                  showToast('Network error. Please try again later.');
                }
                setSending(false);
              }}
              disabled={!supportMsg.trim() || sending}
              className="w-full rounded-xl h-11"
            >
              {sending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Send className="size-4 mr-2" />}
              Send Message
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
