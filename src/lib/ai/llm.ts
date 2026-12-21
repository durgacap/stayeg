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
  // Default follows Google's current recommendation for NEW accounts —
  // older names (gemini-2.5-flash) get retired over time.
  return (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
}

/**
 * Google retires model names over time, so the brain tries several names and
 * automatically moves to the next one if a model is no longer available.
 */
function geminiModelCandidates(): string[] {
  const chain = [geminiModel(), 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of chain) {
    if (m && !seen.has(m)) {
      seen.add(m);
      out.push(m);
    }
  }
  return out;
}

// Remember which model answered, so later calls skip retired names (fast on warm servers).
let geminiWorkingModel: string | null = null;

/**
 * One shared client for the whole process — creating it on every LLM pass
 * adds connection setup latency to EVERY agent turn (agents often need
 * several passes), so it is memoized here. A failed create resets the cache
 * so a transient gateway error cannot poison later turns.
 */
let _zaiClient: Promise<ZaiClient> | null = null;
async function zaiClient(): Promise<ZaiClient> {
  if (!_zaiClient) {
    _zaiClient = (async () => {
      const mod = (await import('z-ai-web-dev-sdk')) as unknown as {
        default: { create(): Promise<ZaiClient> };
      };
      return mod.default.create();
    })().catch((e) => {
      _zaiClient = null;
      throw e;
    });
  }
  return _zaiClient;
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
function toGeminiPayload(model: string, messages: LlmMessage[]): GeminiPayload {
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

  const generationConfig: Record<string, unknown> = {
    temperature: 0.75,
    maxOutputTokens: 4096,
  };
  // Only the 2.5 flash family accepts thinkingBudget:0 — newer models use
  // their own defaults and reject this field.
  if (/gemini-2\.5-flash/.test(model)) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const payload: GeminiPayload = { contents, generationConfig };
  if (systemText) payload.systemInstruction = { parts: [{ text: systemText }] };
  return payload;
}

async function geminiGenerate(key: string, model: string, messages: LlmMessage[]): Promise<string> {
  const payload = toGeminiPayload(model, messages);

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

async function geminiChatComplete(messages: LlmMessage[]): Promise<string> {
  const key = geminiApiKey();
  if (!key) throw new Error('GEMINI_API_KEY is not configured');

  const candidates = geminiWorkingModel ? [geminiWorkingModel] : geminiModelCandidates();
  const problems: string[] = [];
  let terminal = '';

  for (const model of candidates) {
    try {
      const text = await geminiGenerate(key, model, messages);
      geminiWorkingModel = model; // remember for subsequent calls
      return text;
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'unknown error';
      problems.push(msg);
      // Terminal problems — switching model names cannot fix these:
      if (/location is not supported/i.test(msg)) {
        terminal = `gemini: ${msg} (server region blocked by Google free API)`;
        break;
      }
      if (/API key not valid|API_KEY_INVALID/i.test(msg)) {
        terminal = `gemini: ${msg}`;
        break;
      }
      // Model-level problems (retired / unavailable) — try the next model name.
    }
  }

  geminiWorkingModel = null; // cache stale — reset
  throw new Error(terminal || `gemini failed -> ${problems.join(' | ')}`);
}

// ────────────────────────────────────────────────────────────
// Backup brains: free-tier OpenAI-compatible providers.
// Each activates automatically when its env var exists (no key = skipped).
// All are genuinely free tiers — no credit card:
//   Groq          — free API key at console.groq.com (fast Llama 3.3 70B)
//   OpenRouter    — free API key at openrouter.ai (':free' models)
//   GitHub Models — free with a GitHub token (GPT-4o-mini class)
// ────────────────────────────────────────────────────────────

interface OaProvider {
  url: string;
  model: string;
  envVars: string[];
  extraHeaders?: Record<string, string>;
  label: string;
}

const OA_PROVIDERS: Record<string, OaProvider> = {
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    envVars: ['GROQ_API_KEY'],
    label: 'groq',
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
    envVars: ['OPENROUTER_API_KEY'],
    extraHeaders: { 'X-Title': 'StayEg AI Team' },
    label: 'openrouter',
  },
  'github-models': {
    url: 'https://models.github.ai/inference/chat/completions',
    model: process.env.GITHUB_MODELS_MODEL || 'openai/gpt-4o-mini',
    envVars: ['GITHUB_MODELS_TOKEN', 'GITHUB_PAT'],
    label: 'github-models',
  },
};

function oaProviderKey(p: OaProvider): string {
  for (const name of p.envVars) {
    const v = (process.env[name] || '').trim();
    if (v) return v;
  }
  return '';
}

async function oaChatComplete(providerId: string, messages: LlmMessage[]): Promise<string> {
  const p = OA_PROVIDERS[providerId];
  const key = oaProviderKey(p);
  if (!key) throw new Error(`${p.label} key not configured`);

  const normalized = messages.map((m, i) => ({
    // Our convention: first non-user message is the system prompt.
    role: i === 0 && m.role !== 'user' ? 'system' : m.role === 'user' ? 'user' : 'assistant',
    content: m.content,
  }));

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), LLM_TIMEOUT_MS);
  try {
    const res = await fetch(p.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
        ...(p.extraHeaders || {}),
      },
      body: JSON.stringify({
        model: p.model,
        messages: normalized,
        temperature: 0.75,
        max_tokens: 4096,
      }),
      cache: 'no-store',
      signal: ctrl.signal,
    });
    const data = (await res.json().catch(() => null)) as {
      choices?: { message?: { content?: string } }[];
      error?: { message?: string } | null;
    } | null;
    if (!res.ok) {
      const msg = data?.error?.message || `HTTP ${res.status}`;
      throw new Error(`${p.label}: ${msg}`);
    }
    const text = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!text) throw new Error(`${p.label}: empty response`);
    return text;
  } finally {
    clearTimeout(timer);
  }
}

