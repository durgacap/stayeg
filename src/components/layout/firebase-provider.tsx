'use client';

/**
 * FirebaseProvider — manages Firebase Auth state, free email verification,
 * Google popup sign-in, split profile sync, and in-memory ID token bridging
 * for AI Team / Company OS / HQ API requests.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb, getGoogleProvider, isFirebaseConfigured } from '@/lib/firebase/client';
import { handleFirestoreError, OperationType } from '@/lib/firebase/errors';
import { registerFirebaseTokenGetter, setFirebaseIdToken } from '@/lib/fetch-with-auth';

export interface FirebaseAuthContextValue {
  user: FirebaseUser | null;
  authReady: boolean;
  configured: boolean;
  emailVerified: boolean;
  signInWithGoogle: () => Promise<{ user: FirebaseUser; idToken: string }>;
  signInWithEmail: (email: string, password: string) => Promise<{ user: FirebaseUser; idToken: string; emailVerified: boolean }>;
  signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<{ user: FirebaseUser; verificationSent: boolean }>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerification: () => Promise<{ emailVerified: boolean; idToken: string | null }>;
  sendResetEmail: (email: string) => Promise<void>;
  logOut: () => Promise<void>;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

async function syncSplitUserProfile(user: FirebaseUser): Promise<void> {
  if (!user.emailVerified || !user.email) return;
  const db = getFirebaseDb();
  if (!db) return;

  const publicRef = doc(db, 'users', user.uid, 'public', 'profile');
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');
  const providerRaw = user.providerData?.[0]?.providerId || 'other';
  const provider =
    providerRaw === 'password' || providerRaw === 'google.com' || providerRaw === 'phone'
      ? providerRaw
      : 'other';

  try {
    const pubSnap = await getDoc(publicRef);
    if (!pubSnap.exists()) {
      await setDoc(publicRef, {
        uid: user.uid,
        displayName: (user.displayName || user.email.split('@')[0] || 'User').slice(0, 120),
        photoURL: (user.photoURL || '').slice(0, 500),
        role: 'TENANT',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    // Non-fatal during sign-in; surface full context for diagnostics.
    try {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/public/profile`);
    } catch {
      /* keep user session alive even if rules block initial sync */
    }
  }

  try {
    const privSnap = await getDoc(privateRef);
    if (!privSnap.exists()) {
      await setDoc(privateRef, {
        uid: user.uid,
        email: user.email.toLowerCase().slice(0, 200),
        phone: (user.phoneNumber || '').slice(0, 30),
        emailVerified: true,
        provider,
        city: 'Bangalore',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/info`);
    } catch {
      /* keep user session alive */
    }
  }
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const configured = isFirebaseConfigured();
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(!configured);
  const userRef = useRef<FirebaseUser | null>(null);

  useEffect(() => {
    if (!configured) return;
    const auth = getFirebaseAuth();
    if (!auth) {
      queueMicrotask(() => setAuthReady(true));
      return;
    }

    registerFirebaseTokenGetter(async () => {
      const current = userRef.current ?? auth.currentUser;
      if (!current) return null;
      return current.getIdToken();
    });

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      userRef.current = nextUser;
      setUser(nextUser);
      if (nextUser) {
        try {
          const token = await nextUser.getIdToken();
          setFirebaseIdToken(token);
        } catch {
          setFirebaseIdToken(null);
        }
        if (nextUser.emailVerified) {
          void syncSplitUserProfile(nextUser);
        }
      } else {
        setFirebaseIdToken(null);
      }
      setAuthReady(true);
    });

    return () => {
      registerFirebaseTokenGetter(null);
      unsub();
    };
  }, [configured]);

  const signInWithGoogle = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase Auth is not configured.');
    const result = await signInWithPopup(auth, getGoogleProvider());
    const idToken = await result.user.getIdToken(true);
    setFirebaseIdToken(idToken);
    void syncSplitUserProfile(result.user);
    return { user: result.user, idToken };
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase Auth is not configured.');
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    await result.user.reload();
    const refreshed = auth.currentUser ?? result.user;
    const idToken = await refreshed.getIdToken(true);
    setFirebaseIdToken(idToken);
    if (refreshed.emailVerified) {
      void syncSplitUserProfile(refreshed);
    }
    return { user: refreshed, idToken, emailVerified: refreshed.emailVerified };
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName?: string) => {
      const auth = getFirebaseAuth();
      if (!auth) throw new Error('Firebase Auth is not configured.');
      const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (displayName?.trim()) {
        await updateProfile(result.user, { displayName: displayName.trim().slice(0, 120) });
      }
      let verificationSent = false;
      try {
        await sendEmailVerification(result.user);
        verificationSent = true;
      } catch (e) {
        console.warn('sendEmailVerification warning:', e);
      }
      const idToken = await result.user.getIdToken();
      setFirebaseIdToken(idToken);
      return { user: result.user, verificationSent };
    },
    []
  );

  const resendVerificationEmail = useCallback(async () => {
    const auth = getFirebaseAuth();
    const current = auth?.currentUser;
    if (!current) throw new Error('Sign in first to resend your verification email.');
    await sendEmailVerification(current);
  }, []);

  const refreshVerification = useCallback(async () => {
    const auth = getFirebaseAuth();
    const current = auth?.currentUser;
    if (!current) return { emailVerified: false, idToken: null };
    await current.reload();
    const updated = auth.currentUser;
    if (!updated) return { emailVerified: false, idToken: null };
    const idToken = await updated.getIdToken(true);
    setFirebaseIdToken(idToken);
    setUser(updated);
    userRef.current = updated;
    if (updated.emailVerified) {
      void syncSplitUserProfile(updated);
    }
    return { emailVerified: updated.emailVerified, idToken };
  }, []);

  const sendResetEmail = useCallback(async (email: string) => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase Auth is not configured.');
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const logOut = useCallback(async () => {
    const auth = getFirebaseAuth();
    setFirebaseIdToken(null);
    if (auth) await signOut(auth);
  }, []);

  const value = useMemo<FirebaseAuthContextValue>(
    () => ({
      user,
      authReady,
      configured,
      emailVerified: Boolean(user?.emailVerified),
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resendVerificationEmail,
      refreshVerification,
      sendResetEmail,
      logOut,
    }),
    [
      user,
      authReady,
      configured,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resendVerificationEmail,
      refreshVerification,
      sendResetEmail,
      logOut,
    ]
  );

  return <FirebaseAuthContext.Provider value={value}>{children}</FirebaseAuthContext.Provider>;
}

export function useFirebaseAuth(): FirebaseAuthContextValue {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseProvider');
  }
  return ctx;
}
