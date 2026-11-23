'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, Phone, User as UserIcon, ArrowRight,
  Shield, ArrowLeft, Mail, AlertCircle,
  Wrench, ChevronRight, Timer, RefreshCw, Sparkles,
  KeyRound, Lock, Eye, EyeOff, IdCard,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator,
} from '@/components/ui/input-otp';
import { useAppStore } from '@/store/use-app-store';
import type { UserRole, User } from '@/lib/types';

/* ───────── gradient button (outside render) ───────── */
function GradientButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
      disabled={disabled}
      className="w-full h-12 bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold rounded-2xl shadow-lg shadow-brand-teal/25 transition-all flex items-center justify-center gap-2 text-base"
    >
      {children}
    </motion.button>
  );
}

/* ───────── animation presets ───────── */
const fadeInUp = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -12 },
  transition: { duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] as const },
};

const stagger = {
  animate: { transition: { staggerChildren: 0.06 } },
};

const staggerChild = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
};

/* ───────── role definitions ───────── */
const ROLES = [
  {
    role: 'TENANT' as UserRole,
    label: 'Tenant',
    desc: 'Find & book PGs',
    icon: UserIcon,
    gradient: 'from-emerald-500 to-teal-600',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500',
  },
  {
    role: 'OWNER' as UserRole,
    label: 'PG Owner',
    desc: 'Manage your PGs',
    icon: Building2,
    gradient: 'from-orange-500 to-amber-600',
    bg: 'bg-orange-500/10',
    border: 'border-orange-500',
  },
  {
    role: 'VENDOR' as UserRole,
    label: 'Vendor',
    desc: 'Offer services',
    icon: Wrench,
    gradient: 'from-violet-500 to-purple-600',
    bg: 'bg-violet-500/10',
    border: 'border-violet-500',
  },
];

/* ───────── spinner component ───────── */
function Spinner() {
  return (
    <motion.div
      animate={{ rotate: 360 }}
      transition={{ repeat: Infinity, duration: 0.8, ease: 'linear' }}
      className="size-5 border-2 border-white/30 border-t-white rounded-full"
    />
  );
}

/* ═══════════════════════════════════════
   LOGIN PAGE
   ═══════════════════════════════════════ */
