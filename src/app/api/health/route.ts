import { NextResponse } from 'next/server';
import { aiBrainStatus } from '@/lib/ai/llm';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.3.0',
    environment: process.env.NODE_ENV || 'development',
    ai_brain: aiBrainStatus(),
  });
}
