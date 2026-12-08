'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  FileCheck, Phone, Clock, Check, X, Building2, Loader2, ShieldCheck, ShieldAlert,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';

interface ClaimRow {
  id: string;
  directoryId: string;
  directoryName: string;
  ownerName: string;
  phone: string;
  email: string | null;
  claimRole: string;
  phoneMatch: boolean | null;
  message: string;
  status: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | string;
  claimCode: string | null;
  userId: string | null;
  submittedAt: string;
  listing: { id: string; name: string; area: string | null; status: string; promotedPgId: string | null } | null;
}

interface ClaimsResponse {
  claims: ClaimRow[];
  stats: { total: number; submitted: number; approved: number; rejected: number };
}

const STATUS_BADGE: Record<string, string> = {
  SUBMITTED: 'bg-yellow-100 text-yellow-800',
  APPROVED: 'bg-green-100 text-green-800',
  REJECTED: 'bg-red-100 text-red-800',
};

export default function ClaimApprovals() {
  const queryClient = useQueryClient();
  const { showToast } = useAppStore();

  const { data, isLoading } = useQuery({
    queryKey: ['admin-claims'],
    queryFn: async (): Promise<ClaimsResponse> => {
      const res = await authFetch('/api/pg-directory/claim/admin');
      if (!res.ok) throw new Error('Failed to fetch claims');
      return res.json();
    },
  });

  const actMutation = useMutation({
    mutationFn: async ({ claimId, action }: { claimId: string; action: 'approve' | 'reject' }) => {
      const res = await authFetch('/api/pg-directory/claim/admin', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ claimId, action }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to process claim');
      return body;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin-claims'] });
      showToast(variables.action === 'approve' ? 'Claim approved — owner dashboard access enabled' : 'Claim rejected');
    },
    onError: (err: Error) => showToast(err.message || 'Failed to process claim'),
  });

  const claims = data?.claims || [];
  const stats = data?.stats || { total: 0, submitted: 0, approved: 0, rejected: 0 };
  const submitted = claims.filter((c) => c.status === 'SUBMITTED');
  const processed = claims.filter((c) => c.status !== 'SUBMITTED');

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Claims', value: stats.total, color: 'bg-brand-teal/10 text-brand-teal' },
          { label: 'Pending Review', value: stats.submitted, color: 'bg-yellow-100 text-yellow-800' },
          { label: 'Approved', value: stats.approved, color: 'bg-green-100 text-green-800' },
          { label: 'Rejected', value: stats.rejected, color: 'bg-red-100 text-red-800' },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground font-medium">{s.label}</p>
              <p className={`text-2xl font-bold mt-1 ${s.color.split(' ')[1]}`}>{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center justify-between">
            <span className="flex items-center gap-2">
              <FileCheck className="size-4 text-brand-teal" /> Pending Claim Requests
            </span>
            <Badge variant="outline" className="text-xs">{submitted.length} waiting</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">{[...Array(3)].map((_, i) => <div key={i} className="h-24 bg-muted rounded animate-pulse" />)}</div>
          ) : submitted.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
              <FileCheck className="size-10 mx-auto mb-2 opacity-50" />
              <p>No pending claims — the queue is clear</p>
            </div>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {submitted.map((c) => (
                <div key={c.id} className="border rounded-xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm flex items-center gap-1.5">
                        <Building2 className="size-3.5 text-brand-teal shrink-0" />
                        <span className="truncate">{c.directoryName || c.listing?.name || 'Unknown PG'}</span>
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {c.listing?.area ? `${c.listing.area} · ` : ''}Listing status: {c.listing?.status || 'unknown'}
                      </p>
                    </div>
                    <Badge className={`${STATUS_BADGE[c.status] || 'bg-muted text-muted-foreground'} text-xs shrink-0`}>
                      {c.status}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <p className="text-muted-foreground">Claimant</p>
                      <p className="font-medium mt-0.5">{c.ownerName || '—'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Phone</p>
                      <p className="font-medium mt-0.5 flex items-center gap-1"><Phone className="size-3" />{c.phone || '—'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Phone matches listing</p>
                      <p className="font-medium mt-0.5 flex items-center gap-1">
                        {c.phoneMatch === true ? (
                          <><ShieldCheck className="size-3.5 text-green-600" /> Matched</>
                        ) : c.phoneMatch === false ? (
                          <><ShieldAlert className="size-3.5 text-amber-600" /> Not matched</>
                        ) : 'Unknown'}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Submitted</p>
                      <p className="font-medium mt-0.5 flex items-center gap-1">
                        <Clock className="size-3" />
                        {new Date(c.submittedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      </p>
                    </div>
                  </div>

                  {c.message && <p className="text-xs text-muted-foreground bg-muted rounded-lg p-2">{c.message}</p>}

                  <div className="flex gap-2 pt-1">
                    <Button
                      size="sm"
                      className="h-8 text-xs bg-green-600 hover:bg-green-700 text-white"
                      onClick={() => actMutation.mutate({ claimId: c.id, action: 'approve' })}
                      disabled={actMutation.isPending}
                    >
                      {actMutation.isPending && actMutation.variables?.claimId === c.id ? (
                        <Loader2 className="size-3 mr-1 animate-spin" />
                      ) : (
                        <Check className="size-3 mr-1" />
                      )}
                      Approve claim
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      className="h-8 text-xs"
                      onClick={() => actMutation.mutate({ claimId: c.id, action: 'reject' })}
                      disabled={actMutation.isPending}
                    >
                      <X className="size-3 mr-1" /> Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {processed.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Processed Claims</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {processed.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 border-b pb-2 last:border-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{c.directoryName || 'Unknown PG'}</p>
                    <p className="text-xs text-muted-foreground">{c.ownerName} · {new Date(c.submittedAt).toLocaleDateString('en-IN')}</p>
                  </div>
                  <Badge className={`${STATUS_BADGE[c.status] || 'bg-muted text-muted-foreground'} text-xs shrink-0`}>
                    {c.status}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
