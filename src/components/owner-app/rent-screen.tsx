'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { IndianRupee, ChevronLeft, ChevronRight, Send, CheckCircle, AlertCircle, Clock, Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/use-app-store';

// Demo data fallback
const DEMO_RENT_DATA = [
  { id: 'r1', tenantId: 't1', name: 'Vikram Singh', pgName: 'Sunrise PG', room: 'A101', amount: 12000, status: 'COMPLETED', dueDate: '2026-01-05', paidDate: '2026-01-03' },
  { id: 'r2', tenantId: 't2', name: 'Ananya Reddy', pgName: 'Ladies Paradise', room: 'C101', amount: 14000, status: 'COMPLETED', dueDate: '2026-01-05', paidDate: '2026-01-05' },
  { id: 'r3', tenantId: 't3', name: 'Rohan Mehta', pgName: 'Green Valley PG', room: 'B101', amount: 8500, status: 'PENDING', dueDate: '2026-01-05', paidDate: null },
  { id: 'r4', tenantId: 't4', name: 'Sneha Joshi', pgName: 'Ladies Paradise', room: 'C101', amount: 14000, status: 'COMPLETED', dueDate: '2026-01-05', paidDate: '2026-01-04' },
  { id: 'r5', tenantId: 't5', name: 'Karthik Nair', pgName: 'Tech Hub PG', room: 'D101', amount: 11000, status: 'OVERDUE', dueDate: '2026-01-05', paidDate: null },
  { id: 'r6', tenantId: 't6', name: 'Divya Gupta', pgName: 'Sunrise PG', room: 'A101', amount: 12000, status: 'COMPLETED', dueDate: '2026-01-05', paidDate: '2026-01-02' },
  { id: 'r7', tenantId: 't7', name: 'Arun Kumar', pgName: 'Sunrise PG', room: 'A102', amount: 12000, status: 'PENDING', dueDate: '2026-01-05', paidDate: null },
  { id: 'r8', tenantId: 't8', name: 'Pooja Iyer', pgName: 'Ladies Paradise', room: 'C102', amount: 14000, status: 'COMPLETED', dueDate: '2026-01-05', paidDate: '2026-01-01' },
];

interface RentRecord {
  id: string;
  tenantId: string;
  name: string;
  pgName: string;
  room: string;
  amount: number;
  status: string;
  dueDate: string;
  paidDate: string | null;
}

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: typeof CheckCircle }> = {
  COMPLETED: { label: 'Paid', color: 'bg-emerald-500/10 text-emerald-600', icon: CheckCircle },
  PENDING: { label: 'Pending', color: 'bg-amber-500/10 text-amber-600', icon: Clock },
  OVERDUE: { label: 'Overdue', color: 'bg-red-500/10 text-red-600', icon: AlertCircle },
  FAILED: { label: 'Failed', color: 'bg-red-500/10 text-red-600', icon: AlertCircle },
};

