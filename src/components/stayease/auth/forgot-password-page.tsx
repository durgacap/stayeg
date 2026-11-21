'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Building2, Mail, ArrowLeft, ArrowRight, CheckCircle2, KeyRound, Lock, Eye, EyeOff, RefreshCw, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { useAppStore } from '@/store/use-app-store';

const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: { duration: 0.3, ease: 'easeOut' as const },
};

type Stage = 'email' | 'code-and-password' | 'done';

export default function ForgotPasswordPage() {
  const { setCurrentView, showToast } = useAppStore();
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stage, setStage] = useState<Stage>('email');
  const [successMsg, setSuccessMsg] = useState('');

  /* code + new password state */
  const [otp, setOtp] = useState('');
  const [fallbackCode, setFallbackCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const t = setInterval(() => setResendCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [resendCountdown]);

  /* ── Step 1: send the REAL recovery email ── */
  const handleSendCode = async () => {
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

      if (res.ok && data.emailSent) {
        setStage('code-and-password');
        setResendCountdown(45);
        setFallbackCode('');
        showToast('Reset code emailed to ' + email + '. Check your inbox (and spam).');
      } else if (res.ok && data.fallbackCode) {
        // Email service unavailable — in-app gate code so the owner is never locked out
        setStage('code-and-password');
        setResendCountdown(45);
        setFallbackCode(String(data.fallbackCode));
        showToast('Email delivery is temporarily unavailable — use the code shown below.');
      } else if (res.ok) {
        showToast(data.message || 'Could not send the reset email. Please try again.');
      } else {
        showToast(data.error || data.message || 'Failed to send reset code');
      }
    } catch {
      showToast('Network error. Please try again.');
    }
    setIsSubmitting(false);
  };

  /* ── Step 2: verify code + set new password ── */
  const handleReset = async () => {
    if (otp.length !== 6) { showToast('Enter the 6-digit code from your email'); return; }
    if (newPassword.length < 8) { showToast('New password must be at least 8 characters'); return; }
    if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      showToast('Password must include at least one letter and one number');
      return;
    }
    if (newPassword !== confirmPassword) { showToast('Passwords do not match'); return; }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp, newPassword }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setStage('done');
        setSuccessMsg(data.message || 'Password has been reset successfully.');
        showToast('Password updated! Log in with your User ID & new password.');
      } else {
        showToast(data.error || 'Could not reset the password. Please try again.');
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
            {stage === 'email' && (
              <motion.div key="form" {...fadeInUp}>
                <div className="text-center mb-6">
                  <div className="inline-flex items-center justify-center size-16 bg-brand-teal/15 rounded-2xl mb-3">
                    <KeyRound className="size-7 text-brand-teal" />
                  </div>
                  <h2 className="text-lg font-bold text-foreground">Forgot Password?</h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    Enter your account email — we&apos;ll email you a REAL 6-digit reset code.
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
                      onKeyDown={(e) => e.key === 'Enter' && handleSendCode()}
                      className="pl-10 h-11 border-border focus:border-brand-teal focus:ring-brand-teal/20"
                    />
                  </div>
                </div>

                <Button
                  onClick={handleSendCode}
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
                      Email Me a Reset Code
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
            )}

            {stage === 'code-and-password' && (
              <motion.div key="reset" {...fadeInUp}>
                <div className="text-center mb-5">
                  <div className="inline-flex items-center justify-center size-14 bg-brand-teal/15 rounded-2xl mb-3">
                    <Mail className="size-6 text-brand-teal" />
                  </div>
                  <h2 className="text-lg font-bold text-foreground">Enter Reset Code</h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    Sent to <span className="font-semibold text-foreground">{email}</span>
                  </p>
                </div>

                {/* OTP input */}
                <div className="flex justify-center mb-4">
                  <InputOTP maxLength={6} value={otp} onChange={setOtp}>
                    <InputOTPGroup>
                      <InputOTPSlot index={0} className="rounded-lg" />
                      <InputOTPSlot index={1} className="rounded-lg" />
                      <InputOTPSlot index={2} className="rounded-lg" />
                      <InputOTPSlot index={3} className="rounded-lg" />
                      <InputOTPSlot index={4} className="rounded-lg" />
                      <InputOTPSlot index={5} className="rounded-lg" />
                    </InputOTPGroup>
                  </InputOTP>
                </div>

                {/* Fallback gate code — shown only when email delivery is unavailable */}
                {fallbackCode && (
                  <div className="mb-4 rounded-xl border border-amber-300/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-center">
                    <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wide mb-1">
                      Verification code (email temporarily unavailable)
                    </p>
                    <p className="text-2xl font-bold tracking-[0.35em] text-amber-800 dark:text-amber-300">
                      {fallbackCode}
                    </p>
                    <p className="text-[10px] text-amber-700/80 dark:text-amber-400/80 mt-1">
                      Enter this 6-digit code above to reset your password.
                    </p>
                  </div>
                )}

                <div className="text-center mb-4">
                  {resendCountdown > 0 ? (
                    <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                      <Timer className="size-3" /> Resend in {resendCountdown}s
                    </span>
                  ) : (
                    <button
                      onClick={handleSendCode}
                      className="text-xs font-semibold text-brand-teal hover:text-brand-deep inline-flex items-center gap-1"
                    >
                      <RefreshCw className="size-3" /> Resend code
                    </button>
                  )}
                </div>

                {/* New password */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="new-password" className="text-sm font-medium text-foreground">
                      New Password
                    </Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input
                        id="new-password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Min 8 characters, 1 letter & 1 number"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="pl-10 pr-10 h-11 border-border focus:border-brand-teal focus:ring-brand-teal/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="confirm-password" className="text-sm font-medium text-foreground">
                      Confirm New Password
                    </Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input
                        id="confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Re-enter new password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleReset()}
                        className={`pl-10 h-11 border-border focus:border-brand-teal focus:ring-brand-teal/20 ${
                          confirmPassword && confirmPassword !== newPassword ? 'border-red-400' : ''
                        }`}
                      />
                    </div>
                    {confirmPassword && confirmPassword !== newPassword && (
                      <p className="text-[11px] text-red-500">Passwords do not match</p>
                    )}
                  </div>

                  <Button
                    onClick={handleReset}
                    disabled={isSubmitting || otp.length !== 6 || !newPassword || !confirmPassword}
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
                        Set New Password
                        <ArrowRight className="size-4 ml-2" />
                      </>
                    )}
                  </Button>
                </div>

                <button
                  onClick={() => { setStage('email'); setOtp(''); setNewPassword(''); setConfirmPassword(''); }}
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mt-4 font-medium w-full justify-center"
                >
                  <ArrowLeft className="size-4" />
                  Back
                </button>
              </motion.div>
            )}

            {stage === 'done' && (
              <motion.div key="success" {...fadeInUp}>
                <div className="text-center">
                  <div className="inline-flex items-center justify-center size-16 bg-green-100 dark:bg-green-900/30 rounded-2xl mb-4">
                    <CheckCircle2 className="size-7 text-green-600" />
                  </div>
                  <h2 className="text-lg font-bold text-foreground mb-2">Password Updated!</h2>
                  <p className="text-sm text-muted-foreground mb-6">{successMsg}</p>

                  <Button
                    onClick={() => setCurrentView('LOGIN')}
                    className="w-full h-11 bg-gradient-to-r from-brand-deep to-brand-teal text-white font-semibold rounded-xl"
                  >
                    Go to Login
                  </Button>
                </div>
              </motion.div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