export default function LoginPage() {
  const { login, setCurrentView, goBack, showToast } = useAppStore();

  /* ── state ── */
  const [selectedRole, setSelectedRole] = useState<UserRole>('TENANT');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [showOTP, setShowOTP] = useState(false);
  const [otp, setOtp] = useState('');
  const [demoOTPCode, setDemoOTPCode] = useState('');
  const [loginMethod, setLoginMethod] = useState<'password' | 'phone' | 'email'>('password');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  /* ── password login state ── */
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  /* ── resend countdown timer ── */
  useEffect(() => {
    if (resendCountdown > 0) {
      countdownRef.current = setInterval(() => {
        setResendCountdown((c) => {
          if (c <= 1) {
            if (countdownRef.current) clearInterval(countdownRef.current);
            return 0;
          }
          return c - 1;
        });
      }, 1000);
    }
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [resendCountdown]);

  /* ────────────────────────────────────────
     PASSWORD LOGIN (primary)
     POST /api/auth/login { identifier, password }
     ──────────────────────────────────────── */
  const handlePasswordLogin = async () => {
    const id = identifier.trim();
    if (!id) {
      showToast('Enter your User ID or email');
      return;
    }
    if (!password) {
      showToast('Enter your password');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: id, password }),
      });
      const data = await res.json();
      if (res.ok && data.user && data.token) {
        if (data.user.role === 'OWNER' && !data.user.is_approved) {
          showToast('Your PG Owner account is pending approval.');
          setIsSubmitting(false);
          return;
        }
        login(data.user, data.token);
        showToast('Welcome back, ' + (data.user.name || data.username || 'friend') + '!');
        setIsSubmitting(false);
        return;
      }
      if (data.error) showToast(data.error);
    } catch {
      showToast('Login failed. Please try again.');
    }
    setIsSubmitting(false);
  };

  /* ────────────────────────────────────────
     Email OTP — Step 1: Send OTP
     POST /api/auth/email-otp (REAL email via Supabase Auth)
     ──────────────────────────────────────── */
  const handleSendEmailOTP = async () => {
    if (!email || !email.includes('@')) {
      showToast('Please enter a valid email address');
      return;
    }
    setIsSubmitting(true);
    setDemoOTPCode('');
    try {
      const res = await fetch('/api/auth/email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', email }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setShowOTP(true);
        setResendCountdown(30);
        if (data.data?.demoOtp) {
          setDemoOTPCode(data.data.demoOtp);
          showToast('Verification code: ' + data.data.demoOtp);
        } else {
          showToast('Verification code sent to ' + email + '. Check your inbox.');
        }
      } else {
        showToast(data.error || 'Failed to send OTP');
      }
    } catch {
      showToast('Failed to send OTP. Please try again.');
    }
    setIsSubmitting(false);
  };

  /* ────────────────────────────────────────
     Phone OTP — Step 1: Send OTP
     POST /api/auth/phone-otp (pool of 10 StayEg OTPs)
     ──────────────────────────────────────── */
  const handleSendOTP = async () => {
    if (phone.length < 10) {
      showToast('Please enter a valid phone number');
      return;
    }
    setIsSubmitting(true);
    setDemoOTPCode('');
    try {
      const res = await fetch('/api/auth/phone-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', phone }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setShowOTP(true);
        setResendCountdown(30);
        if (data.data?.demoOtp) {
          setDemoOTPCode(data.data.demoOtp);
          showToast('OTP assigned from StayEg pool: ' + data.data.demoOtp);
        } else {
          showToast('OTP sent to ' + phone);
        }
      } else {
        showToast(data.error || 'Failed to send OTP');
      }
    } catch {
      showToast('Failed to send OTP. Please try again.');
    }
    setIsSubmitting(false);
  };

  /* ────────────────────────────────────────
     OTP — Step 2: Verify (per-method endpoint)
     ──────────────────────────────────────── */
  const handleVerifyOTP = async () => {
    if (otp.length !== 6) {
      showToast('Please enter the 6-digit OTP');
      return;
    }
    setIsSubmitting(true);
    try {
      const endpoint = loginMethod === 'phone' ? '/api/auth/phone-otp' : '/api/auth/email-otp';
      const payload: Record<string, string> = { action: 'verify', otp };
      if (loginMethod === 'phone') payload.phone = phone;
      else payload.email = email;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (res.ok && data.success && data.data?.user) {
        // API may return camelCase (isApproved) or snake_case (is_approved) — accept both.
        const ownerApproved = data.data.user.isApproved ?? data.data.user.is_approved;
        if (data.data.user.role === 'OWNER' && ownerApproved === false) {
          showToast('Your PG Owner account is pending approval.');
          setShowOTP(false);
          setOtp('');
          setDemoOTPCode('');
          setIsSubmitting(false);
          return;
        }
        login(data.data.user, data.data.token);
        showToast('Welcome back, ' + data.data.user.name + '!');
        setIsSubmitting(false);
        return;
      }

      // Verified but new — guide to signup with the verified identity pre-filled
      if (res.ok && data.success && data.data?.isNewUser) {
        if (loginMethod === 'email' && data.data?.signupToken) {
          try {
            sessionStorage.setItem('stayeg-signup-token', data.data.signupToken);
            sessionStorage.setItem('stayeg-signup-verified-email', data.data.email || email);
          } catch { /* storage unavailable */ }
          showToast('Email verified! Create your User ID & password to finish signing up.');
          setCurrentView('SIGNUP');
        } else if (loginMethod === 'phone') {
          try {
            sessionStorage.setItem('stayeg-signup-verified-phone', phone);
          } catch { /* storage unavailable */ }
          showToast('Phone verified! Sign up with your email to finish creating your account.');
          setCurrentView('SIGNUP');
        }
        setShowOTP(false);
        setOtp('');
        setDemoOTPCode('');
        setIsSubmitting(false);
        return;
      }

      if (data.error) {
        showToast(data.error);
      }
    } catch {
      showToast('Verification failed. Please try again.');
    }
    setIsSubmitting(false);
  };

  /* ────────────────────────────────────────
     Resend OTP
     ──────────────────────────────────────── */
  const handleResendOTP = () => {
    if (resendCountdown > 0) return;
    if (loginMethod === 'phone') handleSendOTP();
    else handleSendEmailOTP();
  };

  /* keep selectedRole referenced (role picker drives demo + signup default) */
  void selectedRole;

  /* ────────────────────────────────────────
     Quick Demo Login — creates demo user directly
     ──────────────────────────────────────── */
  const handleDemoLogin = (role: UserRole) => {
    const demoUsers: Record<string, User> = {
      TENANT: {
        id: 'tenant-demo',
        name: 'Vikram Singh',
        email: 'vikram@email.com',
        phone: '+919123456789',
        role: 'TENANT',
        isVerified: true,
        avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Vikram',
        createdAt: new Date().toISOString(),
      },
      OWNER: {
        id: 'owner-demo',
        name: 'Rajesh Kumar',
        email: 'rajesh@stayeg.in',
        phone: '+919876543210',
        role: 'OWNER',
        isVerified: true,
        avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Rajesh',
        createdAt: new Date().toISOString(),
      },
      VENDOR: {
        id: 'vendor-demo',
        name: 'Amit Patel',
        email: 'amit@services.in',
        phone: '+919876543212',
        role: 'VENDOR',
        isVerified: true,
        avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Amit',
        createdAt: new Date().toISOString(),
      },
    };

    const demoUser = demoUsers[role];
    if (demoUser) {
      localStorage.setItem('stayeg-demo-mode', 'true');
      login(demoUser);
      showToast('Welcome, ' + demoUser.name + '! (Demo Mode)');
    }
  };

  /* ═══════════════════════════════════════
     RENDER
     ═══════════════════════════════════════ */
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-brand-deep/[0.03] via-brand-teal/[0.06] to-background">
      {/* ── Top Bar ── */}
      <div className="flex items-center px-4 pt-4 pb-2">
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={() => goBack()}
          className="flex items-center justify-center size-11 rounded-xl hover:bg-muted active:bg-muted/80 transition-colors"
          aria-label="Go back"
        >
          <ArrowLeft className="size-5 text-foreground" />
        </motion.button>
      </div>

      {/* ── Scrollable Content ── */}
      <div className="flex-1 overflow-y-auto px-5 pb-8">
        <div className="max-w-md mx-auto w-full">
          {/* ── Branding ── */}
          <motion.div
            className="mb-6"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          >
            <div className="flex items-center gap-2.5 mb-1">
              <div className="flex items-center justify-center size-9 bg-gradient-to-br from-brand-deep to-brand-teal rounded-xl shadow-md shadow-brand-teal/20">
                <Building2 className="size-4.5 text-white" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight">
                <span className="text-brand-teal">Stay</span>
                <span className="text-foreground">Eg</span>
              </h1>
            </div>
            <p className="text-muted-foreground text-sm ml-[46px]">
              Find your perfect PG stay
            </p>
          </motion.div>

          {/* ── Role Selection ── */}
          <motion.div
            className="mb-6"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.1 }}
          >
            <p className="text-xs font-medium text-muted-foreground mb-2.5 uppercase tracking-wider">
              I am a
            </p>
            <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1 snap-x snap-mandatory scrollbar-none">
              {ROLES.map((r) => {
                const isActive = selectedRole === r.role;
                return (
                  <motion.button
                    key={r.role}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setSelectedRole(r.role)}
                    className={`snap-start flex-shrink-0 flex items-center gap-3 px-4 py-3 rounded-2xl border-2 transition-all duration-200 min-w-[140px] ${
                      isActive
                        ? 'border-brand-teal bg-brand-teal/8 shadow-sm shadow-brand-teal/10'
                        : 'border-transparent bg-muted/50 hover:bg-muted'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-center size-10 rounded-xl bg-gradient-to-br ${r.gradient} shadow-sm`}
                    >
                      <r.icon className="size-5 text-white" />
                    </div>
                    <div className="text-left">
                      <p
                        className={`text-sm font-semibold leading-tight ${
                          isActive ? 'text-brand-teal' : 'text-foreground'
                        }`}
                      >
                        {r.label}
                      </p>
                      <p className="text-[11px] text-muted-foreground leading-tight mt-0.5">
                        {r.desc}
                      </p>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>

          {/* ── Main Card ── */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.15 }}
          >
            <Card className="shadow-xl shadow-brand-teal/[0.08] border border-border/60 bg-card rounded-2xl overflow-hidden">
              <CardContent className="p-5">
                <AnimatePresence mode="wait">
                  {!showOTP ? (
                    /* ═══════════ LOGIN FORM ═══════════ */
                    <motion.div key="login-form" {...fadeInUp}>
                      {/* ── Method Toggle (pill-shaped, 3 ways) ── */}
                      <div className="flex bg-muted/70 rounded-xl p-1 mb-5">
                        {([
                          { key: 'password' as const, label: 'Password', icon: KeyRound },
                          { key: 'phone' as const, label: 'Phone', icon: Phone },
                          { key: 'email' as const, label: 'Email', icon: Mail },
                        ]).map((m) => (
                          <motion.button
                            key={m.key}
                            whileTap={{ scale: 0.97 }}
                            onClick={() => setLoginMethod(m.key)}
                            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-[10px] text-sm font-medium transition-all duration-200 ${
                              loginMethod === m.key
                                ? 'bg-card text-brand-teal shadow-sm'
                                : 'text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            <m.icon className="size-4" />
                            {m.label}
                          </motion.button>
                        ))}
                      </div>

                      <AnimatePresence mode="wait">
                        {loginMethod === 'password' ? (
                          /* ── PASSWORD LOGIN (primary) ── */
                          <motion.div
                            key="password-input"
                            initial={{ opacity: 0, x: 16 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -16 }}
                            transition={{ duration: 0.25 }}
                          >
                            <div className="space-y-4 mb-5">
                              <div className="space-y-2">
                                <Label htmlFor="identifier" className="text-sm font-medium text-foreground">
                                  User ID or Email
                                </Label>
                                <div className="flex items-center gap-0 rounded-xl border border-border focus-within:border-brand-teal focus-within:ring-2 focus-within:ring-brand-teal/20 transition-all overflow-hidden h-12">
                                  <div className="flex items-center justify-center px-3 h-full bg-muted/60 border-r border-border">
                                    <IdCard className="size-4 text-muted-foreground" />
                                  </div>
                                  <Input
                                    id="identifier"
                                    type="text"
                                    inputMode="email"
                                    autoCapitalize="none"
                                    autoComplete="username"
                                    placeholder="your_userid or you@example.com"
                                    value={identifier}
                                    onChange={(e) => setIdentifier(e.target.value)}
                                    onKeyDown={(e) =>
                                      e.key === 'Enter' && handlePasswordLogin()
                                    }
                                    className="border-0 focus:ring-0 h-full rounded-none px-4 text-base placeholder:text-muted-foreground/50"
                                  />
                                </div>
                              </div>

                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <Label htmlFor="login-password" className="text-sm font-medium text-foreground">
                                    Password
                                  </Label>
                                  <button
                                    onClick={() => setCurrentView('FORGOT_PASSWORD')}
                                    className="text-xs text-brand-teal hover:text-brand-deep font-medium transition-colors"
                                  >
                                    Forgot password?
                                  </button>
                                </div>
                                <div className="flex items-center gap-0 rounded-xl border border-border focus-within:border-brand-teal focus-within:ring-2 focus-within:ring-brand-teal/20 transition-all overflow-hidden h-12">
                                  <div className="flex items-center justify-center px-3 h-full bg-muted/60 border-r border-border">
                                    <Lock className="size-4 text-muted-foreground" />
                                  </div>
                                  <Input
                                    id="login-password"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    placeholder="Your password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    onKeyDown={(e) =>
                                      e.key === 'Enter' && handlePasswordLogin()
                                    }
                                    className="border-0 focus:ring-0 h-full rounded-none px-4 text-base placeholder:text-muted-foreground/50"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowPassword((v) => !v)}
                                    className="flex items-center justify-center px-3 h-full text-muted-foreground hover:text-foreground transition-colors"
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                  >
                                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                                  </button>
                                </div>
                              </div>
                            </div>

                            <GradientButton
                              onClick={handlePasswordLogin}
                              disabled={isSubmitting || !identifier.trim() || !password}
                            >
                              {isSubmitting ? (
                                <Spinner />
                              ) : (
                                <>
                                  <KeyRound className="size-4" />
                                  Log In
                                </>
                              )}
                            </GradientButton>

                            <p className="text-[11px] text-muted-foreground mt-3 flex items-start gap-1.5">
                              <AlertCircle className="size-3 mt-0.5 shrink-0" />
                              New here? Sign up with email verification — then choose your own User ID &amp; password.
                            </p>
                          </motion.div>
                        ) : loginMethod === 'phone' ? (
                          /* ── Phone Input ── */
                          <motion.div
                            key="phone-input"
                            initial={{ opacity: 0, x: -16 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 16 }}
                            transition={{ duration: 0.25 }}
                          >
                            <div className="space-y-2 mb-5">
                              <Label
                                htmlFor="phone"
                                className="text-sm font-medium text-foreground"
                              >
                                Phone Number
                              </Label>
                              <div className="flex items-center gap-0 rounded-xl border border-border focus-within:border-brand-teal focus-within:ring-2 focus-within:ring-brand-teal/20 transition-all overflow-hidden h-12">
                                <div className="flex items-center justify-center px-3 h-full bg-muted/60 border-r border-border">
                                  <span className="text-sm font-semibold text-muted-foreground whitespace-nowrap">
                                    +91
                                  </span>
                                </div>
                                <Input
                                  id="phone"
                                  type="tel"
                                  placeholder="98765 43210"
                                  value={phone}
                                  onChange={(e) =>
                                    setPhone(
                                      e.target.value.replace(/\D/g, '').slice(0, 10)
                                    )
                                  }
                                  onKeyDown={(e) =>
                                    e.key === 'Enter' && handleSendOTP()
                                  }
                                  className="border-0 focus:ring-0 h-full rounded-none px-4 text-base placeholder:text-muted-foreground/50"
                                />
                              </div>
                            </div>

                            <GradientButton
                              onClick={handleSendOTP}
                              disabled={isSubmitting || phone.length < 10}
                            >
                              {isSubmitting ? (
                                <Spinner />
                              ) : (
                                <>
                                  Get OTP
                                  <ArrowRight className="size-4" />
                                </>
                              )}
                            </GradientButton>
                          </motion.div>
                        ) : (
                          /* ── Email Input ── */
                          <motion.div
                            key="email-input"
                            initial={{ opacity: 0, x: 16 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -16 }}
                            transition={{ duration: 0.25 }}
                          >
                            <div className="space-y-2 mb-5">
                              <Label
                                htmlFor="email"
                                className="text-sm font-medium text-foreground"
                              >
                                Email Address
                              </Label>
                              <div className="flex items-center gap-0 rounded-xl border border-border focus-within:border-brand-teal focus-within:ring-2 focus-within:ring-brand-teal/20 transition-all overflow-hidden h-12">
                                <div className="flex items-center justify-center px-3 h-full bg-muted/60 border-r border-border">
                                  <Mail className="size-4 text-muted-foreground" />
                                </div>
                                <Input
                                  id="email"
                                  type="email"
                                  placeholder="you@example.com"
                                  value={email}
                                  onChange={(e) => setEmail(e.target.value)}
                                  onKeyDown={(e) =>
                                    e.key === 'Enter' && handleSendEmailOTP()
                                  }
                                  className="border-0 focus:ring-0 h-full rounded-none px-4 text-base placeholder:text-muted-foreground/50"
                                />
                              </div>
                              <p className="text-[11px] text-muted-foreground">
                                We&apos;ll email a REAL verification code to your inbox — no password needed
                              </p>
                            </div>

                            <GradientButton
                              onClick={handleSendEmailOTP}
                              disabled={isSubmitting || !email.includes('@')}
                            >
                              {isSubmitting ? (
                                <Spinner />
                              ) : (
                                <>
                                  <Mail className="size-4" />
                                  Send Code
                                </>
                              )}
                            </GradientButton>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* ── Sign Up Link ── */}
                      <p className="text-center text-sm text-muted-foreground mt-4">
                        Don&apos;t have an account?{' '}
                        <button
                          onClick={() => setCurrentView('SIGNUP')}
                          className="text-brand-teal hover:text-brand-deep font-semibold transition-colors"
                        >
                          Sign Up
                        </button>
                      </p>
                    </motion.div>
                  ) : (
                    /* ═══════════ OTP FORM ═══════════ */
                    <motion.div key="otp-form" {...fadeInUp}>
                      {/* ── Back / Change ── */}
                      <div className="flex items-center justify-between mb-5">
                        <motion.button
                          whileTap={{ scale: 0.9 }}
                          onClick={() => {
                            setShowOTP(false);
                            setOtp('');
                            setDemoOTPCode('');
                          }}
                          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground font-medium transition-colors"
                        >
                          <ArrowLeft className="size-4" />
                          Back
                        </motion.button>
                        <button
                          onClick={() => {
                            setShowOTP(false);
                            setOtp('');
                            setDemoOTPCode('');
                          }}
                          className="text-sm text-brand-teal hover:text-brand-deep font-medium transition-colors"
                        >
                          Change
                        </button>
                      </div>

                      {/* ── OTP Header ── */}
                      <div className="text-center mb-5">
                        <motion.div
                          initial={{ scale: 0.8, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ duration: 0.3 }}
                          className="inline-flex items-center justify-center size-14 bg-brand-teal/10 rounded-2xl mb-3"
                        >
                          <Shield className="size-6 text-brand-teal" />
                        </motion.div>
                        <h2 className="text-lg font-bold text-foreground">
                          Verify OTP
                        </h2>
                        <p className="text-sm text-muted-foreground mt-1">
                          We sent a code to{' '}
                          <span className="font-semibold text-foreground">
                            {loginMethod === 'phone'
                              ? `+91 ${phone}`
                              : email}
                          </span>
                        </p>
                      </div>

                      {/* ── OTP Input (6-digit) ── */}
                      <motion.div
                        className="flex justify-center mb-5"
                        variants={stagger}
                        initial="initial"
                        animate="animate"
                      >
                        <InputOTP
                          maxLength={6}
                          value={otp}
                          onChange={setOtp}
                          className="gap-1.5"
                        >
                          <InputOTPGroup>
                            <InputOTPSlot
                              index={0}
                              className="h-14 w-12 text-xl font-semibold rounded-xl border-border focus:border-brand-teal focus:ring-2 focus:ring-brand-teal/20 transition-all"
                            />
                            <InputOTPSlot
                              index={1}
                              className="h-14 w-12 text-xl font-semibold rounded-xl border-border focus:border-brand-teal focus:ring-2 focus:ring-brand-teal/20 transition-all"
                            />
                            <InputOTPSlot
                              index={2}
                              className="h-14 w-12 text-xl font-semibold rounded-xl border-border focus:border-brand-teal focus:ring-2 focus:ring-brand-teal/20 transition-all"
                            />
                          </InputOTPGroup>
                          <InputOTPSeparator className="text-muted-foreground/50 text-lg font-bold">
                            –
                          </InputOTPSeparator>
                          <InputOTPGroup>
                            <InputOTPSlot
                              index={3}
                              className="h-14 w-12 text-xl font-semibold rounded-xl border-border focus:border-brand-teal focus:ring-2 focus:ring-brand-teal/20 transition-all"
                            />
                            <InputOTPSlot
                              index={4}
                              className="h-14 w-12 text-xl font-semibold rounded-xl border-border focus:border-brand-teal focus:ring-2 focus:ring-brand-teal/20 transition-all"
                            />
                            <InputOTPSlot
                              index={5}
                              className="h-14 w-12 text-xl font-semibold rounded-xl border-border focus:border-brand-teal focus:ring-2 focus:ring-brand-teal/20 transition-all"
                            />
                          </InputOTPGroup>
                        </InputOTP>
                      </motion.div>

                      {/* ── Instant verification code (email delivery fallback) ── */}
                      {demoOTPCode && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ duration: 0.25 }}
                          className="mb-5 p-4 bg-gradient-to-br from-brand-teal/15 to-brand-deep/10 border-2 border-brand-teal/30 rounded-2xl text-center"
                        >
                          <div className="flex items-center justify-center gap-1.5 mb-1.5">
                            <Sparkles className="size-3.5 text-brand-teal" />
                            <p className="text-xs font-semibold text-brand-teal uppercase tracking-wider">
                              Your verification code
                            </p>
                          </div>
                          <p className="text-[11px] text-muted-foreground mb-1.5">
                            Email delivery is temporarily busy — use this code now. A copy was also sent to your inbox.
                          </p>
                          <p className="text-3xl font-bold text-brand-teal tracking-[0.35em] font-mono">
                            {demoOTPCode}
                          </p>
                        </motion.div>
                      )}

                      {/* ── Verify Button ── */}
                      <GradientButton
                        onClick={handleVerifyOTP}
                        disabled={isSubmitting || otp.length !== 6}
                      >
                        {isSubmitting ? (
                          <Spinner />
                        ) : (
                          <>
                            Verify
                            <ArrowRight className="size-4" />
                          </>
                        )}
                      </GradientButton>

                      {/* ── Resend OTP ── */}
                      <div className="text-center mt-4">
                        {resendCountdown > 0 ? (
                          <span className="text-sm text-muted-foreground inline-flex items-center gap-1.5">
                            <Timer className="size-3.5" />
                            Resend in {resendCountdown}s
                          </span>
                        ) : (
                          <button
                            onClick={handleResendOTP}
                            className="text-sm text-brand-teal hover:text-brand-deep font-semibold inline-flex items-center gap-1.5 transition-colors"
                          >
                            <RefreshCw className="size-3.5" />
                            Resend OTP
                          </button>
                        )}
                      </div>

                      {/* ── OTP Hint ── */}
                      <div className="flex items-center gap-2 mt-4 px-1">
                        <AlertCircle className="size-3.5 text-muted-foreground shrink-0" />
                        <p className="text-[11px] text-muted-foreground">
                          {loginMethod === 'phone'
                            ? 'One of the 10 StayEg OTPs has been assigned to your number. Enter it to verify.'
                            : 'Enter the 6-digit code from your email inbox (check spam too).'}
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </CardContent>
            </Card>
          </motion.div>

          {/* ── Quick Demo Access ── */}
          <motion.div
            className="mt-6"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.25 }}
          >
            {/* Divider */}
            <div className="flex items-center gap-3 mb-4">
              <Separator className="flex-1 bg-border/50" />
              <span className="text-xs text-muted-foreground font-medium whitespace-nowrap">
                — Quick Demo Access —
              </span>
              <Separator className="flex-1 bg-border/50" />
            </div>

            {/* Demo Buttons */}
            <div className="grid grid-cols-3 gap-2.5">
              {ROLES.map((r, i) => (
                <motion.button
                  key={r.role}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => handleDemoLogin(r.role)}
                  disabled={isSubmitting}
                  className="flex flex-col items-center gap-2 p-3.5 rounded-2xl border border-border/60 bg-card hover:bg-muted/50 active:bg-muted/80 transition-all group"
                >
                  <div
                    className={`flex items-center justify-center size-10 rounded-xl bg-gradient-to-br ${r.gradient} shadow-sm group-hover:shadow-md transition-shadow`}
                  >
                    <r.icon className="size-4.5 text-white" />
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-semibold text-foreground leading-tight">
                      {r.label === 'PG Owner' ? 'Owner' : r.label}
                    </p>
                    <p className="text-[10px] text-muted-foreground leading-tight mt-0.5">
                      Demo
                    </p>
                  </div>
                  <ChevronRight className="size-3.5 text-muted-foreground/60 group-hover:text-brand-teal transition-colors" />
                </motion.button>
              ))}
            </div>
          </motion.div>

          {/* ── Footer ── */}
          <motion.p
            className="text-center text-xs text-muted-foreground mt-6 pb-2"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
          >
            By continuing, you agree to our{' '}
            <button
              onClick={() => setCurrentView('TERMS')}
              className="text-brand-teal hover:underline"
            >
              Terms
            </button>{' '}
            &{' '}
            <button
              onClick={() => setCurrentView('PRIVACY')}
              className="text-brand-teal hover:underline"
            >
              Privacy Policy
            </button>
          </motion.p>
        </div>
      </div>
    </div>
  );
}
