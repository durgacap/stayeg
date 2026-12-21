'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Phone, CheckCircle, ArrowRight, Shield, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAppStore } from '@/store/use-app-store';

export default function WhatsAppSetupScreen() {
  const { whatsappNumber, whatsappVerified, setWhatsappNumber, setWhatsappVerified, goBack, showToast } = useAppStore();
  const [phone, setPhone] = useState(whatsappNumber?.replace('+91', '') || '');
  const [step, setStep] = useState<'enter' | 'verify' | 'done'>(
    whatsappVerified ? 'done' : 'enter'
  );

  const handleSendOTP = () => {
    if (phone.length < 10) return;
    setStep('verify');
  };

  const handleVerify = () => {
    setWhatsappNumber(`+91${phone}`);
    setWhatsappVerified(true);
    setStep('done');
    showToast('WhatsApp number verified!');
  };

  const handleOpenWhatsApp = () => {
    window.open(`https://wa.me/${(whatsappNumber || '').replace('+', '')}`, '_blank');
  };

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Header info */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="border-0 shadow-sm bg-gradient-to-br from-green-500/5 to-emerald-500/5">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="size-12 rounded-2xl bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" className="size-6 text-white" fill="currentColor">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
              </div>
              <div>
                <h2 className="text-base font-semibold text-foreground">WhatsApp Setup</h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Connect your WhatsApp number to send messages and reminders to tenants directly.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Steps */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
        <div className="flex items-center gap-2 mb-4">
          {['enter', 'verify', 'done'].map((s, i) => (
            <div key={s} className="flex items-center gap-2 flex-1">
              <div className={`flex items-center justify-center size-7 rounded-full text-xs font-bold ${
                step === s ? 'bg-brand-teal text-white' :
                ['enter', 'verify', 'done'].indexOf(step) > i ? 'bg-emerald-500 text-white' :
                'bg-muted text-muted-foreground'
              }`}>
                {['enter', 'verify', 'done'].indexOf(step) > i ? (
                  <CheckCircle className="size-4" />
                ) : (
                  i + 1
                )}
              </div>
              {i < 2 && <div className="flex-1 h-0.5 bg-border" />}
            </div>
          ))}
        </div>
      </motion.div>

      {/* Step: Enter Phone */}
      {step === 'enter' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4 space-y-4">
              <h3 className="text-sm font-semibold text-foreground">Enter WhatsApp Number</h3>
              <p className="text-xs text-muted-foreground">Enter the phone number linked to your WhatsApp Business or personal account.</p>
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Phone className="size-4" />
                  <span>+91</span>
                </div>
                <Input
                  type="tel"
                  placeholder="WhatsApp number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="pl-20 h-12 text-base rounded-xl"
                  maxLength={10}
                />
              </div>
              <Button
                onClick={handleSendOTP}
                disabled={phone.length < 10}
                className="w-full h-12 bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-xl font-semibold min-h-[48px]"
              >
                Send Verification Code <ArrowRight className="size-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Step: Verify */}
      {step === 'verify' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4 space-y-4">
              <h3 className="text-sm font-semibold text-foreground">Verify Number</h3>
              <p className="text-xs text-muted-foreground">
                We sent a code to +91 {phone}. Enter it below (any 6 digits for demo).
              </p>
              <Input
                type="text"
                placeholder="6-digit code"
                maxLength={6}
                className="h-12 text-base text-center tracking-[0.5em] rounded-xl"
              />
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={() => setStep('enter')}
                  className="flex-1 h-12 rounded-xl font-semibold min-h-[48px]"
                >
                  Back
                </Button>
                <Button
                  onClick={handleVerify}
                  className="flex-1 h-12 bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-xl font-semibold min-h-[48px]"
                >
                  Verify
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Step: Done */}
      {step === 'done' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-6 text-center space-y-4">
              <div className="size-16 rounded-full bg-emerald-500/10 flex items-center justify-center mx-auto">
                <CheckCircle className="size-8 text-emerald-500" />
              </div>
              <h3 className="text-base font-semibold text-foreground">WhatsApp Connected!</h3>
              <p className="text-xs text-muted-foreground">
                Your WhatsApp number <span className="font-medium text-foreground">{whatsappNumber}</span> is verified.
              </p>
              <div className="bg-muted/50 rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Shield className="size-4 text-emerald-500" />
                  <span>Messages sent via wa.me links</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <MessageSquare className="size-4 text-emerald-500" />
                  <span>Track sent messages in Messages tab</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Phone className="size-4 text-emerald-500" />
                  <span>Tenants receive on their WhatsApp</span>
                </div>
              </div>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={goBack}
                  className="flex-1 h-12 rounded-xl font-semibold min-h-[48px]"
                >
                  Done
                </Button>
                <Button
                  onClick={handleOpenWhatsApp}
                  className="flex-1 h-12 bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-xl font-semibold min-h-[48px]"
                >
                  Open WhatsApp
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Help Info */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <h4 className="text-xs font-semibold text-foreground mb-2">How it works</h4>
            <div className="space-y-2 text-xs text-muted-foreground">
              <p>1. Set up your WhatsApp number (one-time)</p>
              <p>2. Select tenants and type a message or use AI</p>
              <p>3. Choose WhatsApp, In-App, or Both</p>
              <p>4. Tap Send — WhatsApp opens with your message!</p>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      <div className="h-4" />
    </div>
  );
}
