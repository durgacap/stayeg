'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Html5Qrcode } from 'html5-qrcode';
import {
  QrCode, ScanLine, ArrowLeft, CameraOff, Loader2, AlertCircle, Keyboard, CheckCircle2,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAppStore } from '@/store/use-app-store';

/** Extract a PG id from a scanned QR payload. Accepts:
 *  - https://stayeg.in/join/<pgId>   (current owner QR)
 *  - https://stayeg.in/?pg=<pgId>    (legacy QRs)
 *  - a bare PG id (uuid-like) typed/pasted by the user
 */
export function extractPgId(raw: string): string | null {
  const text = (raw || '').trim();
  if (!text) return null;
  const joinMatch = text.match(/\/join\/([a-zA-Z0-9-]{6,})/);
  if (joinMatch) return joinMatch[1];
  const pgParam = text.match(/[?&]pg=([a-zA-Z0-9-]{6,})/);
  if (pgParam) return pgParam[1];
  if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(text)) return text;
  return null;
}

const READER_ID = 'stayeg-qr-reader-region';

export default function QRScanner() {
  const { showToast, goBack } = useAppStore();
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const startingRef = useRef(false);
  const [cameraState, setCameraState] = useState<'starting' | 'scanning' | 'denied' | 'unavailable' | 'stopped'>('starting');
  const [manualCode, setManualCode] = useState('');
  const [lastError, setLastError] = useState('');

  const stopScanner = useCallback(() => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (scanner) {
      try { void scanner.stop().then(() => scanner.clear()).catch(() => {}); } catch { /* noop */ }
    }
  }, []);

  const handleDecoded = useCallback((decodedText: string) => {
    stopScanner();
    setCameraState('stopped');
    const pgId = extractPgId(decodedText);
    if (!pgId) {
      showToast('This is not a StayEg PG QR code');
      // restart after a short pause so the tenant can try again
      setTimeout(() => setCameraState('scanning'), 50);
      return;
    }
    // Open the PG joining form (shared session — the tenant stays logged in)
    window.location.assign(`/join/${pgId}`);
  }, [showToast, stopScanner]);

  useEffect(() => {
    if (cameraState !== 'scanning' || scannerRef.current || startingRef.current) return;
    startingRef.current = true;
    let cancelled = false;

    const start = async () => {
      const scanner = new Html5Qrcode(READER_ID, { verbose: false });
      scannerRef.current = scanner;
      try {
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText) => { if (!cancelled) handleDecoded(decodedText); },
          () => { /* per-frame decode misses — ignore */ }
        );
        if (!cancelled) setCameraState('scanning');
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (/permission|NotAllowed/i.test(msg)) {
          setCameraState('denied');
        } else {
          setCameraState('unavailable');
          setLastError(msg);
        }
        scannerRef.current = null;
      } finally {
        startingRef.current = false;
      }
    };
    start();

    return () => {
      cancelled = true;
      stopScanner();
    };
  }, [cameraState, handleDecoded, stopScanner]);

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const pgId = extractPgId(manualCode);
    if (!pgId) {
      showToast('Paste a valid StayEg PG link or QR value');
      return;
    }
    window.location.assign(`/join/${pgId}`);
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-5 pb-28 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => goBack()} aria-label="Go back">
          <ArrowLeft className="size-5" />
        </Button>
        <div>
          <h1 className="text-xl font-bold text-foreground">Scan PG QR</h1>
          <p className="text-xs text-muted-foreground">Point your camera at the QR code at your PG entrance</p>
        </div>
      </div>

      {/* Camera viewfinder */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="rounded-2xl overflow-hidden">
          <div className="relative bg-zinc-900">
            <div id={READER_ID} className="w-full [&_video]:!w-full [&_video]:!h-auto [&_video]:!object-cover [&_canvas]:hidden" />
            {cameraState !== 'scanning' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center p-6 min-h-[280px]">
                {cameraState === 'starting' && (
                  <>
                    <Loader2 className="size-8 text-white/80 animate-spin" />
                    <p className="text-sm text-white/80">Starting camera...</p>
                  </>
                )}
                {cameraState === 'denied' && (
                  <>
                    <CameraOff className="size-10 text-white/70" />
                    <p className="text-sm font-medium text-white">Camera access blocked</p>
                    <p className="text-xs text-white/60 max-w-[260px]">Allow camera permission for this site in your browser settings, then tap Retry. You can also paste the code below.</p>
                    <Button size="sm" variant="outline" onClick={() => setCameraState('scanning')} className="bg-white text-zinc-900 hover:bg-white/90">Retry camera</Button>
                  </>
                )}
                {(cameraState === 'unavailable' || cameraState === 'stopped') && (
                  <>
                    <AlertCircle className="size-10 text-white/70" />
                    <p className="text-sm font-medium text-white">Camera not available</p>
                    <p className="text-xs text-white/60 max-w-[260px]">{lastError ? `Tip: ${lastError.slice(0, 90)}` : 'Use the manual code box below instead.'}</p>
                    {cameraState === 'unavailable' && (
                      <Button size="sm" variant="outline" onClick={() => setCameraState('scanning')} className="bg-white text-zinc-900 hover:bg-white/90">Try again</Button>
                    )}
                  </>
                )}
              </div>
            )}
            {cameraState === 'scanning' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="size-56 rounded-3xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                <ScanLine className="absolute size-10 text-white/90 animate-pulse" />
              </div>
            )}
          </div>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <QrCode className="size-3.5 text-brand-teal shrink-0" />
              Scan the StayEg QR printed at the PG — the joining form opens instantly with that PG pre-selected.
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Manual fallback */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Keyboard className="size-4 text-brand-teal" />
              No camera? Enter the code
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitManual} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="manual-qr">PG link or code</Label>
                <Input
                  id="manual-qr"
                  placeholder="stayeg.in/join/… or paste the PG link"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-xl">
                <CheckCircle2 className="size-4 mr-2" />Open joining form
              </Button>
            </form>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