// ────────────────────────────────────────────────────────────
// Diagnostics (used by /api/health — reports status, never secrets)
// ────────────────────────────────────────────────────────────

export function aiBrainStatus(): Record<string, unknown> {
  const backupBrains = Object.entries(OA_PROVIDERS)
    .filter(([, p]) => oaProviderKey(p))
    .map(([id]) => id);
  const hasGemini = geminiApiKey().length > 0;
  const liveBrain = hasGemini
    ? `gemini (${geminiModel()})`
    : backupBrains.length > 0
      ? backupBrains[0]
      : 'not configured — add GEMINI_API_KEY in hosting env vars';
  return {
    workspace_brain: 'zai (built-in, free)',
    live_brain: liveBrain,
    gemini_key_present: hasGemini,
    backup_brains_connected: backupBrains,
  };
}

// ────────────────────────────────────────────────────────────
// Public entry point: chat completion with automatic fallback
// ────────────────────────────────────────────────────────────

export async function llmChatComplete(messages: LlmMessage[]): Promise<string> {
  const errors: string[] = [];

  // Build the provider chain in priority order. Every provider is free.
  type Attempt = { label: string; run: () => Promise<string> };
  const attempts: Attempt[] = [];

  if (!IS_VERCEL) attempts.push({ label: 'zai', run: () => zaiChatComplete(messages) });
  if (geminiApiKey()) attempts.push({ label: 'gemini', run: () => geminiChatComplete(messages) });
  for (const [id, p] of Object.entries(OA_PROVIDERS)) {
    if (oaProviderKey(p)) attempts.push({ label: id, run: () => oaChatComplete(id, messages) });
  }
  if (IS_VERCEL && !geminiApiKey()) {
    // Live site with no brain configured yet — one last Z.ai attempt, then a
    // clear, actionable error instead of silent failure.
    attempts.push({ label: 'zai', run: () => zaiChatComplete(messages) });
  }

  for (const attempt of attempts) {
    try {
      const reply = await attempt.run();
      if (reply) return reply;
      errors.push(`${attempt.label}: empty reply`);
    } catch (e) {
      errors.push(`${attempt.label}: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
  }

  if (attempts.length === 0) {
    throw new Error('no AI brain configured — add GEMINI_API_KEY (free: aistudio.google.com/apikey)');
  }
  throw new Error(`all AI brains failed -> ${errors.join(' | ')}`);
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
