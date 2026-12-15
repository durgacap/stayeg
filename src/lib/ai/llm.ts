/**
 * StayEg shared AI brain — server-side only.
 *
 * One entry point for every AI feature (AI Team agents, meetings, tenant/owner
 * assistant). Callers never need to know which provider answered.
 *
 * Provider chain:
 *   1. Z.ai SDK        — free, works inside the StayEg workspace machine
 *                        (this is the brain the workspace agents use today).
 *                        Skipped on Vercel where the Z.ai gateway is not
 *                        reachable, so live traffic never pays a timeout.
 *   2. Google Gemini   — free-tier brain for the live site (Vercel).
 *                        Enable by adding GEMINI_API_KEY in Vercel env vars.
 *                        Free key: https://aistudio.google.com/apikey
 *                        (Google account, no credit card needed.)
 *
 * If every provider fails, llmChatComplete throws and the calling route
 * already renders its graceful fallback message.
 */

export interface LlmMessage {
  role: string; // 'user' | 'assistant' | 'system'
  content: string;
}

export interface LlmSearchResult {
  title: string;
  url: string;
  snippet: string;
  date: string;
  source: string;
}

interface ZaiClient {
  chat: {
    completions: {
      create(args: {
        messages: { role: string; content: string }[];
        thinking?: { type: string };
      }): Promise<{ choices?: { message?: { content?: string } }[] }>;
    };
  };
  functions: {
    invoke(name: string, args: Record<string, unknown>): Promise<unknown>;
  };
}

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const LLM_TIMEOUT_MS = 50_000;
const SEARCH_TIMEOUT_MS = 15_000;

const IS_VERCEL = process.env.VERCEL === '1';

function geminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '').trim();
}

