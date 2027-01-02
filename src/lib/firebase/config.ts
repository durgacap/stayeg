/**
 * Shared Firebase Web configuration — single source of truth.
 * Loads the provisioned config from `firebase-applet-config.json` with
 * optional NEXT_PUBLIC_FIREBASE_* / FIREBASE_PROJECT_ID env overrides.
 */
import appletConfig from '../../../firebase-applet-config.json';

export interface FirebaseAppConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId?: string;
  oAuthClientId?: string;
}

const raw = appletConfig as FirebaseAppConfig;

export const FIREBASE_CONFIG: FirebaseAppConfig = {
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || raw.projectId || '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || raw.appId || '',
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || raw.apiKey || '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || raw.authDomain || '',
  firestoreDatabaseId:
    process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || raw.firestoreDatabaseId || '(default)',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || raw.storageBucket || '',
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || raw.messagingSenderId || '',
  measurementId: raw.measurementId || '',
  oAuthClientId: raw.oAuthClientId || '',
};

/** True when Firebase holds real (non-placeholder) project identifiers. */
export function isFirebaseConfigured(): boolean {
  const pid = FIREBASE_CONFIG.projectId.trim();
  const dbId = FIREBASE_CONFIG.firestoreDatabaseId.trim();
  if (!pid || !FIREBASE_CONFIG.apiKey || !FIREBASE_CONFIG.authDomain || !FIREBASE_CONFIG.appId) {
    return false;
  }
  if (pid === 'remixed-project-id' || dbId === 'remixed-firestore-database-id') {
    return false;
  }
  return true;
}

/** Server-safe Firebase project ID resolver (env first, then provisioned config). */
export function getFirebaseProjectId(): string {
  const envId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  if (envId && envId !== 'remixed-project-id') return envId;
  return FIREBASE_CONFIG.projectId.trim();
}
