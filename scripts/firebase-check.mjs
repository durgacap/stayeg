#!/usr/bin/env bun
/**
 * bun run firebase:check
 *
 * Founder-friendly checker for the Firebase Google sign-in setup.
 *
 * What it does (all checks are REAL, nothing simulated):
 *   1. Reads .env and reports, for each of the 5 Firebase keys,
 *      whether it is filled (value masked) or still empty.
 *   2. If all 5 are filled, it LIVE-verifies the values against
 *      Google's public Identity Toolkit endpoint (the same endpoint
 *      the Firebase JS SDK itself calls) using your API key + project ID.
 *   3. Prints the exact next step depending on the result.
 *
 * Exit codes: 0 = ready, 1 = something still missing / check failed.
 */

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENV_PATH = resolve(ROOT, '.env');

const KEY_HELP = [
  {
    key: 'NEXT_PUBLIC_FIREBASE_API_KEY',
    from: 'Firebase Console > Project settings > General > Your apps > firebaseConfig > apiKey',
  },
  {
    key: 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
    from: 'same firebaseConfig block > authDomain',
  },
  {
    key: 'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
    from: 'same firebaseConfig block > projectId',
  },
  {
    key: 'NEXT_PUBLIC_FIREBASE_APP_ID',
    from: 'same firebaseConfig block > appId',
  },
  {
    key: 'FIREBASE_PROJECT_ID',
    from: 'same value as projectId (server-side copy, no NEXT_PUBLIC prefix)',
  },
];

function mask(value) {
  const v = String(value);
  if (v.length <= 10) return v.slice(0, 2) + '...' + v.slice(-2);
  return v.slice(0, 8) + '...' + v.slice(-4);
}

function parseEnv(text) {
  const out = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    out[k] = v;
  }
  return out;
}

const line = '─'.repeat(78);

console.log('\nFIREBASE GOOGLE SIGN-IN — SETUP CHECK');
console.log(line);

let env = {};
try {
  env = parseEnv(readFileSync(ENV_PATH, 'utf8'));
} catch {
  console.log('ERROR: .env file not found at ' + ENV_PATH);
  process.exit(1);
}

let missing = [];
for (const { key, from } of KEY_HELP) {
  const value = env[key] || '';
  const filled = value.length > 0;
  if (!filled) missing.push(key);
  console.log(
    `${filled ? '[SET]    ' : '[MISSING]'} ${key.padEnd(34)} ${filled ? mask(value) : ''}`
  );
  if (!filled) console.log(`           where to get it: ${from}`);
}

console.log(line);

if (missing.length > 0) {
  console.log(`STATUS: NOT READY — ${missing.length} of 5 keys still empty.`);
  console.log('');
  console.log('NEXT STEP (5 minutes):');
  console.log('  1. Open https://console.firebase.google.com and click your project.');
  console.log('  2. Click the gear icon (Project settings) > General tab.');
  console.log('  3. Scroll to "Your apps". If there is NO web app yet, click the');
  console.log('     </> (Web) icon, name it StayEg, click Register app (skip hosting).');
  console.log('  4. Copy the values from the firebaseConfig block into .env:');
  console.log('        apiKey     -> NEXT_PUBLIC_FIREBASE_API_KEY');
  console.log('        authDomain -> NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN');
  console.log('        projectId  -> NEXT_PUBLIC_FIREBASE_PROJECT_ID');
  console.log('        appId      -> NEXT_PUBLIC_FIREBASE_APP_ID');
  console.log('        projectId  -> FIREBASE_PROJECT_ID  (same value again)');
  console.log('     Paste directly after the = sign. No spaces, no quotes.');
  console.log('  5. Save .env, restart the dev server, then run: bun run firebase:check');
  console.log('');
  process.exit(1);
}

/* ── All keys present → LIVE verification against Google ─────────────── */
const apiKey = env.NEXT_PUBLIC_FIREBASE_API_KEY;
const authDomain = env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const serverProjectId = env.FIREBASE_PROJECT_ID;

let consistent = true;
if (serverProjectId !== projectId) {
  consistent = false;
  console.log('WARNING: FIREBASE_PROJECT_ID (server) does not match NEXT_PUBLIC_FIREBASE_PROJECT_ID.');
  console.log('         They must be the same value or server-side token verification will fail.');
}
if (authDomain && projectId && !authDomain.includes(projectId)) {
  consistent = false;
  console.log('WARNING: authDomain does not contain the projectId.');
  console.log('         Expected shape: ' + projectId + '.firebaseapp.com');
}

if (!consistent) {
  console.log('\nSTATUS: NOT READY — fix the warnings above, then run this check again.');
  process.exit(1);
}

console.log('All 5 keys are filled. Live-verifying against Google (real network call)...');

let liveOk = false;
let detail = '';
try {
  const url =
    'https://identitytoolkit.googleapis.com/v1/projects/' +
    encodeURIComponent(projectId) +
    '/config?alt=json&key=' +
    encodeURIComponent(apiKey);
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (res.ok) {
    const cfg = await res.json();
    liveOk = true;
    const domains = Array.isArray(cfg.authorizedDomains) ? cfg.authorizedDomains : [];
    const hasLocal = domains.some((d) => d === 'localhost');
    const hasVercel = domains.some((d) => d.includes('vercel.app'));
    detail =
      'API key is VALID for project "' + projectId + '". Authorized domains: ' +
      domains.length + ' found' + (hasLocal ? ' (localhost included)' : ' (localhost NOT in list)') +
      (hasVercel ? ', vercel.app included' : '');
  } else if (res.status === 404) {
    detail =
      'Google returned 404: project "' + projectId + '" was NOT found. ' +
      'The projectId value is wrong or the Firebase project does not exist. ' +
      'Re-copy firebaseConfig from Project settings > General.';
  } else if (res.status === 400 || res.status === 403) {
    detail =
      'Google REJECTED the API key for project "' + projectId + '" (HTTP ' + res.status + '). ' +
      'Most likely the apiKey was copied from the wrong project, or the Identity Toolkit API ' +
      'is disabled. Re-copy firebaseConfig from Project settings > General.';
  } else {
    detail = 'Unexpected HTTP status ' + res.status + ' from Google.';
  }
} catch (e) {
  detail = 'Could not reach Google right now (' + (e?.message || 'network error') + '). ' +
    'This may be a temporary network restriction — the values may still be correct.';
}

console.log('LIVE CHECK: ' + detail);
console.log(line);

if (liveOk) {
  console.log('STATUS: READY (values verified live with Google).');
  console.log('');
  console.log('LAST THING TO CONFIRM INSIDE FIREBASE (one-time, free):');
  console.log('  Build > Authentication > Sign-in method > Google > Enable.');
  console.log('  If Google is not enabled there, the popup fails with');
  console.log('  auth/operation-not-allowed when a user clicks the button.');
  console.log('');
  console.log('THEN: restart the dev server and open the login page —');
  console.log('the "Continue with Google" button appears automatically.');
  process.exit(0);
}

console.log('STATUS: NOT READY — fix the live-check problem above, then re-run.');
process.exit(1);
