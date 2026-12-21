'use client';

import { motion } from 'framer-motion';
import { IndianRupee, Wrench, BookOpen, CheckCircle, Clock, Send } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAppStore } from '@/store/use-app-store';

const QUICK_REMINDERS = [
  {
    icon: IndianRupee,
    title: 'Rent Due',
    description: 'Remind tenants about upcoming rent payment',
    color: 'from-amber-500 to-orange-500',
    templateType: 'rent',
  },
  {
    icon: Wrench,
    title: 'Maintenance',
    description: 'Notify about scheduled maintenance work',
    color: 'from-blue-500 to-cyan-500',
    templateType: 'maintenance',
  },
  {
    icon: BookOpen,
    title: 'House Rules',
    description: 'Remind tenants about PG rules and guidelines',
    color: 'from-violet-500 to-purple-500',
    templateType: 'general',
  },
  {
    icon: CheckCircle,
    title: 'Payment Received',
    description: 'Confirm rent payment receipt',
    color: 'from-emerald-500 to-teal-500',
    templateType: 'general',
  },
];

const RECENT_REMINDERS = [
  { title: 'Rent Reminder - December', recipients: 8, status: 'sent', time: '2 days ago' },
  { title: 'Maintenance Notice', recipients: 6, status: 'delivered', time: '5 days ago' },
  { title: 'House Rules Reminder', recipients: 8, status: 'sent', time: '1 week ago' },
  { title: 'Welcome Message - New Tenant', recipients: 1, status: 'read', time: '2 weeks ago' },
];

export default function RemindersScreen() {
  const { setNewMessageContext, setCurrentView } = useAppStore();

  const handleSendNow = (templateType: string) => {
    setNewMessageContext({
      templateType,
    });
    setCurrentView('NEW_MESSAGE');
  };

  return (
    <div className="px-4 py-4 space-y-6">
      {/* Quick Reminders */}
      <div>
        <h2 className="text-sm font-semibold text-foreground mb-3">Quick Reminders</h2>
        <div className="space-y-3">
          {QUICK_REMINDERS.map((reminder, i) => (
            <motion.div
              key={reminder.title}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05, duration: 0.2 }}
            >
              <Card className="border-0 shadow-sm">
                <CardContent className="p-4">
                  <div className="flex items-center gap-4">
                    <div className={`size-12 rounded-2xl bg-gradient-to-br ${reminder.color} flex items-center justify-center shrink-0`}>
                      <reminder.icon className="size-6 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-foreground">{reminder.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{reminder.description}</p>
                    </div>
                    <button
                      onClick={() => handleSendNow(reminder.templateType)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-teal text-white text-xs font-medium min-h-[44px] hover:bg-brand-teal/90 transition-colors shrink-0"
                    >
                      <Send className="size-3.5" />
                      Send Now
                    </button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Recent Reminders */}
      <div>
        <h2 className="text-sm font-semibold text-foreground mb-3">Recent Reminders</h2>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-0 divide-y divide-border">
            {RECENT_REMINDERS.map((reminder, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <div className={`size-8 rounded-full flex items-center justify-center ${
                  reminder.status === 'sent' ? 'bg-emerald-500/10' :
                  reminder.status === 'delivered' ? 'bg-blue-500/10' :
                  'bg-violet-500/10'
                }`}>
                  {reminder.status === 'sent' ? (
                    <CheckCircle className="size-4 text-emerald-500" />
                  ) : reminder.status === 'delivered' ? (
                    <Send className="size-4 text-blue-500" />
                  ) : (
                    <BookOpen className="size-4 text-violet-500" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{reminder.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {reminder.recipients} recipient{reminder.recipients !== 1 ? 's' : ''} · {reminder.time}
                  </p>
                </div>
                <Badge
                  variant="secondary"
                  className={`text-[10px] capitalize ${
                    reminder.status === 'sent' ? 'bg-emerald-500/10 text-emerald-600' :
                    reminder.status === 'delivered' ? 'bg-blue-500/10 text-blue-600' :
                    'bg-violet-500/10 text-violet-600'
                  }`}
                >
                  {reminder.status}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
