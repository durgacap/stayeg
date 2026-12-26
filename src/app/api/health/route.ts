import { NextResponse } from 'next/server';
import { aiBrainStatus } from '@/lib/ai/llm';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.3.0',
    environment: process.env.NODE_ENV || 'development',
    ai_brain: aiBrainStatus(),
    /* Firebase env diagnostics — PRESENCE ONLY (booleans), never values.
       NEXT_PUBLIC_* vars are inlined at BUILD time; a false here on production
       means the build ran without them (add vars, then redeploy WITHOUT cache).
       FIREBASE_PROJECT_ID is read at RUNTIME from the server environment. */
    firebase_env: {
      server_project_id_present: Boolean(process.env.FIREBASE_PROJECT_ID),
      buildtime_api_key_inlined: Boolean(process.env.NEXT_PUBLIC_FIREBASE_API_KEY),
      buildtime_auth_domain_inlined: Boolean(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN),
      buildtime_project_id_inlined: Boolean(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID),
      buildtime_app_id_inlined: Boolean(process.env.NEXT_PUBLIC_FIREBASE_APP_ID),
    },
  });
}
