'use client';

/**
 * Project Report — the StayEg product design & investor package
 * (Figma-style project file), embedded directly in the admin dashboard.
 *
 * A plain <iframe> cannot send an Authorization header, so the viewer first
 * exchanges the admin session for a short-lived signed "view ticket" and
 * loads the report with it. The report never loads for non-admins.
 */

import { useEffect, useState } from 'react';
import { FileText, Download, RefreshCw, ShieldCheck, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { authFetch } from '@/lib/api-client';

interface TicketResponse {
  success?: boolean;
  ticket?: string;
  error?: string;
}

async function requestTicket(): Promise<{ ok: boolean; ticket?: string; error?: string }> {
  try {
    const res = await authFetch('/api/admin/project-report', { method: 'POST' });
    const data = (await res.json().catch(() => null)) as TicketResponse | null;
    if (res.ok && data?.ticket) return { ok: true, ticket: data.ticket };
    return { ok: false, error: data?.error || 'Could not open the report' };
  } catch {
    return { ok: false, error: 'Network error while opening the report' };
  }
}

export default function ProjectReportView() {
  const [ticket, setTicket] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0); // bump to re-request (reload button)

  useEffect(() => {
    let cancelled = false;
    const open = async () => {
      setLoading(true);
      setError(null);
      const r = await requestTicket();
      if (cancelled) return;
      if (r.ok && r.ticket) setTicket(r.ticket);
      else setError(r.error || 'Could not open the report');
      setLoading(false);
    };
    void open();
    return () => { cancelled = true; };
  }, [nonce]);

  const src = ticket
    ? `/api/admin/project-report?ticket=${encodeURIComponent(ticket)}`
    : null;
  const pdfSrc = ticket
    ? `/api/admin/project-report?ticket=${encodeURIComponent(ticket)}&format=pdf`
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-brand-teal/10 p-2.5 shrink-0">
            <FileText className="size-5 text-brand-teal" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">StayEg Project Report</h3>
            <p className="text-sm text-muted-foreground">
              Product design and investor package — the complete project file, right inside your dashboard.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300 text-xs gap-1">
            <ShieldCheck className="size-3" /> Admin-only access
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setNonce((n) => n + 1)}
            aria-label="Reload report"
          >
            <RefreshCw className="size-3.5" /> Reload
          </Button>
          {pdfSrc && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.open(pdfSrc, '_blank')}
              aria-label="Open PDF version"
            >
              <Download className="size-3.5" /> PDF
            </Button>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-border overflow-hidden bg-white shadow-sm relative">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-10">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Opening the report…
            </div>
          </div>
        )}
        {src ? (
          <iframe
            key={src + nonce}
            src={src}
            title="StayEg Project Report (admin only)"
            className="w-full h-[70vh] min-h-[520px]"
          />
        ) : (
          !loading && (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm text-destructive">{error}</p>
              <Button variant="outline" size="sm" onClick={() => setNonce((n) => n + 1)}>Try again</Button>
            </div>
          )
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        The report loads through the secure admin API with a short-lived signed pass — tenants, owners and
        visitors can never open it. Use the PDF button for a print-ready copy to share with investors.
      </p>
    </div>
  );
}
