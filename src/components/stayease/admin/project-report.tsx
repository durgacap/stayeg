'use client';

/**
 * Project Report — the StayEg product design & investor package
 * (Figma-style project file), embedded directly in the admin dashboard.
 *
 * A plain <iframe> cannot send an Authorization header, so the viewer first
 * exchanges the admin session for a short-lived signed "view ticket" and
 * loads the report with it. The report never loads for non-admins.
 *
 * FOUNDER'S FIX (scrolling + customization):
 *  - The report is ~55,000px tall inside a frame, so this viewer ships with
 *    EXPLICIT scrolling controls that work everywhere — including touch
 *    devices and nested preview frames where native iframe scrolling fails:
 *      1. Page jump — all 12 report pages as a dropdown (real anchors).
 *      2. Scroll up / down buttons (programmatic, touch-safe).
 *      3. Live reading-progress bar + current-page indicator.
 *      4. "Full screen" — opens the report in a new tab with native
 *         browser scrolling as the guaranteed fallback.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileText, Download, RefreshCw, ShieldCheck, Loader2,
  ChevronUp, ChevronDown, Maximize2, BookOpen, Navigation,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { authFetch } from '@/lib/api-client';

interface TicketResponse {
  success?: boolean;
  ticket?: string;
  error?: string;
}

/** The 12 pages of the report document (real anchors inside the HTML file). */
const REPORT_PAGES = [
  { id: 'p00', label: '00 · Cover & Index' },
  { id: 'p01', label: '01 · Design System' },
  { id: 'p01b', label: '01b · Icon Library' },
  { id: 'p02', label: '02 · Tenant Web — Screens' },
  { id: 'p03', label: '03 · Mobile App (PWA to Native)' },
  { id: 'p04', label: '04 · Owner Dashboard — Current + Vision' },
  { id: 'p05', label: '05 · User Flows' },
  { id: 'p06', label: '06 · PRD — Feature Inventory' },
  { id: 'p07', label: '07 · Product Status Tracker (Real)' },
  { id: 'p08', label: '08 · Architecture — 4-Layer Matrix' },
  { id: 'p09', label: '09 · Investor Deck — 15 Slides' },
  { id: 'p10', label: '10 · Appendix — Audit, Model, Q&A' },
] as const;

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
  const [progress, setProgress] = useState(0); // 0..1 reading progress
  const [currentPage, setCurrentPage] = useState<string>('p00');
  const frameRef = useRef<HTMLIFrameElement>(null);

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

  /** Same-origin document of the report (null while loading / blocked). */
  const getDoc = useCallback((): Document | null => {
    try {
      return frameRef.current?.contentDocument || null;
    } catch {
      return null;
    }
  }, []);

  /** Programmatic scroll — the touch-safe scrolling option. */
  const scrollBy = useCallback((dir: 'up' | 'down') => {
    const doc = getDoc();
    const win = frameRef.current?.contentWindow;
    if (!doc || !win) return;
    const step = Math.max(320, Math.round((win.innerHeight || 600) * 0.85));
    doc.documentElement.scrollBy({ top: dir === 'down' ? step : -step, behavior: 'smooth' });
  }, [getDoc]);

  /** Jump to a real report page anchor. */
  const jumpToPage = useCallback((pageId: string) => {
    const doc = getDoc();
    if (!doc) return;
    const el = doc.getElementById(pageId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else doc.documentElement.scrollTop = 0;
    setCurrentPage(pageId);
  }, [getDoc]);

  /** Track reading progress + which page is on screen (same-origin). */
  useEffect(() => {
    if (!ticket) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const doc = getDoc();
        if (!doc) return;
        const de = doc.documentElement;
        const max = de.scrollHeight - de.clientHeight;
        setProgress(max > 0 ? Math.min(1, Math.max(0, de.scrollTop / max)) : 0);
        // Current page = last section whose top is above the viewport top +80px
        let current = REPORT_PAGES[0].id;
        for (const p of REPORT_PAGES) {
          const el = doc.getElementById(p.id);
          if (el && el.getBoundingClientRect().top <= 90) current = p.id;
        }
        setCurrentPage(current);
      });
    };
    // Attach once the frame document exists (retry a few times after load)
    let tries = 0;
    const attach = () => {
      const doc = getDoc();
      if (doc) {
        doc.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
        return true;
      }
      return false;
    };
    const t = setInterval(() => {
      tries += 1;
      if (attach() || tries > 20) clearInterval(t);
    }, 300);
    return () => {
      clearInterval(t);
      if (raf) window.cancelAnimationFrame(raf);
      const doc = getDoc();
      if (doc) doc.removeEventListener('scroll', onScroll);
    };
  }, [ticket, nonce, getDoc]);

  const src = ticket
    ? `/api/admin/project-report?ticket=${encodeURIComponent(ticket)}`
    : null;
  const pdfSrc = ticket
    ? `/api/admin/project-report?ticket=${encodeURIComponent(ticket)}&format=pdf`
    : null;

  const pct = Math.round(progress * 100);

  return (
    <div className="space-y-4">
      {/* ── Section header ── */}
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

      {/* ── Customized viewer toolbar ── */}
      <div className="rounded-2xl border border-border bg-card shadow-sm p-3 flex flex-col md:flex-row md:items-center gap-2.5 md:gap-3">
        {/* Page jump */}
        <div className="flex items-center gap-2 min-w-0 md:w-[340px]">
          <Navigation className="size-4 text-brand-teal shrink-0" aria-hidden />
          <Select value={currentPage} onValueChange={jumpToPage} disabled={!src}>
            <SelectTrigger
              className="h-9 w-full"
              aria-label="Jump to a page of the report"
            >
              <span className="flex items-center gap-2 min-w-0">
                <BookOpen className="size-3.5 text-muted-foreground shrink-0" />
                <SelectValue placeholder="Jump to page" />
              </span>
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {REPORT_PAGES.map((p) => (
                <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Scroll controls */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            onClick={() => scrollBy('up')}
            disabled={!src}
            aria-label="Scroll report up"
            title="Scroll up"
          >
            <ChevronUp className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            onClick={() => scrollBy('down')}
            disabled={!src}
            aria-label="Scroll report down"
            title="Scroll down"
          >
            <ChevronDown className="size-4" />
          </Button>
          <span className="text-[11px] text-muted-foreground tabular-nums w-11 text-center" aria-live="polite">
            {pct}%
          </span>
        </div>

        {/* Reading progress */}
        <div className="flex-1 min-w-[120px]">
          <div className="h-2 rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Reading progress">
            <div
              className="h-full rounded-full bg-gradient-to-r from-brand-deep to-brand-teal transition-[width] duration-150"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Full screen — native scrolling fallback */}
        <Button
          variant="outline"
          size="sm"
          className="h-9 shrink-0"
          onClick={() => src && window.open(src, '_blank')}
          disabled={!src}
          aria-label="Open the report full screen in a new tab"
          title="Open full screen (native scrolling)"
        >
          <Maximize2 className="size-3.5" /> Full screen
        </Button>
      </div>

      {/* ── The report frame ── */}
      <div className="rounded-2xl border border-border overflow-hidden bg-white shadow-sm relative">
        {/* Thin reading progress along the top edge of the frame */}
        <div className="absolute top-0 left-0 right-0 h-[3px] z-10 bg-transparent">
          <div
            className="h-full bg-brand-teal transition-[width] duration-150"
            style={{ width: `${pct}%` }}
            aria-hidden
          />
        </div>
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
            ref={frameRef}
            src={src}
            title="StayEg Project Report (admin only)"
            className="w-full h-[calc(100vh-230px)] min-h-[560px] bg-white"
            scrolling="yes"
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

      <p className="text-xs text-muted-foreground leading-relaxed">
        Scroll with the arrow buttons or the page jump above — they work on every device, even where
        touch scrolling inside frames does not. Use <span className="font-medium text-foreground">Full screen</span> for
        native scrolling in a new tab, or the PDF button for a print-ready copy to share with investors.
        The report loads through the secure admin API with a short-lived signed pass — tenants, owners
        and visitors can never open it.
      </p>
    </div>
  );
}
