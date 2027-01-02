'use client';

/**
 * FirebaseSignInButton — Google sign-in via Firebase Authentication
 * (`signInWithPopup`). Powered by the provisioned `firebase-applet-config.json`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/use-app-store';
import { useFirebaseAuth } from '@/components/layout/firebase-provider';

interface FirebaseSignInButtonProps {
  onSuccess?: (user: { name?: string; email?: string }) => void;
  onError?: (message: string) => void;
}

export function FirebaseSignInButton({ onSuccess, onError }: FirebaseSignInButtonProps) {
  const login = useAppStore((s) => s.login);
  const showToast = useAppStore((s) => s.showToast);
  const { configured, signInWithGoogle } = useFirebaseAuth();

  const [busy, setBusy] = useState(false);

  const callbacksRef = useRef({ onSuccess, onError });
  useEffect(() => {
    callbacksRef.current = { onSuccess, onError };
  });

  const handleClick = useCallback(async () => {
    if (!configured || busy) return;
    setBusy(true);
    try {
      const { idToken } = await signInWithGoogle();

      const res = await fetch('/api/auth/firebase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.user && data.token) {
        login(data.user, data.token);
        showToast('Welcome, ' + (data.user.name || data.user.email || 'friend') + '!');
        callbacksRef.current.onSuccess?.({ name: data.user.name, email: data.user.email });
        setBusy(false);
        return;
      }
      const msg = data.error || 'Firebase sign-in failed. Please try again.';
      showToast(msg);
      callbacksRef.current.onError?.(msg);
    } catch (e) {
      const code = (e as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setBusy(false);
        return;
      }
      const msg =
        code === 'auth/popup-blocked'
          ? 'Please allow popups for Google sign-in, then try again.'
          : 'Google sign-in is unavailable right now — please use email instead.';
      showToast(msg);
      callbacksRef.current.onError?.(msg);
    }
    setBusy(false);
  }, [busy, configured, login, showToast, signInWithGoogle]);

  if (!configured) {
    return null;
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => void handleClick()}
      disabled={busy}
      className="w-full rounded-full h-11 gap-3"
      aria-label="Continue with Google through Firebase"
    >
      {busy ? (
        <span
          className="size-4 rounded-full border-2 border-brand-teal border-t-transparent animate-spin"
          aria-hidden="true"
        />
      ) : (
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
      )}
      <span>{busy ? 'Signing you in…' : 'Continue with Google'}</span>
    </Button>
  );
}