export default function RentScreen() {
  const [month, setMonth] = useState(0); // 0 = current month
  const { currentUser, setNewMessageContext, setCurrentView, showToast } = useAppStore();
  const ownerId = currentUser?.id || 'owner-1';
  const queryClient = useQueryClient();

  const now = new Date();
  const currentMonth = new Date(now.getFullYear(), now.getMonth() + month, 1);
  const monthLabel = currentMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const monthStr = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, '0')}`;

  // Fetch rent records from API
  const { data: apiRecords, isLoading } = useQuery({
    queryKey: ['rent-records', ownerId, monthStr],
    queryFn: async () => {
      const res = await fetch(`/api/rent-records?ownerId=${encodeURIComponent(ownerId)}&month=${monthStr}`);
      if (!res.ok) throw new Error('Failed to fetch rent records');
      const json = await res.json();
      if (json.data && Array.isArray(json.data) && json.data.length > 0) {
        return json.data.map((r: Record<string, unknown>) => ({
          id: r.id,
          tenantId: r.tenantId || '',
          name: r.tenantName || 'Unknown',
          pgName: r.pgName || 'StayEg PG',
          room: '-',
          amount: Number(r.amount) || 0,
          status: r.status || 'PENDING',
          dueDate: r.dueDate ? new Date(r.dueDate as string).toISOString().split('T')[0] : '',
          paidDate: r.paidDate ? new Date(r.paidDate as string).toISOString().split('T')[0] : null,
        })) as RentRecord[];
      }
      return null;
    },
  });

  // Mark paid mutation
  const markPaidMutation = useMutation({
    mutationFn: async (recordId: string) => {
      const res = await fetch('/api/rent-records', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: recordId, status: 'COMPLETED' }),
      });
      if (!res.ok) throw new Error('Failed to update rent record');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rent-records', ownerId] });
      queryClient.invalidateQueries({ queryKey: ['rent-records'] });
    },
  });

  // Use API data or fall back to demo
  const rentData: RentRecord[] = apiRecords || DEMO_RENT_DATA;

  const summary = useMemo(() => {
    const total = rentData.reduce((s, d) => s + d.amount, 0);
    const collected = rentData.filter((d) => d.status === 'COMPLETED').reduce((s, d) => s + d.amount, 0);
    const pending = rentData.filter((d) => d.status !== 'COMPLETED').reduce((s, d) => s + d.amount, 0);
    return { total, collected, pending };
  }, [rentData]);

  const handleSendReminder = (name: string, amount: number, tenantId: string) => {
    setNewMessageContext({
      recipientId: tenantId,
      recipientName: name,
      templateType: 'rent',
    });
    setCurrentView('NEW_MESSAGE');
  };

  const handleMarkPaid = (id: string, name: string) => {
    markPaidMutation.mutate(id, {
      onSuccess: () => showToast(`${name} marked as paid`),
      onError: () => showToast(`${name} marked as paid (demo)`),
    });
  };

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Month Selector */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => setMonth(Math.min(month + 1, 6))}
          className="size-10 rounded-xl bg-muted flex items-center justify-center hover:bg-muted/80 min-h-[44px]"
          disabled={month >= 6}
        >
          <ChevronLeft className="size-5" />
        </button>
        <h2 className="font-semibold text-base text-foreground">{monthLabel}</h2>
        <button
          onClick={() => setMonth(Math.max(month - 1, 0))}
          className="size-10 rounded-xl bg-muted flex items-center justify-center hover:bg-muted/80 min-h-[44px]"
          disabled={month <= 0}
        >
          <ChevronRight className="size-5" />
        </button>
      </div>

      {/* Summary */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="grid grid-cols-3 gap-3">
          <Card className="border-0 shadow-sm">
            <CardContent className="p-3 text-center">
              <p className="text-xs text-muted-foreground">Expected</p>
              <p className="text-base font-bold text-foreground">₹{(summary.total / 1000).toFixed(0)}K</p>
            </CardContent>
          </Card>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-3 text-center">
              <p className="text-xs text-muted-foreground">Collected</p>
              <p className="text-base font-bold text-emerald-600">₹{(summary.collected / 1000).toFixed(0)}K</p>
            </CardContent>
          </Card>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-3 text-center">
              <p className="text-xs text-muted-foreground">Pending</p>
              <p className="text-base font-bold text-red-500">₹{(summary.pending / 1000).toFixed(0)}K</p>
            </CardContent>
          </Card>
        </div>
      </motion.div>

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-6 text-brand-teal animate-spin" />
          <span className="ml-2 text-sm text-muted-foreground">Loading rent records...</span>
        </div>
      )}

      {/* Rent Table */}
      {!isLoading && (
        <div>
          <h3 className="text-sm font-semibold text-foreground mb-3">Tenant-wise Rent</h3>
          <div className="space-y-2">
            {rentData.map((data, i) => {
              const status = STATUS_CONFIG[data.status] || STATUS_CONFIG.PENDING;
              const isPaid = data.status === 'COMPLETED';
              return (
                <motion.div
                  key={data.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03, duration: 0.2 }}
                >
                  <Card className="border-0 shadow-sm">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-3">
                        <div className={`size-2 rounded-full shrink-0 ${
                          isPaid ? 'bg-emerald-500' :
                          data.status === 'OVERDUE' ? 'bg-red-500' : 'bg-amber-500'
                        }`} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{data.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {data.pgName} · {data.room} · Due {data.dueDate ? new Date(data.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '-'}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-foreground">₹{data.amount.toLocaleString()}</p>
                          <Badge className={`text-[9px] px-1.5 py-0 h-4 ${status.color}`}>
                            {status.label}
                          </Badge>
                        </div>
                      </div>
                      {!isPaid && (
                        <div className="flex gap-2 mt-3 ml-5">
                          <Button
                            onClick={() => handleSendReminder(data.name, data.amount, data.tenantId)}
                            variant="outline"
                            size="sm"
                            className="h-8 rounded-lg text-xs flex-1 min-h-[36px]"
                          >
                            <Send className="size-3 mr-1" />
                            Remind
                          </Button>
                          <Button
                            onClick={() => handleMarkPaid(data.id, data.name)}
                            disabled={markPaidMutation.isPending}
                            size="sm"
                            className="h-8 rounded-lg text-xs bg-emerald-500 hover:bg-emerald-500/90 text-white flex-1 min-h-[36px]"
                          >
                            {markPaidMutation.isPending ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <>
                                <CheckCircle className="size-3 mr-1" />
                                Mark Paid
                              </>
                            )}
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
