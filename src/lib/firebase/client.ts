'use client';

/**
 * Browser Firebase Modular SDK initialization.
 * Always passes `FIREBASE_CONFIG.firestoreDatabaseId` explicitly so reads and
 * writes hit the provisioned Enterprise Firestore database instead of (default).
 */
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, type Firestore } from 'firebase/firestore';
import { FIREBASE_CONFIG, isFirebaseConfigured } from './config';
import { bindFirestoreErrorAuth } from './errors';

let _app: FirebaseApp | null = null;
let _auth: Auth | null = null;
let _db: Firestore | null = null;
let _googleProvider: GoogleAuthProvider | null = null;
let _tested = false;

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) return null;
  if (!_app) {
    _app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
  }
  return _app;
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!_auth) {
    _auth = getAuth(app);
    bindFirestoreErrorAuth(_auth);
  }
  return _auth;
}

export function getFirebaseDb(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!_db) {
    // CRITICAL: Always pass the explicit provisioned firestoreDatabaseId.
    _db = getFirestore(app, FIREBASE_CONFIG.firestoreDatabaseId);
  }
  return _db;
}

export function getGoogleProvider(): GoogleAuthProvider {
  if (!_googleProvider) {
    _googleProvider = new GoogleAuthProvider();
    _googleProvider.setCustomParameters({ prompt: 'select_account' });
  }
  return _googleProvider;
}

/** Startup connectivity check guarded for browser execution only. */
export async function testConnection(): Promise<boolean> {
  if (typeof window === 'undefined' || _tested) return true;
  const db = getFirebaseDb();
  if (!db) return false;
  _tested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (Firestore client is offline).');
      return false;
    }
    // Missing doc or rules denial on startup probe still proves reachability.
    return true;
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export { isFirebaseConfigured };
