'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Download, Users, CreditCard, Loader2,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';

interface DataExportProps {
  ownerId?: string;
}

export default function DataExport({ ownerId }: DataExportProps) {
  const { showToast } = useAppStore();
  const [exporting, setExporting] = useState<string | null>(null);

  const downloadCSV = (filename: string, csvContent: string) => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `${filename}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportTenants = async () => {
    if (!ownerId) return;
    setExporting('tenants');
    try {
      const res = await authFetch(`/api/pgs?ownerId=${ownerId}`);
      const pgs = await res.json();
      const pgIds = (Array.isArray(pgs) ? pgs : []).map((p: { id: string }) => p.id);

      const results = await Promise.all(
        pgIds.map((id: string) => authFetch(`/api/bookings?pgId=${id}`).then((r) => r.ok ? r.json() : []).catch(() => []))
      );
      const allBookings = results.flat().filter((b: { status: string }) => b.status === 'ACTIVE' || b.status === 'CONFIRMED');

      if (allBookings.length === 0) {
        showToast('No tenant data to export');
        setExporting(null);
        return;
      }

      const headers = ['Name', 'Email', 'Phone', 'PG', 'Room', 'Bed', 'Check-in Date', 'Status', 'Advance Paid'];
      const rows = allBookings.map((b: { user?: { name: string; email: string; phone: string }; pg?: { name: string }; bed?: { room?: { roomCode: string }; bedNumber: number }; checkInDate: string; status: string; advancePaid: number }) => [
        b.user?.name || '',
        b.user?.email || '',
        b.user?.phone || '',
        b.pg?.name || '',
        b.bed?.room?.roomCode || '',
        b.bed?.bedNumber || '',
        new Date(b.checkInDate).toLocaleDateString('en-IN'),
        b.status,
        b.advancePaid?.toLocaleString('en-IN') || '0',
      ]);

      const csv = [headers, ...rows].map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
      downloadCSV(`stayeg-tenants-${new Date().toISOString().slice(0, 10)}`, csv);
      showToast('Tenants exported successfully!');
    } catch {
      showToast('Failed to export tenants');
    }
    setExporting(null);
  };

  const exportPayments = async () => {
    if (!ownerId) return;
    setExporting('payments');
    try {
      const res = await authFetch(`/api/pgs?ownerId=${ownerId}`);
      const pgs = await res.json();
      const pgIds = (Array.isArray(pgs) ? pgs : []).map((p: { id: string }) => p.id);

      const results = await Promise.all(
        pgIds.map((id: string) => authFetch(`/api/payments?pgId=${id}`).then((r) => r.ok ? r.json() : []).catch(() => []))
      );
      const allPayments = results.flat();

      if (allPayments.length === 0) {
        showToast('No payment data to export');
        setExporting(null);
        return;
      }

      const headers = ['Tenant', 'PG', 'Amount', 'Type', 'Status', 'Due Date', 'Paid Date', 'Method'];
      const rows = allPayments.map((p: { user?: { name: string }; pg?: { name: string }; amount: number; type: string; status: string; dueDate?: string; paidDate?: string; method?: string }) => [
        p.user?.name || '',
        p.pg?.name || '',
        p.amount?.toLocaleString('en-IN') || '0',
        p.type,
        p.status,
        p.dueDate ? new Date(p.dueDate).toLocaleDateString('en-IN') : '',
        p.paidDate ? new Date(p.paidDate).toLocaleDateString('en-IN') : '',
        p.method || '',
      ]);

      const csv = [headers, ...rows].map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
      downloadCSV(`stayeg-payments-${new Date().toISOString().slice(0, 10)}`, csv);
      showToast('Payments exported successfully!');
    } catch {
      showToast('Failed to export payments');
    }
    setExporting(null);
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Download className="size-4 text-brand-teal" />
          Data Export
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <div className="flex items-center justify-between p-3 rounded-xl bg-muted">
            <div className="flex items-center gap-3">
              <div className="bg-brand-teal/10 p-2 rounded-lg">
                <Users className="size-4 text-brand-teal" />
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">Export Tenants</p>
                <p className="text-xs text-muted-foreground">Download tenant data as CSV</p>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="text-xs"
              onClick={exportTenants}
              disabled={exporting === 'tenants'}
            >
              {exporting === 'tenants' ? (
                <Loader2 className="size-3.5 mr-1 animate-spin" />
              ) : (
                <Download className="size-3.5 mr-1" />
              )}
              Export
            </Button>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <div className="flex items-center justify-between p-3 rounded-xl bg-muted">
            <div className="flex items-center gap-3">
              <div className="bg-purple-100 p-2 rounded-lg">
                <CreditCard className="size-4 text-purple-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">Export Payments</p>
                <p className="text-xs text-muted-foreground">Download payment records as CSV</p>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="text-xs"
              onClick={exportPayments}
              disabled={exporting === 'payments'}
            >
              {exporting === 'payments' ? (
                <Loader2 className="size-3.5 mr-1 animate-spin" />
              ) : (
                <Download className="size-3.5 mr-1" />
              )}
              Export
            </Button>
          </div>
        </motion.div>
      </CardContent>
    </Card>
  );
}
