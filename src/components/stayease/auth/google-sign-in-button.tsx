'use client';

/**
 * GoogleSignInButton — the official "Sign in with Google" (Google Identity
 * Services), 100% free. Renders Google's own branded button; Google verifies
 * the person in their own popup; our server (/api/auth/google) auto-verifies
 * the signed token and issues the normal StayEg session.
 *
 * Graceful by design:
 *   - No NEXT_PUBLIC_GOOGLE_CLIENT_ID  → renders nothing (feature off).
 *   - Script blocked / fails           → small inline note, page keeps working.
 *   - Any API error                    → toast via the app store, user can still
 *                                        use email/phone login.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppStore } from '@/store/use-app-store';

/* ── Minimal typings for the Google Identity Services API (no `any`) ── */
interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdApi {
  accounts: {
    id: {
      initialize: (config: {
        client_id: string;
        callback: (response: GoogleCredentialResponse) => void;
        auto_select?: boolean;
      }) => void;
      renderButton: (
        parent: HTMLElement,
        options: {
          type?: string;
          theme?: string;
          size?: string;
          text?: string;
          shape?: string;
          width?: number;
          logo_alignment?: string;
        }
      ) => void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdApi;
  }
}

/* ── Load the GIS script exactly once per page ── */
let gsiLoadPromise: Promise<GoogleIdApi | null> | null = null;

function loadGoogleIdentity(): Promise<GoogleIdApi | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google || null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
    /* Hard timeout — a blocked CDN must never leave the button skeleton forever */
    setTimeout(() => resolve(window.google || null), 8000);
  });
  return gsiLoadPromise;
}

interface GoogleSignInButtonProps {
  /** Called after a successful sign-in (session already stored). */
  onSuccess?: (user: { name?: string; email?: string }) => void;
  /** Called with a friendly error message when sign-in fails. */
  onError?: (message: string) => void;
}

export function GoogleSignInButton({ onSuccess, onError }: GoogleSignInButtonProps) {
  const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const login = useAppStore((s) => s.login);
  const showToast = useAppStore((s) => s.showToast);

  const holderRef = useRef<HTMLDivElement>(null);
  /* CLIENT_ID is a build-time constant — unavailable can be derived, no effect needed. */
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>(
    CLIENT_ID ? 'loading' : 'unavailable'
  );
  const [busy, setBusy] = useState(false);

  /* Latest parent callbacks via ref — keeps the GIS init effect stable. */
  const callbacksRef = useRef({ onSuccess, onError });
  useEffect(() => {
    callbacksRef.current = { onSuccess, onError };
  });

  const handleCredential = useCallback(
    async (response: GoogleCredentialResponse) => {
      const credential = response?.credential;
      if (!credential) {
        const msg = 'Google did not return a sign-in result. Please try again.';
        showToast(msg);
        callbacksRef.current.onError?.(msg);
        return;
      }
      setBusy(true);
      try {
        const res = await fetch('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ credential }),
        });
        const data = await res.json();
        if (res.ok && data.user && data.token) {
          login(data.user, data.token);
          showToast('Welcome, ' + (data.user.name || data.user.email || 'friend') + '!');
          callbacksRef.current.onSuccess?.({ name: data.user.name, email: data.user.email });
          return;
        }
        const msg = data.error || 'Google sign-in failed. Please try again.';
        showToast(msg);
        callbacksRef.current.onError?.(msg);
      } catch {
        const msg = 'Google sign-in failed. Please check your connection and try again.';
        showToast(msg);
        callbacksRef.current.onError?.(msg);
      }
      setBusy(false);
    },
    [login, showToast]
  );

  useEffect(() => {
    if (!CLIENT_ID) return;
    let cancelled = false;

    (async () => {
      const api = await loadGoogleIdentity();
      if (cancelled) return;
      if (!api?.accounts?.id || !holderRef.current) {
        setStatus('unavailable');
        return;
      }
      api.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: (response) => void handleCredential(response),
      });
      api.accounts.id.renderButton(holderRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'pill',
        width: 320,
        logo_alignment: 'left',
      });
      setStatus('ready');
    })();

    return () => {
      cancelled = true;
    };
  }, [CLIENT_ID, handleCredential]);

  if (!CLIENT_ID || status === 'unavailable') {
    /* Feature gracefully off — the email/phone login keeps working. */
    return status === 'unavailable' && CLIENT_ID ? (
      <p className="text-center text-[11px] text-muted-foreground">
        Google sign-in is unavailable right now — use email or phone instead.
      </p>
    ) : null;
  }

  return (
    <div className="relative flex justify-center" aria-busy={busy}>
      {/* Google paints its own button here */}
      <div ref={holderRef} className={busy ? 'pointer-events-none opacity-50' : ''} />

      {status === 'loading' && (
        <div
          className="h-10 w-[320px] max-w-full rounded-full border border-border bg-muted/40 animate-pulse"
          aria-hidden="true"
        />
      )}

      {busy && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className="size-4 rounded-full border-2 border-brand-teal border-t-transparent animate-spin"
            aria-hidden="true"
          />
        </div>
      )}
    </div>
  );
}
