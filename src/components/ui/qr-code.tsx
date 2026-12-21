'use client';

import { QRCodeSVG } from 'qrcode.react';
import { Copy, Download, Share2, QrCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { toast } from 'sonner';

interface QRCodeDisplayProps {
  value: string;
  pgName?: string;
  size?: number;
  className?: string;
}

export function QRCodeDisplay({ value, pgName, size = 200, className = '' }: QRCodeDisplayProps) {
  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    toast.success('Link copied to clipboard!');
  };

  const handleDownload = () => {
    const svgEl = document.querySelector(`[data-qr="${CSS.escape(value)}"]`);
    if (!svgEl) return;
    const svgData = new XMLSerializer().serializeToString(svgEl);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      canvas.width = size * 2;
      canvas.height = size * 2;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const link = document.createElement('a');
      link.download = `${(pgName || 'stayeg').replace(/[^a-zA-Z0-9]/g, '-')}-qr.png`;
      link.href = canvas.toDataURL();
      link.click();
      toast.success('QR code downloaded!');
    };
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `StayEg - ${pgName || 'PG'}`,
          text: `Check out ${pgName || 'this PG'} on StayEg!`,
          url: value,
        });
      } catch {
        /* user cancelled */
      }
    } else {
      handleCopy();
    }
  };

  return (
    <div className={`flex flex-col items-center gap-4 ${className}`}>
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-border">
        <QRCodeSVG
          value={value}
          size={size}
          level="H"
          includeMargin={false}
          data-qr={value}
          fgColor="#0F766E"
          bgColor="#FFFFFF"
        />
      </div>
      {pgName && (
        <div className="text-center">
          <p className="text-sm font-semibold text-foreground">{pgName}</p>
          <p className="text-xs text-muted-foreground mt-0.5 max-w-[200px] truncate">{value}</p>
        </div>
      )}
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={handleCopy} className="text-xs">
          <Copy className="size-3.5 mr-1" />
          Copy
        </Button>
        <Button variant="outline" size="sm" onClick={handleDownload} className="text-xs">
          <Download className="size-3.5 mr-1" />
          Save
        </Button>
        <Button variant="outline" size="sm" onClick={handleShare} className="text-xs">
          <Share2 className="size-3.5 mr-1" />
          Share
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground text-center">
        Print this QR code and place it at your PG entrance. Tenants can scan it to get details
        instantly.
      </p>
    </div>
  );
}

interface QRCodeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pgId: string;
  pgName: string;
}

export function QRCodeDialog({ open, onOpenChange, pgId, pgName }: QRCodeDialogProps) {
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const qrValue = `${baseUrl}/?pg=${pgId}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="size-5 text-brand-teal" />
            PG QR Code
          </DialogTitle>
          <DialogDescription>
            Share this QR code with potential tenants. They can scan it to view your PG details and
            book directly.
          </DialogDescription>
        </DialogHeader>
        <QRCodeDisplay value={qrValue} pgName={pgName} size={180} />
      </DialogContent>
    </Dialog>
  );
}
