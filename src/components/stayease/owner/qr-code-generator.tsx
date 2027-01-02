'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import QRCode from 'qrcode';
import {
  Download, Printer, Share2, QrCode, Building2, MapPin, Star, Users, BedDouble, Copy, CheckCircle2, Loader2,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { BADGE } from '@/lib/constants';
import type { PG } from '@/lib/types';

/** Escapes HTML special characters to prevent XSS when interpolating into HTML strings. */
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export default function QRCodeGenerator() {
  const { goBack, showToast, currentUser } = useAppStore();
  const ownerId = currentUser?.id;
  const [pgs, setPgs] = useState<PG[]>([]);
  const [selectedPgId, setSelectedPgId] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ownerId) {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const pgsRes = await authFetch(`/api/pgs?ownerId=${ownerId}`);
        if (pgsRes.ok) {
          const json = await pgsRes.json();
          const data = json && typeof json === 'object' && 'data' in json ? json.data : json;
          const pgsData = Array.isArray(data) ? data : [];
          setPgs(pgsData);
          if (pgsData.length > 0 && !selectedPgId) setSelectedPgId(pgsData[0].id);
        }
      } catch { /* */ }
      finally { setLoading(false); }
    })();
  }, [ownerId]);

  const selectedPG = pgs.find(p => p.id === selectedPgId);

  const generateQR = useCallback(async (pgId: string) => {
    if (!pgId) return;
    setGenerating(true);
    try {
      const url = `${window.location.origin}/join/${pgId}`;
      const dataUrl = await QRCode.toDataURL(url, { width: 280, margin: 2, color: { dark: '#1E40AF', light: '#FFFFFF' }, errorCorrectionLevel: 'H' });
      setQrDataUrl(dataUrl);
    } catch { showToast('Failed to generate QR code'); }
    finally { setGenerating(false); }
  }, [showToast]);

  useEffect(() => { if (selectedPgId) generateQR(selectedPgId); }, [selectedPgId, generateQR]);

  const handleDownload = () => {
    if (!qrDataUrl || !selectedPG) return;
    const link = document.createElement('a');
    link.download = `stayeg-qr-${selectedPG.name.replace(/\s+/g, '-').toLowerCase()}.png`;
    link.href = qrDataUrl;
    link.click();
    showToast('QR code downloaded!');
  };

  const handlePrint = () => {
    if (!selectedPG) return;
    const pw = window.open('', '_blank');
    if (!pw) return;
    const safeName = escapeHtml(selectedPG.name);
    const safeAddr = escapeHtml(selectedPG.address);
    const safeCity = escapeHtml(selectedPG.city);
    const safeTitle = escapeHtml(`StayEg QR - ${selectedPG.name}`);
    pw.document.write(`<!DOCTYPE html><html><head><title>${safeTitle}</title><style>body{font-family:-apple-system,sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0;padding:20px;background:#fff}.c{text-align:center;max-width:400px}.logo{font-size:24px;font-weight:bold;color:#1E40AF;margin-bottom:4px}.logo span{color:#4E8D9C}.tagline{font-size:12px;color:#6B7280;margin-bottom:24px}.qr{width:250px;height:250px;margin:0 auto 20px;border:3px solid #E5E7EB;border-radius:12px;padding:8px}.name{font-size:20px;font-weight:700;color:#111827;margin-bottom:4px}.addr{font-size:13px;color:#6B7280;margin-bottom:12px}.scan{font-size:14px;color:#1E40AF;font-weight:600;margin-top:16px}.footer{font-size:10px;color:#9CA3AF;margin-top:24px}</style></head><body><div class="c"><div class="logo">Stay<span>Eg</span></div><div class="tagline">India&apos;s Smart PG Ecosystem</div><img class="qr" src="${qrDataUrl}" alt="QR" /><div class="name">${safeName}</div><div class="addr">${safeAddr}, ${safeCity}</div><div class="scan">📱 Scan to view &amp; book</div><div class="footer">Powered by StayEg</div></div><script>window.onload=function(){window.print()}</script></body></html>`);
    pw.document.close();
  };

  const handleCopyLink = async () => {
    if (!selectedPgId) return;
    try { await navigator.clipboard.writeText(`${window.location.origin}/join/${selectedPgId}`); setCopied(true); showToast('Link copied!'); setTimeout(() => setCopied(false), 2000); } catch { showToast('Failed to copy'); }
  };

  if (loading) {
    return <div className="p-4 md:p-6 space-y-6"><Skeleton className="h-10 w-40" /><div className="grid grid-cols-1 lg:grid-cols-2 gap-6"><Skeleton className="h-[500px] rounded-xl" /><Skeleton className="h-[500px] rounded-xl" /></div></div>;
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={goBack} className="text-muted-foreground hover:text-foreground"><QrCode className="size-5" /></Button>
        <div className="flex-1"><h1 className="text-2xl font-bold text-foreground">QR Code Generator</h1><p className="text-muted-foreground mt-0.5">Generate branded QR codes for your PG properties</p></div>
        <Badge variant="outline" className="text-brand-teal border-brand-teal/20 bg-brand-teal/10 px-3 py-1.5"><QrCode className="size-3.5 mr-1.5" />Smart Entry</Badge>
      </div>

      {/* PG Selector */}
      <Card className="rounded-xl"><CardContent className="p-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <div className="flex items-center gap-2 shrink-0"><Building2 className="size-4 text-brand-teal" /><span className="text-sm font-medium text-foreground">Select PG:</span></div>
          <Select value={selectedPgId} onValueChange={setSelectedPgId}><SelectTrigger className="w-full sm:w-80 h-11 rounded-lg border-border"><SelectValue placeholder="Choose a PG property" /></SelectTrigger><SelectContent>{pgs.map((pg) => <SelectItem key={pg.id} value={pg.id}>{pg.name} • {pg.city}</SelectItem>)}</SelectContent></Select>
        </div>
      </CardContent></Card>

      {selectedPgId && selectedPG && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <Card className="h-full rounded-xl"><CardHeader className="pb-3"><CardTitle className="text-base font-semibold flex items-center gap-2"><QrCode className="size-4 text-brand-teal" />QR Code</CardTitle></CardHeader>
              <CardContent className="flex flex-col items-center">
                <div className="relative p-6 bg-white rounded-2xl border border-border shadow-sm">
                  <div className="text-center mb-4"><span className="text-xl font-bold text-brand-deep">Stay</span><span className="text-xl font-bold text-brand-teal">Eg</span><p className="text-[10px] text-muted-foreground -mt-0.5">India&apos;s Smart PG Ecosystem</p></div>
                  {generating ? <div className="w-[280px] h-[280px] flex items-center justify-center"><Loader2 className="size-8 text-brand-teal animate-spin" /></div> : qrDataUrl ? <img src={qrDataUrl} alt="QR Code" className="w-[280px] h-[280px] rounded-lg" /> : <div className="w-[280px] h-[280px] bg-muted rounded-lg flex items-center justify-center"><p className="text-sm text-muted-foreground">Select a PG</p></div>}
                  <div className="text-center mt-4"><p className="font-semibold text-sm text-foreground">{selectedPG.name}</p><p className="text-xs text-muted-foreground mt-0.5">{selectedPG.address}, {selectedPG.city}</p></div>
                  <div className="text-center mt-3 pt-3 border-t border-border"><p className="text-[10px] text-muted-foreground">📱 Scan to view details & book instantly</p></div>
                </div>
                <div className="grid grid-cols-3 gap-3 mt-6 w-full">
                  <Button variant="outline" className="border-brand-teal/20 text-brand-teal hover:bg-brand-teal/10 rounded-xl h-10" onClick={handleDownload} disabled={generating || !qrDataUrl}><Download className="size-4 mr-1.5" /><span className="text-xs sm:text-sm">Download</span></Button>
                  <Button variant="outline" className="border-brand-teal/20 text-brand-teal hover:bg-brand-teal/10 rounded-xl h-10" onClick={handlePrint} disabled={generating || !qrDataUrl}><Printer className="size-4 mr-1.5" /><span className="text-xs sm:text-sm">Print</span></Button>
                  <Button variant="outline" className="border-brand-teal/20 text-brand-teal hover:bg-brand-teal/10 rounded-xl h-10" onClick={handleCopyLink} disabled={generating || !selectedPgId}>{copied ? <CheckCircle2 className="size-4 mr-1.5 text-green-500" /> : <Share2 className="size-4 mr-1.5" />}<span className="text-xs sm:text-sm">{copied ? 'Copied!' : 'Share'}</span></Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <Card className="h-full rounded-xl"><CardHeader className="pb-3"><CardTitle className="text-base font-semibold flex items-center gap-2"><Building2 className="size-4 text-brand-teal" />PG Information</CardTitle></CardHeader>
              <CardContent className="space-y-5">
                <div><h3 className="text-lg font-bold text-foreground">{selectedPG.name}</h3><div className="flex items-center gap-1.5 mt-1 text-muted-foreground"><MapPin className="size-3.5" /><span className="text-sm">{selectedPG.address}, {selectedPG.city}</span></div></div>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { icon: Star, label: `${selectedPG.rating}`, sub: `${selectedPG.totalReviews} reviews`, bg: 'bg-brand-teal/10', tc: 'text-brand-teal' },
                    { icon: BedDouble, label: `${rooms(selectedPG).length}`, sub: 'Rooms', bg: 'bg-brand-sage/10', tc: 'text-brand-sage' },
                    { icon: Users, label: `${selectedPG.price}`, sub: 'Starting ₹', bg: 'bg-blue-50 dark:bg-blue-900/20', tc: 'text-blue-500' },
                  ].map((s, i) => (
                    <div key={i} className="text-center p-3 rounded-xl bg-muted/50 border border-border"><s.icon className={`size-5 ${s.tc} mx-auto`} /><p className="text-lg font-bold text-foreground mt-1">{s.label}</p><p className="text-[10px] text-muted-foreground">{s.sub}</p></div>
                  ))}
                </div>
                <Separator />
                <div>
                  <h4 className="text-sm font-semibold text-foreground mb-2">Join URL</h4>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-muted rounded-lg px-3 py-2 text-xs text-muted-foreground truncate">
                      {typeof window !== 'undefined' ? `${window.location.origin}/join/${selectedPgId}` : `/join/${selectedPgId}`}
                    </div>
                    <Button size="icon" variant="outline" className="shrink-0 border-brand-teal/20 text-brand-teal hover:bg-brand-teal/10 rounded-lg" onClick={handleCopyLink}>{copied ? <CheckCircle2 className="size-4 text-green-500" /> : <Copy className="size-4" />}</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      )}
    </div>
  );
}

function rooms(pg: PG) { return pg.rooms || []; }
