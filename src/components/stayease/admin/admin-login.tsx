'use client';

/**
 * StayEg — Dedicated Admin Login (ADMIN_LOGIN view).
 *
 * EMAIL + PASSWORD ONLY. This screen deliberately has NO OTP option — the
 * founder asked for a password-only admin entrance. The ONLY account that
 * exists by default is the founder's (durgabizmeals@gmail.com); the password
 * lives ONLY in the server-side admin-access module — never in client code.
 *
 * The retired User ID (AdminStayEg) is rejected by the server. Any other
 * email works ONLY if the founder explicitly granted access from the
 * dashboard (Access Control panel).
 *
 * On success the StayEg JWT (role ADMIN) is saved through the app store's
 * login() so the app lands directly on the Admin Dashboard (Company OS).
 */

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Shield, ArrowLeft, Loader2, Eye, EyeOff, Mail, Lock, AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { useAppStore } from '@/store/use-app-store';
import type { User } from '@/lib/types';

export default function AdminLogin() {
  const { login, setCurrentView, goBack } = useAppStore();
  const [adminEmail, setAdminEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    if (submitting) return;
    setError('');
    if (!adminEmail.trim()) { setError('Enter the admin email'); return; }
    if (!password) { setError('Enter your password'); return; }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminId: adminEmail.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Admin login failed. Check your email and password.');
        return;
      }

      // Same contract as the regular login — the store routes ADMIN → dashboard
      const user: User = {
        id: String(data.user.id),
        name: String(data.user.name || 'Admin'),
        email: String(data.user.email || ''),
        phone: String(data.user.phone || ''),
        role: 'ADMIN',
        avatar: String(data.user.avatar || ''),
      };
      login(user, data.token);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Ambient background glow */}
      <div className="pointer-events-none absolute -top-40 -right-40 size-96 rounded-full bg-brand-teal/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -left-40 size-96 rounded-full bg-brand-deep/20 blur-3xl" />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="w-full max-w-md relative z-10"
      >
        <button
          onClick={() => (typeof window !== 'undefined' && window.history.length > 1 ? goBack() : setCurrentView('LANDING'))}
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="size-4" /> Back to StayEg
        </button>

        <Card className="border-slate-800 bg-slate-900/70 backdrop-blur-xl shadow-2xl shadow-black/40">
          <CardContent className="p-6 sm:p-8">
            <div className="flex flex-col items-center text-center mb-7">
              <div className="size-14 rounded-2xl bg-gradient-to-br from-brand-deep to-brand-teal flex items-center justify-center shadow-lg shadow-brand-teal/30 mb-4">
                <Shield className="size-7 text-white" />
              </div>
              <h1 className="text-xl font-bold text-white">StayEg Admin Login</h1>
              <p className="text-sm text-slate-400 mt-1">Company OS — restricted access</p>
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/60 px-3 py-1 text-[11px] font-medium text-slate-300">
                <Lock className="size-3" /> Password only — no OTP
              </span>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-id" className="text-slate-300 text-sm">Admin email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-500" />
                  <Input
                    id="admin-id"
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                    placeholder="you@example.com"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="pl-9 h-12 bg-slate-800/70 border-slate-700 text-white placeholder:text-slate-500 focus-visible:ring-brand-teal/50"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-password" className="text-slate-300 text-sm">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-500" />
                  <Input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                    placeholder="Your admin password"
                    autoComplete="current-password"
                    className="pl-9 pr-10 h-12 bg-slate-800/70 border-slate-700 text-white placeholder:text-slate-500 focus-visible:ring-brand-teal/50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2.5 text-sm text-red-300">
                  <AlertCircle className="size-4 mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <Button
                onClick={handleSubmit}
                disabled={submitting || !adminEmail.trim() || !password}
                className="w-full h-12 bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white font-semibold rounded-2xl shadow-lg shadow-brand-teal/25"
              >
                {submitting ? (
                  <><Loader2 className="size-4 animate-spin" /> Signing in…</>
                ) : (
                  'Sign in to Company OS'
                )}
              </Button>

              <p className="text-center text-[11px] text-slate-500 leading-relaxed pt-1">
                Only the founder (durgabizmeals@gmail.com) can grant access to
                others — inside the dashboard under{' '}
                <span className="text-slate-400 font-medium">Control → Access Control</span>.
              </p>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
