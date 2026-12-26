'use client';

/**
 * FirebaseSignInButton — Google sign-in through Firebase Authentication,
 * 100% free (Spark plan). Completes the third-party auth setup the founder
 * configured in the Supabase dashboard: Firebase mints the ID token, our
 * server (/api/auth/firebase) auto-verifies it against Google's public keys
 * and issues the normal StayEg session (identical shape to every other login).
 *
 * Graceful by design:
 *   - Firebase env config missing → renders nothing (feature off).
 *   - SDK blocked / fails         → small inline note, page keeps working.
 *   - Any API error               → toast, user can still use other logins.
 *
 * The Firebase JS SDK is dynamic-imported ONLY when configured, so the bundle
 * stays untouched for deployments that use the plain GIS button instead.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/use-app-store';

/* Build-time constants — derived state, never set inside an effect. */
const FB_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const FB_AUTH_DOMAIN = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
const FB_PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const FB_APP_ID = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
const FB_CONFIGURED = Boolean(FB_API_KEY && FB_AUTH_DOMAIN && FB_PROJECT_ID && FB_APP_ID);

interface FirebaseSignInButtonProps {
  /** Called after a successful sign-in (session already stored). */
  onSuccess?: (user: { name?: string; email?: string }) => void;
  /** Called with a friendly error message when sign-in fails. */
  onError?: (message: string) => void;
}

export function FirebaseSignInButton({ onSuccess, onError }: FirebaseSignInButtonProps) {
  const login = useAppStore((s) => s.login);
  const showToast = useAppStore((s) => s.showToast);

  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  /* Latest parent callbacks via ref — keeps effects stable. */
  const callbacksRef = useRef({ onSuccess, onError });
  useEffect(() => {
    callbacksRef.current = { onSuccess, onError };
  });

  const handleClick = useCallback(async () => {
    if (!FB_CONFIGURED || busy) return;
    setBusy(true);
    try {
      /* Dynamic import — Firebase code loads only when the feature is on. */
      const { initializeApp, getApps } = await import('firebase/app');
      const { GoogleAuthProvider, getAuth, signInWithPopup } = await import('firebase/auth');

      const app = getApps().length
        ? getApps()[0]
        : initializeApp({
            apiKey: FB_API_KEY as string,
            authDomain: FB_AUTH_DOMAIN as string,
            projectId: FB_PROJECT_ID as string,
            appId: FB_APP_ID as string,
          });
      const auth = getAuth(app);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });

      const result = await signInWithPopup(auth, provider);
      const idToken = await result.user.getIdToken();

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
      // Popup closed by the user is not an error worth alarming anyone about.
      const code = (e as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setBusy(false);
        return;
      }
      setFailed(true);
      const msg = 'Google sign-in via Firebase is unavailable right now — use email or phone instead.';
      showToast(msg);
      callbacksRef.current.onError?.(msg);
    }
    setBusy(false);
  }, [busy, login, showToast]);

  if (!FB_CONFIGURED) {
    /* Feature gracefully off — nothing renders, other logins keep working. */
    return null;
  }

  if (failed) {
    return (
      <p className="text-center text-[11px] text-muted-foreground">
        Google sign-in is unavailable right now — use email or phone instead.
      </p>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => void handleClick()}
      disabled={busy}
      className="w-full max-w-[320px] rounded-full h-11 gap-3"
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
