import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { toFsValue, fromFsValue } from './src/lib/firebase/firestore-rest';
import { isLikelyFirebaseToken } from './src/lib/firebase/auth-verify';

const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf8'));

test('firestore.rules declares rules_version 2 and default-deny safety net', () => {
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('every blueprint collection has a corresponding match block in firestore.rules', () => {
  for (const collectionPath of Object.keys(blueprint.firestore)) {
    const baseSegment = collectionPath.split('/').filter(Boolean)[0];
    assert.ok(
      rules.includes(`match /${baseSegment}/`),
      `Missing match block for collection /${baseSegment}`
    );
  }
});

test('bootstrapped admin email check strictly requires email_verified == true', () => {
  assert.match(rules, /function isVerified\(\)\s*\{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;/);
  assert.match(rules, /function isMainAdmin\(\)\s*\{\s*return isVerified\(\) && request\.auth\.token\.email == 'durgabizmeals@gmail\.com';/);
});

test('no blanket allow list: if isSignedIn() or open writes exist', () => {
  assert.doesNotMatch(rules, /allow\s+(read|list|write)\s*:\s*if\s+true\s*;/);
  assert.doesNotMatch(rules, /allow\s+list\s*:\s*if\s+isSignedIn\(\)\s*;/);
});

test('strict PII isolation splits public profile and private info', () => {
  assert.match(rules, /match \/users\/\{userId\}\/private\/\{docId\}/);
  assert.match(rules, /allow get: if isValidId\(userId\) && docId == 'info' && \(isOwner\(userId\) \|\| isAdmin\(\)\);/);
});

test('subcollection runs enforces Master Gate exists() on parent automation', () => {
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/automations\/\$\(automationId\)\)/);
});

test('ai_project_tasks enforces referential integrity on projectId on create and update', () => {
  const occurrences = rules.split('exists(/databases/$(database)/documents/ai_projects/$(incoming().projectId))').length - 1;
  assert.ok(occurrences >= 2, `Expected >=2 projectId exists() checks, got ${occurrences}`);
});

test('Firestore REST value codec round-trips primitives, dates, arrays, and maps', () => {
  const now = new Date('2027-01-01T12:00:00.000Z');
  const sample = {
    title: 'Fix login',
    count: 42,
    score: 4.5,
    active: true,
    empty: null,
    at: now,
    tags: ['auth', 'firebase'],
    meta: { role: 'ADMIN', nested: 1 },
  };
  const encoded = toFsValue(sample);
  const decoded = fromFsValue(encoded) as Record<string, unknown>;
  assert.equal(decoded.title, 'Fix login');
  assert.equal(decoded.count, 42);
  assert.equal(decoded.score, 4.5);
  assert.equal(decoded.active, true);
  assert.equal(decoded.empty, null);
  assert.ok(decoded.at instanceof Date);
  assert.equal((decoded.at as Date).toISOString(), now.toISOString());
  assert.deepEqual(decoded.tags, ['auth', 'firebase']);
  assert.deepEqual(decoded.meta, { role: 'ADMIN', nested: 1 });
});

test('isLikelyFirebaseToken distinguishes Firebase issuer from custom StayEg JWT', () => {
  const makeJwt = (payload: object) =>
    `eyJhbGciOiJSUzI1NiJ9.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`;
  assert.equal(isLikelyFirebaseToken(makeJwt({ iss: 'https://securetoken.google.com/gen-lang-client-0839939197' })), true);
  assert.equal(isLikelyFirebaseToken(makeJwt({ iss: 'stayeg-app' })), false);
  assert.equal(isLikelyFirebaseToken('not-a-jwt'), false);
  assert.equal(isLikelyFirebaseToken(null), false);
});
