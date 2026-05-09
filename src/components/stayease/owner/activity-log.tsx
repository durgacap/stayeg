'use client';

import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  CalendarDays, CreditCard, MessageSquare, Clock, ArrowRight,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/use-app-store';
import { CARD_BG } from '@/lib/constants';

interface ActivityItem {
  type: string;
  message: string;
  time: string;
  icon: React.ReactNode;
}

interface ActivityLogProps {
  recentBookings: any[];
  complaints: any[];
  onViewAll?: () => void;
}

export default function ActivityLog({ recentBookings, complaints, onViewAll }: ActivityLogProps) {
  const { setCurrentView } = useAppStore();

  const activities = useMemo<ActivityItem[]>(() => {
    const items: ActivityItem[] = [];

    if (recentBookings?.length) {
      recentBookings.slice(0, 5).forEach((b: { user?: { name: string }; pg?: { name: string }; createdAt: string; status: string }) => {
        items.push({
          type: 'booking',
          message: `${b.user?.name || 'Tenant'} booked at ${b.pg?.name || 'PG'}`,
          time: new Date(b.createdAt).toLocaleDateString('en-IN'),
          icon: <CalendarDays className="size-4 text-brand-teal" />,
        });
      });
    }

    if (complaints?.length) {
      complaints.slice(0, 5).forEach((c: { user?: { name: string }; title: string; createdAt: string }) => {
        items.push({
          type: 'complaint',
          message: `${c.user?.name || 'Tenant'}: ${c.title}`,
          time: new Date(c.createdAt).toLocaleDateString('en-IN'),
          icon: <MessageSquare className="size-4 text-red-500" />,
        });
      });
    }

    // Sort by time descending (most recent first)
    items.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
    return items.slice(0, 10);
  }, [recentBookings, complaints]);

  const typeColor = (type: string) => {
    switch (type) {
      case 'booking': return 'text-brand-teal border-brand-teal/20 bg-brand-teal/10';
      case 'complaint': return 'text-red-600 border-red-200 bg-red-50';
      case 'payment': return 'text-green-600 border-green-200 bg-green-50';
      default: return 'text-muted-foreground';
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Clock className="size-4 text-brand-teal" />
            Activity Log
          </CardTitle>
          <Button
            variant="ghost"
            size="sm"
            className="text-xs text-brand-teal hover:text-brand-teal"
            onClick={() => setCurrentView('OWNER_COMPLAINTS')}
          >
            View All <ArrowRight className="size-3 ml-1" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {activities.length > 0 ? (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {activities.map((item, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.03 }}
                className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-muted transition-colors"
              >
                <div className="mt-0.5 bg-muted p-1.5 rounded-lg shrink-0">
                  {item.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground truncate">{item.message}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{item.time}</p>
                </div>
                <Badge
                  variant="outline"
                  className={`text-[10px] px-1.5 py-0 shrink-0 ${typeColor(item.type)}`}
                >
                  {item.type}
                </Badge>
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="h-24 flex items-center justify-center text-muted-foreground text-sm">
            No recent activity
          </div>
        )}
      </CardContent>
    </Card>
  );
}