function geminiModel(): string {
  return (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
}

async function zaiClient(): Promise<ZaiClient> {
  const mod = (await import('z-ai-web-dev-sdk')) as unknown as {
    default: { create(): Promise<ZaiClient> };
  };
  return mod.default.create();
}

// ────────────────────────────────────────────────────────────
// Z.ai provider
// ────────────────────────────────────────────────────────────

async function zaiChatComplete(messages: LlmMessage[]): Promise<string> {
  const zai = await zaiClient();
  const completion = await zai.chat.completions.create({
    messages: messages.map((m) => ({
      role: m.role === 'system' ? 'assistant' : m.role,
      content: m.content,
    })),
    thinking: { type: 'disabled' },
  });
  return String(completion?.choices?.[0]?.message?.content || '').trim();
}

// ────────────────────────────────────────────────────────────
// Gemini provider (free tier, used on Vercel)
// ────────────────────────────────────────────────────────────

interface GeminiContent {
  role: 'user' | 'model';
  parts: { text: string }[];
}

interface GeminiPayload {
  contents: GeminiContent[];
  generationConfig: Record<string, unknown>;
  systemInstruction?: { parts: { text: string }[] };
}

/**
 * Map our message list to Gemini's format.
 * Our convention: the FIRST non-user message is the system prompt
 * (routes send it as role 'assistant'), everything else is dialog.
 */
function toGeminiPayload(messages: LlmMessage[]): GeminiPayload {
  const clean = messages
    .map((m) => ({ role: String(m.role), content: String(m.content || '').trim() }))
    .filter((m) => m.content.length > 0);

  let systemText = '';
  const contents: GeminiContent[] = [];

  for (const m of clean) {
    if (contents.length === 0 && m.role !== 'user' && !systemText) {
      systemText = m.content; // leading system prompt
      continue;
    }
    const role: 'user' | 'model' = m.role === 'user' ? 'user' : 'model';
    const last = contents[contents.length - 1];
    if (last && last.role === role) {
      last.parts.push({ text: m.content }); // Gemini prefers alternating roles
    } else {
      contents.push({ role, parts: [{ text: m.content }] });
    }
  }

  if (contents.length === 0) {
    contents.push({ role: 'user', parts: [{ text: 'Please respond.' }] });
  }

  const model = geminiModel();
  const generationConfig: Record<string, unknown> = {
    temperature: 0.75,
    maxOutputTokens: 4096,
  };
  // Keep 2.5 flash fast and inside free-tier limits: no thinking budget.
  if (/gemini-2\.5-flash/.test(model)) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const payload: GeminiPayload = { contents, generationConfig };
  if (systemText) payload.systemInstruction = { parts: [{ text: systemText }] };
  return payload;
}

async function geminiChatComplete(messages: LlmMessage[]): Promise<string> {
  const key = geminiApiKey();
  if (!key) throw new Error('GEMINI_API_KEY is not configured');

  const model = geminiModel();
  const payload = toGeminiPayload(messages);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), LLM_TIMEOUT_MS);
  try {
    const res = await fetch(`${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: ctrl.signal,
    });

    const data = (await res.json().catch(() => null)) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      promptFeedback?: { blockReason?: string } | null;
      error?: { message?: string } | null;
    } | null;

    if (!res.ok) {
      const msg = data?.error?.message || `HTTP ${res.status}`;
      throw new Error(`${model}: ${msg}`);
    }
    const block = data?.promptFeedback?.blockReason;
    if (block) throw new Error(`prompt blocked (${block})`);

    const text = (data?.candidates?.[0]?.content?.parts || [])
      .map((p) => p?.text || '')
      .join('')
      .trim();
    if (!text) throw new Error('empty response');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

// ────────────────────────────────────────────────────────────
// Public entry point: chat completion with automatic fallback
// ────────────────────────────────────────────────────────────

export async function llmChatComplete(messages: LlmMessage[]): Promise<string> {
  const errors: string[] = [];

  // 1) Workspace brain (free, sandbox / self-hosted machines).
  if (!IS_VERCEL) {
    try {
      const reply = await zaiChatComplete(messages);
      if (reply) return reply;
      errors.push('zai: empty reply');
    } catch (e) {
      errors.push(`zai: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
  }

  // 2) Live brain (Vercel) — Gemini free tier.
  if (geminiApiKey()) {
    try {
      const reply = await geminiChatComplete(messages);
      if (reply) return reply;
      errors.push('gemini: empty reply');
    } catch (e) {
      errors.push(`gemini: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
  } else if (IS_VERCEL) {
    // No key yet on the live site — still give Z.ai one chance in case the
    // host can reach it, then fail with a clear, actionable error.
    try {
      const reply = await zaiChatComplete(messages);
      if (reply) return reply;
      errors.push('zai: empty reply');
    } catch (e) {
      errors.push(`zai: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
    throw new Error(
      `no AI brain on live site -> ${errors.join(' | ')} -> add GEMINI_API_KEY in Vercel env vars (free key: aistudio.google.com/apikey)`
    );
  }

  throw new Error(
    errors.length > 0
      ? `all AI providers failed -> ${errors.join(' | ')}`
      : 'no AI provider configured'
  );
}

// ────────────────────────────────────────────────────────────
// Public entry point: web search with automatic fallback
// ────────────────────────────────────────────────────────────

function decodeHtmlText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanDdgUrl(raw: string): string {
  try {
    let u = raw.trim();
    if (u.startsWith('//')) u = `https:${u}`;
    if (u.includes('duckduckgo.com/l/')) {
      const parsed = new URL(u);
      const target = parsed.searchParams.get('uddg');
      if (target) return decodeURIComponent(target);
    }
    return u;
  } catch {
    return raw;
  }
}

async function duckduckgoSearch(query: string): Promise<LlmSearchResult[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), SEARCH_TIMEOUT_MS);
  try {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:124.0) Gecko/20100101 Firefox/124.0',
        'Accept-Language': 'en-IN,en;q=0.9',
      },
      cache: 'no-store',
      signal: ctrl.signal,
    });
    if (!res.ok) return [];
    const html = await res.text();

    const anchors = [
      ...html.matchAll(/<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g),
    ];
    const snippets = [
      ...html.matchAll(/class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/g),
    ];

    const results: LlmSearchResult[] = [];
    for (let i = 0; i < anchors.length && results.length < 6; i++) {
      const url = cleanDdgUrl(anchors[i][1]);
      const title = decodeHtmlText(anchors[i][2]);
      if (!title || !url.startsWith('http')) continue;
      let source = '';
      try {
        source = new URL(url).hostname.replace(/^www\./, '');
      } catch {
        source = '';
      }
      results.push({
        title: title.slice(0, 200),
        url,
        snippet: snippets[i] ? decodeHtmlText(snippets[i][1]).slice(0, 220) : '',
        date: '',
        source,
      });
    }
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function llmWebSearch(query: string, recencyDays?: number): Promise<LlmSearchResult[]> {
  const q = query.trim().slice(0, 300);
  if (!q) return [];

  // 1) Workspace search (free, sandbox machines).
  if (!IS_VERCEL) {
    try {
      const zai = await zaiClient();
      const recency = recencyDays && recencyDays > 0 ? recencyDays : undefined;
      const results = await zai.functions.invoke('web_search', {
        query: q,
        num: 6,
        recency_days: recency,
      });
      if (Array.isArray(results) && results.length > 0) {
        return (results as Record<string, unknown>[]).slice(0, 6).map((r) => ({
          title: String(r.name || '').slice(0, 200),
          url: String(r.url || ''),
          snippet: String(r.snippet || '').slice(0, 220),
          date: String(r.date || ''),
          source: String(r.host_name || ''),
        }));
      }
    } catch {
      // fall through to the free public search below
    }
  }

  // 2) Free public search — no key, works from any host.
  return duckduckgoSearch(q);
}
