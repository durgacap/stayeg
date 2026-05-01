'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Building2, Mail, ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { useAppStore } from '@/store/use-app-store';

const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: { duration: 0.3, ease: 'easeOut' as const },
};

export default function ForgotPasswordPage() {
  const { setCurrentView, showToast } = useAppStore();
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);

  const handleSubmit = async () => {
    if (!email || !email.includes('@')) {
      showToast('Please enter a valid email address');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();

      if (res.ok) {
        setIsSent(true);
        showToast(data.simulated ? 'Reset instructions generated (check dev console)' : 'Password reset link sent to your email');
      } else {
        showToast(data.error || 'Failed to send reset link');
      }
    } catch {
      showToast('Network error. Please try again.');
    }
    setIsSubmitting(false);
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4 py-8 bg-gradient-to-br from-brand-deep/5 via-brand-teal/8 to-background">
      <motion.div
        className="w-full max-w-md"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
      >
        {/* Branding */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center size-14 bg-gradient-to-br from-brand-deep to-brand-teal rounded-2xl shadow-lg shadow-brand-teal/20 mb-3">
            <Building2 className="size-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">
            <span className="text-brand-teal">StayEg</span>
          </h1>
        </div>

        <Card className="shadow-xl shadow-brand-teal/10 border border-border bg-card">
          <CardContent className="p-6">
            {!isSent ? (
              <motion.div key="form" {...fadeInUp}>
                <div className="text-center mb-6">
                  <div className="inline-flex items-center justify-center size-16 bg-brand-teal/15 rounded-2xl mb-3">
                    <Mail className="size-7 text-brand-teal" />
                  </div>
                  <h2 className="text-lg font-bold text-foreground">Forgot Password?</h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    Enter your email and we&apos;ll send you a reset token.
                  </p>
                </div>

                <div className="space-y-2 mb-4">
                  <Label htmlFor="reset-email" className="text-sm font-medium text-foreground">
                    Email Address
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                    <Input
                      id="reset-email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                      className="pl-10 h-11 border-border focus:border-brand-teal focus:ring-brand-teal/20"
                    />
                  </div>
                </div>

                <Button
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="w-full h-11 bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white font-semibold rounded-xl shadow-lg shadow-brand-teal/20 transition-all"
                >
                  {isSubmitting ? (
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                      className="size-5 border-2 border-white/30 border-t-white rounded-full"
                    />
                  ) : (
                    <>
                      Send Reset Link
                      <ArrowRight className="size-4 ml-2" />
                    </>
                  )}
                </Button>

                <button
                  onClick={() => setCurrentView('LOGIN')}
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mt-4 font-medium w-full justify-center"
                >
                  <ArrowLeft className="size-4" />
                  Back to Login
                </button>
              </motion.div>
            ) : (
              <motion.div key="success" {...fadeInUp}>
                <div className="text-center">
                  <div className="inline-flex items-center justify-center size-16 bg-green-100 dark:bg-green-900/30 rounded-2xl mb-4">
                    <CheckCircle2 className="size-7 text-green-600" />
                  </div>
                  <h2 className="text-lg font-bold text-foreground mb-2">Check Your Email</h2>
                  <p className="text-sm text-muted-foreground mb-2">
                    We&apos;ve sent a password reset token to:
                  </p>
                  <p className="text-sm font-semibold text-foreground mb-6">{email}</p>
                  <p className="text-xs text-muted-foreground mb-6">
                    The token can be used to reset your password from your Profile page.
                    It expires in 1 hour.
                  </p>

                  <div className="flex gap-3">
                    <Button
                      variant="outline"
                      onClick={() => { setIsSent(false); setEmail(''); }}
                      className="flex-1"
                    >
                      Try Again
                    </Button>
                    <Button
                      onClick={() => setCurrentView('LOGIN')}
                      className="flex-1 bg-gradient-to-r from-brand-deep to-brand-teal text-white"
                    >
                      Back to Login
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
