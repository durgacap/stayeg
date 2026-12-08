/**
 * POST /api/kyc/ocr — AI auto-read of KYC documents (Aadhaar / PAN).
 *
 * The tenant uploads a photo of their document; the vision model extracts the
 * structured details (name, DOB, ID number, address) so the KYC form is
 * auto-filled instead of typing everything manually.
 *
 * Body: { imageDataUrl: string (data:image/...;base64,...), docType?: 'AADHAAR' | 'PAN' }
 * Response: { success, fields: { fullName?, idNumber?, panNumber?, dateOfBirth?, address?, gender? }, raw? }
 *
 * Privacy: extraction happens in-memory; nothing is persisted by this route.
 * The tenant still reviews and submits the KYC form themselves.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth) return auth.error;

  const body = await request.json().catch(() => null);
  const imageDataUrl = String(body?.imageDataUrl || '');
  const docType = body?.docType === 'PAN' ? 'PAN' : 'AADHAAR';

  if (!imageDataUrl.startsWith('data:image/')) {
    return NextResponse.json({ error: 'imageDataUrl must be a base64 data URL of the document photo' }, { status: 400 });
  }
  // ~6MB guard (base64 inflates ~1.37x)
  if (imageDataUrl.length > 8_000_000) {
    return NextResponse.json({ error: 'Image is too large — please upload a photo under 5 MB' }, { status: 413 });
  }

  try {
    const ZAI = (await import('z-ai-web-dev-sdk')).default;
    const zai = await ZAI.create();

    const prompt = docType === 'PAN'
      ? `You are reading an Indian PAN Card photo. Extract exactly these fields as JSON: {"fullName": string|null, "panNumber": string|null (10 chars like ABCDE1234F), "dateOfBirth": string|null (DD/MM/YYYY), "fatherName": string|null}. Return ONLY the JSON object, null for any field not visible. Do not invent values.`
      : `You are reading an Indian Aadhaar card photo. Extract exactly these fields as JSON: {"fullName": string|null, "aadhaarNumber": string|null (12 digits, may be masked like XXXX XXXX 1234 — return exactly what is printed), "dateOfBirth": string|null (DD/MM/YYYY or YYYY), "gender": "MALE"|"FEMALE"|"OTHER"|null, "address": string|null}. Return ONLY the JSON object, null for any field not visible. Do not invent values.`;

    const response = await zai.chat.completions.createVision({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: imageDataUrl } },
          ],
        },
      ] as Parameters<typeof zai.chat.completions.createVision>[0]['messages'],
      thinking: { type: 'disabled' },
    } as Parameters<typeof zai.chat.completions.createVision>[0]);

    const raw = response?.choices?.[0]?.message?.content || '';
    const jsonText = String(raw).replace(/```json|```/g, '').trim();
    let fields: Record<string, unknown> = {};
    try {
      const match = jsonText.match(/\{[\s\S]*\}/);
      fields = match ? JSON.parse(match[0]) : {};
    } catch {
      return NextResponse.json({ success: false, error: 'Could not read the document clearly — please enter details manually or try a clearer photo.' }, { status: 422 });
    }

    return NextResponse.json({
      success: true,
      docType,
      fields: {
        fullName: fields.fullName || null,
        idNumber: fields.aadhaarNumber || null,
        panNumber: fields.panNumber || null,
        dateOfBirth: fields.dateOfBirth || null,
        address: fields.address || null,
        gender: fields.gender || null,
      },
      raw: String(raw).slice(0, 2000),
    });
  } catch (error) {
    console.error('POST /api/kyc/ocr error:', error);
    return NextResponse.json({ error: 'Document reading is temporarily unavailable — please enter details manually.' }, { status: 502 });
  }
}
