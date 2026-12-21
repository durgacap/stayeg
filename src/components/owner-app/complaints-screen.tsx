'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Wrench, Volume2, Sparkles, Shield, ChevronDown, ChevronUp, CheckCircle, Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/use-app-store';
import { getDemoComplaints } from '@/lib/demo-data';

const CATEGORY_ICONS: Record<string, typeof Wrench> = {
  MAINTENANCE: Wrench,
  CLEANLINESS: Sparkles,
  NOISE: Volume2,
  SAFETY: Shield,
  GENERAL: AlertTriangle,
  FOOD: Volume2,
  OTHER: AlertTriangle,
};

const PRIORITY_COLORS: Record<string, string> = {
  LOW: 'bg-blue-500/10 text-blue-600',
  MEDIUM: 'bg-amber-500/10 text-amber-600',
  HIGH: 'bg-orange-500/10 text-orange-600',
  URGENT: 'bg-red-500/10 text-red-600',
};

const STATUS_COLORS: Record<string, string> = {
  OPEN: 'bg-amber-500/10 text-amber-600',
  IN_PROGRESS: 'bg-blue-500/10 text-blue-600',
  RESOLVED: 'bg-emerald-500/10 text-emerald-600',
  CLOSED: 'bg-gray-500/10 text-gray-600',
};

export default function ComplaintsScreen() {
  const [filter, setFilter] = useState('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { currentUser, showToast } = useAppStore();
  const ownerId = currentUser?.id || 'owner-1';
  const queryClient = useQueryClient();

  // Fetch complaints from API
  const { data: apiComplaints, isLoading } = useQuery({
    queryKey: ['complaints', ownerId],
    queryFn: async () => {
      const res = await fetch(`/api/complaints?userId=${encodeURIComponent(ownerId)}`);
      if (!res.ok) throw new Error('Failed to fetch complaints');
      const json = await res.json();
      if (json.data && Array.isArray(json.data) && json.data.length > 0) {
        return json.data;
      }
      return null;
    },
  });

  // Mark resolved mutation
  const resolveMutation = useMutation({
    mutationFn: async (complaintId: string) => {
      const res = await fetch('/api/complaints', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: complaintId, status: 'RESOLVED', resolution: 'Resolved by owner' }),
      });
      if (!res.ok) throw new Error('Failed to update complaint');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['complaints', ownerId] });
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
    },
  });

  // Use API data or fall back to demo
  const complaints = useMemo(() => apiComplaints || getDemoComplaints(), [apiComplaints]);

  const filtered = useMemo(() => {
    if (filter === 'all') return complaints;
    return complaints.filter((c: any) => c.status === filter.toUpperCase().replace('-', '_'));
  }, [complaints, filter]);

  const handleMarkResolved = (id: string) => {
    resolveMutation.mutate(id, {
      onSuccess: () => {
        showToast('Complaint marked as resolved');
        setExpandedId(null);
      },
      onError: () => {
        showToast('Complaint marked as resolved (demo)');
        setExpandedId(null);
      },
    });
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    });
  };

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Filter Tabs */}
      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList className="w-full h-10 rounded-xl">
          <TabsTrigger value="all" className="flex-1 text-xs rounded-lg">All ({complaints.length})</TabsTrigger>
          <TabsTrigger value="open" className="flex-1 text-xs rounded-lg">Open</TabsTrigger>
          <TabsTrigger value="in-progress" className="flex-1 text-xs rounded-lg">In Progress</TabsTrigger>
          <TabsTrigger value="resolved" className="flex-1 text-xs rounded-lg">Resolved</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-6 text-brand-teal animate-spin" />
          <span className="ml-2 text-sm text-muted-foreground">Loading complaints...</span>
        </div>
      )}

      {/* Complaints List */}
      {!isLoading && (
        <div className="space-y-3">
          {filtered.map((complaint: any, i: number) => {
            const Icon = CATEGORY_ICONS[complaint.category] || AlertTriangle;
            const isExpanded = expandedId === complaint.id;

            return (
              <motion.div
                key={complaint.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04, duration: 0.2 }}
              >
                <Card className="border-0 shadow-sm overflow-hidden">
                  <CardContent className="p-0">
                    {/* Main Row */}
                    <button
                      onClick={() => setExpandedId(isExpanded ? null : complaint.id)}
                      className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
                    >
                      <div className="size-10 rounded-xl bg-red-500/10 flex items-center justify-center shrink-0">
                        <Icon className="size-5 text-red-500" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{complaint.title}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {complaint.user?.name || 'Tenant'} · {formatDate(complaint.created_at)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <Badge className={`text-[9px] px-1.5 py-0 h-5 ${PRIORITY_COLORS[complaint.priority] || ''}`}>
                          {complaint.priority}
                        </Badge>
                        <Badge className={`text-[9px] px-1.5 py-0 h-5 ${STATUS_COLORS[complaint.status] || ''}`}>
                          {complaint.status?.replace('_', ' ') || 'OPEN'}
                        </Badge>
                      </div>
                      <div className="shrink-0 ml-1">
                        {isExpanded ? <ChevronUp className="size-4 text-muted-foreground" /> : <ChevronDown className="size-4 text-muted-foreground" />}
                      </div>
                    </button>

                    {/* Expanded Details */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <div className="px-4 pb-4 pt-1 border-t border-border/50">
                            <p className="text-sm text-muted-foreground mb-3">{complaint.description}</p>
                            {complaint.resolution && (
                              <div className="bg-emerald-500/5 rounded-xl p-3 mb-3">
                                <p className="text-xs font-semibold text-emerald-600 mb-1">Resolution:</p>
                                <p className="text-sm text-emerald-700">{complaint.resolution}</p>
                              </div>
                            )}
                            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                              <span>{complaint.pg?.name || 'StayEg PG'}</span>
                              <span>·</span>
                              <span>{complaint.category}</span>
                            </div>
                            {complaint.status !== 'RESOLVED' && complaint.status !== 'CLOSED' && (
                              <Button
                                onClick={() => handleMarkResolved(complaint.id)}
                                disabled={resolveMutation.isPending}
                                className="w-full h-10 bg-emerald-500 hover:bg-emerald-500/90 text-white rounded-xl text-sm font-medium min-h-[44px]"
                              >
                                {resolveMutation.isPending ? (
                                  <Loader2 className="size-4 animate-spin" />
                                ) : (
                                  <>
                                    <CheckCircle className="size-4 mr-2" />
                                    Mark as Resolved
                                  </>
                                )}
                              </Button>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}

          {filtered.length === 0 && (
            <div className="text-center py-12">
              <CheckCircle className="size-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">No complaints in this category</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
