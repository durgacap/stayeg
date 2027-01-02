'use client';

/**
 * FirebaseEmailAuthCard — Real Email/Password sign-in, signup, FREE email
 * verification, and password reset powered by Firebase Authentication.
 */
import { useState } from 'react';
import { Mail, Lock, CheckCircle2, RefreshCw, User as UserIcon, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAppStore } from '@/store/use-app-store';
import { useFirebaseAuth } from '@/components/layout/firebase-provider';

type Mode = 'signin' | 'signup' | 'verify' | 'reset';

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Try again or reset your password.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email. Sign in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'auth/operation-not-allowed':
      return 'Enable Email/Password sign-in inside the Firebase Console (Authentication → Sign-in method) to use email login.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export function FirebaseEmailAuthCard({ onSuccess }: { onSuccess?: () => void }) {
  const login = useAppStore((s) => s.login);
  const showToast = useAppStore((s) => s.showToast);
  const {
    configured,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    refreshVerification,
    sendResetEmail,
  } = useFirebaseAuth();

  const [mode, setMode] = useState<Mode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  if (!configured) return null;

  const completeSession = async (idToken: string) => {
    const res = await fetch('/api/auth/firebase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.user && data.token) {
      login(data.user, data.token);
      showToast('Welcome, ' + (data.user.name || data.user.email || 'friend') + '!');
      onSuccess?.();
      return true;
    }
    if (data.code === 'EMAIL_NOT_VERIFIED') {
      setMode('verify');
      setStatusMsg('Click the verification link we sent to your email, then press "I verified my email".');
      return false;
    }
    showToast(data.error || 'Could not finish signing in.');
    return false;
  };

  const handleSignIn = async () => {
    if (!email.includes('@') || !password) {
      showToast('Enter your email and password.');
      return;
    }
    setBusy(true);
    setStatusMsg('');
    try {
      const { idToken, emailVerified } = await signInWithEmail(email, password);
      if (!emailVerified) {
        setMode('verify');
        setStatusMsg('Your email is not verified yet. Open the link in your inbox or resend it below.');
        showToast('Please verify your email to continue.');
      } else {
        await completeSession(idToken);
      }
    } catch (err) {
      showToast(friendlyAuthError(err));
    }
    setBusy(false);
  };

  const handleSignUp = async () => {
    if (!email.includes('@') || password.length < 6) {
      showToast('Enter a valid email and a password of at least 6 characters.');
      return;
    }
    setBusy(true);
    setStatusMsg('');
    try {
      const { verificationSent } = await signUpWithEmail(email, password, name);
      setMode('verify');
      setStatusMsg(
        verificationSent
          ? `Verification link sent to ${email}. Open it in your inbox (check spam too), then click below.`
          : 'Account created. Click Resend below to send the verification email.'
      );
      showToast(verificationSent ? 'Verification email sent!' : 'Account created — resend verification email.');
    } catch (err) {
      showToast(friendlyAuthError(err));
    }
    setBusy(false);
  };

  const handleCheckVerified = async () => {
    setBusy(true);
    try {
      const { emailVerified, idToken } = await refreshVerification();
      if (emailVerified && idToken) {
        await completeSession(idToken);
      } else {
        showToast('Still waiting for email verification. Click the link in your inbox first.');
      }
    } catch (err) {
      showToast(friendlyAuthError(err));
    }
    setBusy(false);
  };

  const handleResend = async () => {
    setBusy(true);
    try {
      await resendVerificationEmail();
      showToast('Verification email re-sent! Check your inbox and spam folder.');
    } catch (err) {
      showToast(friendlyAuthError(err));
    }
    setBusy(false);
  };

  const handleReset = async () => {
    if (!email.includes('@')) {
      showToast('Enter your email address first.');
      return;
    }
    setBusy(true);
    try {
      await sendResetEmail(email);
      setStatusMsg(`Password reset email sent to ${email}. Check your inbox.`);
      showToast('Password reset email sent!');
    } catch (err) {
      showToast(friendlyAuthError(err));
    }
    setBusy(false);
  };

  if (mode === 'verify') {
    return (
      <div className="space-y-3 rounded-xl border border-brand-teal/25 bg-brand-teal/5 p-4 text-sm">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="size-5 text-brand-teal shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-foreground">Verify your email address</p>
            <p className="text-xs text-muted-foreground mt-1">
              {statusMsg || `We sent a free verification link to ${email}.`}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            disabled={busy}
            onClick={() => void handleCheckVerified()}
            className="w-full h-10 bg-gradient-to-r from-brand-deep to-brand-teal text-white rounded-xl"
          >
            {busy ? <RefreshCw className="size-4 animate-spin mr-2" /> : null}
            I verified my email
          </Button>
          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void handleResend()}
              className="flex-1 rounded-xl"
            >
              Resend link
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setMode('signin')}
              className="rounded-xl"
            >
              Back
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-1 bg-muted/60 p-1 rounded-xl text-xs font-medium">
        <button
          type="button"
          onClick={() => { setMode('signin'); setStatusMsg(''); }}
          className={`flex-1 py-1.5 rounded-lg transition-colors ${
            mode === 'signin' ? 'bg-card text-brand-teal shadow-sm' : 'text-muted-foreground'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => { setMode('signup'); setStatusMsg(''); }}
          className={`flex-1 py-1.5 rounded-lg transition-colors ${
            mode === 'signup' ? 'bg-card text-brand-teal shadow-sm' : 'text-muted-foreground'
          }`}
        >
          Verify &amp; Sign Up
        </button>
      </div>

      {mode === 'signup' && (
        <div className="space-y-1">
          <Label htmlFor="fb-name" className="text-xs font-medium">Full Name</Label>
          <div className="flex items-center rounded-xl border border-border overflow-hidden h-10">
            <span className="px-2.5 bg-muted/60 h-full flex items-center border-r border-border">
              <UserIcon className="size-3.5 text-muted-foreground" />
            </span>
            <Input
              id="fb-name"
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="border-0 rounded-none h-full text-sm"
            />
          </div>
        </div>
      )}

      <div className="space-y-1">
        <Label htmlFor="fb-email" className="text-xs font-medium">Email</Label>
        <div className="flex items-center rounded-xl border border-border overflow-hidden h-10">
          <span className="px-2.5 bg-muted/60 h-full flex items-center border-r border-border">
            <Mail className="size-3.5 text-muted-foreground" />
          </span>
          <Input
            id="fb-email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="border-0 rounded-none h-full text-sm"
          />
        </div>
      </div>

      {mode !== 'reset' && (
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label htmlFor="fb-password" className="text-xs font-medium">Password</Label>
            {mode === 'signin' && (
              <button
                type="button"
                onClick={() => { setMode('reset'); setStatusMsg(''); }}
                className="text-[11px] text-brand-teal hover:underline"
              >
                Forgot?
              </button>
            )}
          </div>
          <div className="flex items-center rounded-xl border border-border overflow-hidden h-10">
            <span className="px-2.5 bg-muted/60 h-full flex items-center border-r border-border">
              <Lock className="size-3.5 text-muted-foreground" />
            </span>
            <Input
              id="fb-password"
              type={showPassword ? 'text' : 'password'}
              placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (mode === 'signin') void handleSignIn();
                  else void handleSignUp();
                }
              }}
              className="border-0 rounded-none h-full text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="px-2.5 h-full text-muted-foreground hover:text-foreground"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <p className="text-xs text-brand-teal bg-brand-teal/5 border border-brand-teal/20 rounded-lg px-3 py-2">
          {statusMsg}
        </p>
      )}

      <Button
        type="button"
        disabled={busy}
        onClick={() => {
          if (mode === 'signin') void handleSignIn();
          else if (mode === 'signup') void handleSignUp();
          else void handleReset();
        }}
        className="w-full h-11 bg-gradient-to-r from-brand-deep to-brand-teal text-white font-semibold rounded-2xl"
      >
        {busy
          ? 'Please wait…'
          : mode === 'signin'
            ? 'Sign In with Email'
            : mode === 'signup'
              ? 'Create Account & Verify Email'
              : 'Send Password Reset Email'}
      </Button>

      {mode === 'reset' && (
        <button
          type="button"
          onClick={() => { setMode('signin'); setStatusMsg(''); }}
          className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
        >
          Back to Sign In
        </button>
      )}
    </div>
  );
}
