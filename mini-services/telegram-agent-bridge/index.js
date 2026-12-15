/**
 * StayEg AI Team — Telegram Bridge (zero-cost mini-service).
 *
 * Connects the free Telegram Bot API to the StayEg AI Agent Team so the
 * founder, PG owners and tenants can chat with the team 24/7 from Telegram.
 *
 *  - Long-polls api.telegram.org (no webhook, no server cost)
 *  - Per-chat memory: chosen agent + language + short history
 *  - Forwards messages to the Next.js AI Team chat API with the internal
 *    secret (ADMIN_SECRET) — all agent intelligence lives in the main app
 *  - Persists token + chat sessions in config.json next to this file
 *
 * Endpoints (protected by x-internal-key from config.json):
 *   GET  /status                      → { configured, botUsername, chats, lastError }
 *   POST /config  { token }           → set / replace the bot token (validates via getMe)
 *   POST /send    { chatId, text }    → send a message to a chat (used for tests)
 *
 * Telegram commands (for any user chatting with the bot):
 *   /start /help   — welcome + command list
 *   /agents        — list the AI team
 *   /agent <id>    — switch the agent for this chat (e.g. /agent support)
 *   /lang en|hi|te|kn|auto — reply language for this chat
 *   /tasks         — list the AI team task board
 *   /task <title>  — create a task (assigned to Captain Aarya)
 *   anything else  — talk to the current agent for this chat (default: support)
 */

import { readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';

const PORT = 3030;
const HERE = import.meta.dir;
const CONFIG_FILE = path.join(HERE, 'config.json');
const PROJECT_ROOT = path.resolve(HERE, '..', '..');
const NEXT_BASE = 'http://127.0.0.1:3000';

const TEAM = {
  captain: 'Captain Aarya — Chief of Staff & PM',
  cto: 'Vikram Rao — Virtual CTO',
  backend: 'Ravi Kumar — Senior Backend Engineer',
  devops: 'Imran Khan — Deployment & Uptime (reports to CTO)',
  apisupport: 'Devi Sri — API Support Engineer (reports to Ravi)',
  data: 'Meera Iyer — Data Scientist',
  devjunior: 'Divya — Junior Developer (Fresher)',
  qa: 'Arjun Patel — QA & Test Lead',
  automation: 'Tanvi Desai — Automation Test Engineer (reports to Arjun)',
  bughunter: 'Priya Sharma — Bug Hunter & UX Auditor',
  marketing: 'Ananya Menon — Growth Marketing Lead',
  seo: 'Gaurav Singh — SEO/AEO Specialist (reports to Ananya)',
  content: 'Sneha Rao — Content Writer (reports to Ananya)',
  sales: 'Karthik Suresh — Sales & Partnerships Lead',
  leadgen: 'Farhan Ali — Lead Research Analyst (reports to Karthik)',
  support: 'Kavya Reddy — Customer Support Lead',
  onboarding: 'Suresh Naidu — Owner Onboarding Specialist',
  intern: 'Rohit — Research & Content Intern',
  toolscout: 'Nova — Free AI Tools Explorer',
  hr: 'Lakshmi Prasad — HR & People Ops Lead',
};

const LANG_NAMES = { en: 'English', hi: 'Hindi', te: 'Telugu', kn: 'Kannada', auto: 'Auto (match user)' };

// ────────────────────────── state ──────────────────────────

const state = {
  config: { internalKey: '', token: '', botUsername: '', botId: '', chats: {} },
  offset: 0,
  lastPollAt: null,
  lastError: null,
  pollerStarted: false,
  adminSecret: '',
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function loadAdminSecret() {
  if (process.env.ADMIN_SECRET) return process.env.ADMIN_SECRET;
  try {
    const raw = await readFile(path.join(PROJECT_ROOT, '.env'), 'utf8');
    for (const line of raw.split('\n')) {
      const m = line.match(/^\s*ADMIN_SECRET\s*=\s*(.+)\s*$/);
      if (m) return m[1].trim();
    }
  } catch {
    // env file missing — bridge will answer that it is not linked
  }
  return '';
}

async function loadConfig() {
  try {
    await access(CONFIG_FILE);
    const raw = await readFile(CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    state.config = {
      internalKey: parsed.internalKey || '',
      token: parsed.token || '',
      botUsername: parsed.botUsername || '',
      botId: parsed.botId || '',
      chats: parsed.chats && typeof parsed.chats === 'object' ? parsed.chats : {},
    };
  } catch {
    state.config = { internalKey: '', token: '', botUsername: '', botId: '', chats: {} };
  }
  if (!state.config.internalKey) {
    state.config.internalKey = crypto.randomUUID();
    await saveConfig();
    console.log('[telegram-bridge] generated new internal key');
  }
}

async function saveConfig() {
  const { internalKey, token, botUsername, botId, chats } = state.config;
  await writeFile(CONFIG_FILE, JSON.stringify({ internalKey, token, botUsername, botId, chats }, null, 2));
}

function chatSession(chatId) {
  const key = String(chatId);
  if (!state.config.chats[key]) {
    state.config.chats[key] = { agentId: 'support', lang: 'auto', history: [] };
  }
  const c = state.config.chats[key];
  if (!Array.isArray(c.history)) c.history = [];
  return c;
}

// ────────────────────────── telegram api ──────────────────────────

async function tg(method, body) {
  const token = state.config.token;
  if (!token) throw new Error('bot token not configured');
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(40000),
  });
  return res.json();
}

async function sendText(chatId, text) {
  const clean = String(text || '');
  const chunks = [];
  for (let i = 0; i < clean.length; i += 3800) chunks.push(clean.slice(i, i + 3800));
  if (chunks.length === 0) chunks.push('(empty reply)');
  for (const part of chunks) {
    try {
      await tg('sendMessage', { chat_id: chatId, text: part, disable_web_page_preview: true });
    } catch (e) {
      state.lastError = `sendMessage: ${e.message}`;
      return false;
    }
  }
  return true;
}

// ────────────────────────── ai team calls ──────────────────────────

async function askTeam(chat, text) {
  const history = [...chat.history, { role: 'user', content: text }].slice(-14);
  try {
    const res = await fetch(`${NEXT_BASE}/api/ai-team/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-internal-secret': state.adminSecret },
      body: JSON.stringify({
        agentId: chat.agentId,
        messages: history,
        language: chat.lang,
        channel: 'telegram',
      }),
      signal: AbortSignal.timeout(120000),
    });
    const data = await res.json();
    if (data && data.success && data.reply) {
      chat.history = [...history, { role: 'assistant', content: String(data.reply).slice(0, 4000) }].slice(-14);
      await saveConfig();
      return data.reply;
    }
    return 'The AI team could not reply just now. Please try again in a moment.';
  } catch (e) {
    return `Could not reach the StayEg AI team backend (${e.message}). It may be restarting — try again shortly.`;
  }
}

async function listTasks() {
  try {
    const res = await fetch(`${NEXT_BASE}/api/ai-team/tasks`, {
      headers: { 'x-internal-secret': state.adminSecret },
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json();
    if (!data || !data.success) return 'Could not read the task board.';
    const tasks = (data.tasks || []).filter((t) => t.status !== 'DONE').slice(0, 15);
    if (tasks.length === 0) return 'Task board is clear — no open tasks. Assign me something new with /task <title>.';
    return 'OPEN TASKS\n' + tasks.map((t) => `- [${t.priority}] ${t.title} — ${t.assignee} (${t.status}${t.dueDate && t.dueDate !== 'none' ? `, due ${t.dueDate}` : ''})`).join('\n');
  } catch (e) {
    return `Task board unavailable: ${e.message}`;
  }
}

async function createTask(title) {
  try {
    const res = await fetch(`${NEXT_BASE}/api/ai-team/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-internal-secret': state.adminSecret },
      body: JSON.stringify({ title, assignee: 'captain', priority: 'MEDIUM', createdBy: 'telegram' }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json();
    if (data && data.success) return `Task created and assigned to Captain Aarya: "${data.task.title}". She will break it down and delegate.`;
    return `Could not create the task: ${(data && data.error) || 'unknown error'}`;
  } catch (e) {
    return `Task board unavailable: ${e.message}`;
  }
}

// ────────────────────────── message handling ──────────────────────────

function welcomeText() {
  return [
    'StayEg AI Team at your service — 20 expert agents, 24/7, free.',
    '',
    'Commands:',
    '/agents — meet the team',
    '/agent <id> — switch agent for this chat',
    '/lang en|hi|te|kn|auto — reply language',
    '/tasks — open tasks on the board',
    '/task <title> — add a task',
    '/status — bridge + platform health',
    '',
    'Or just type anything — you are currently talking to an AI teammate who speaks English, Hindi, Telugu and Kannada.',
  ].join('\n');
}

function agentsText() {
  const lines = Object.entries(TEAM).map(([id, label]) => `${id} — ${label}`);
  return ['THE STAYEG AI TEAM', '', ...lines, '', 'Switch with /agent <id>. Default for new chats: support.'].join('\n');
}

async function handleMessage(msg) {
  if (!msg || !msg.text) return;
  const chatId = msg.chat && msg.chat.id;
  if (chatId === undefined || chatId === null) return;
  const chat = chatSession(chatId);
  const text = String(msg.text).trim();
  const lower = text.toLowerCase();

  if (lower === '/start' || lower === '/help') {
    await sendText(chatId, welcomeText());
    return;
  }
  if (lower === '/agents') {
    await sendText(chatId, agentsText());
    return;
  }
  if (lower.startsWith('/agent')) {
    const id = text.split(/\s+/)[1] || '';
    if (TEAM[id]) {
      chat.agentId = id;
      chat.history = [];
      await saveConfig();
      await sendText(chatId, `Switched to ${TEAM[id]} for this chat. Go ahead — English, Hindi, Telugu or Kannada, your choice.`);
    } else {
      await sendText(chatId, `Unknown agent "${id}". Valid ids:\n${Object.keys(TEAM).join(', ')}\n\nTip: /agents shows full details.`);
    }
    return;
  }
  if (lower.startsWith('/lang')) {
    const code = (text.split(/\s+/)[1] || '').toLowerCase();
    if (LANG_NAMES[code]) {
      chat.lang = code;
      await saveConfig();
      await sendText(chatId, `Language for this chat: ${LANG_NAMES[code]}.`);
    } else {
      await sendText(chatId, `Usage: /lang en|hi|te|kn|auto`);
    }
    return;
  }
  if (lower === '/tasks') {
    await sendText(chatId, await listTasks());
    return;
  }
  if (lower.startsWith('/task ')) {
    const title = text.slice('/task '.length).trim();
    if (!title) {
      await sendText(chatId, 'Usage: /task <short title>');
    } else {
      await sendText(chatId, await createTask(title.slice(0, 200)));
    }
    return;
  }
  if (lower === '/status') {
    const who = `${TEAM[chat.agentId] || chat.agentId}`;
    await sendText(chatId, `Bridge: connected as @${state.config.botUsername || 'unknown'}\nYour agent: ${who}\nLanguage: ${LANG_NAMES[chat.lang] || chat.lang}\nLast poll: ${state.lastPollAt || 'starting...'}${state.lastError ? `\nLast error: ${state.lastError}` : ''}`);
    return;
  }

  const reply = await askTeam(chat, text);
  await sendText(chatId, reply);
}

// ────────────────────────── polling ──────────────────────────

async function pollLoop() {
  if (state.pollerStarted) return;
  state.pollerStarted = true;
  console.log('[telegram-bridge] poll loop started');
  while (true) {
    if (!state.config.token) {
      await sleep(3000);
      continue;
    }
    try {
      const res = await fetch(`https://api.telegram.org/bot${state.config.token}/getUpdates?timeout=25&offset=${state.offset}`, {
        signal: AbortSignal.timeout(35000),
      });
      const data = await res.json();
      if (data && data.ok) {
        state.lastPollAt = new Date().toISOString();
        state.lastError = null;
        for (const upd of data.result || []) {
          state.offset = Math.max(state.offset, (upd.update_id || 0) + 1);
          try {
            await handleMessage(upd.message || upd.edited_message);
          } catch (e) {
            console.error('[telegram-bridge] handler error:', e);
          }
        }
      } else {
        state.lastError = `getUpdates: ${(data && data.description) || 'unknown error'}`;
        if (data && /unauthorized|token/i.test(String(data.description || ''))) {
          state.lastError = 'Bot token rejected by Telegram — get a fresh one from @BotFather and set it again.';
          await sleep(15000);
        } else {
          await sleep(5000);
        }
      }
    } catch (e) {
      state.lastError = `poll: ${e.message}`;
      await sleep(5000);
    }
  }
}

// ────────────────────────── http server ──────────────────────────

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, x-internal-key',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    },
  });
}

function authorized(req) {
  return Boolean(state.config.internalKey) && req.headers.get('x-internal-key') === state.config.internalKey;
}

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const pathn = url.pathname.replace(/\/+$/, '') || '/';

    if (req.method === 'OPTIONS') return json({ ok: true });

    if (!authorized(req)) return json({ ok: false, error: 'unauthorized (missing x-internal-key)' }, 401);

    if (req.method === 'GET' && pathn === '/status') {
      return json({
        ok: true,
        configured: Boolean(state.config.token),
        botUsername: state.config.botUsername || null,
        chats: Object.keys(state.config.chats).length,
        lastPollAt: state.lastPollAt,
        lastError: state.lastError,
      });
    }

    if (req.method === 'POST' && pathn === '/config') {
      try {
        const body = await req.json();
        const token = String(body.token || '').trim();
        if (!/^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(token)) {
          return json({ ok: false, error: 'invalid token format (expected 123456789:ABCdef... from @BotFather)' }, 400);
        }
        // Validate with getMe before saving.
        const prev = state.config.token;
        state.config.token = token;
        const me = await tg('getMe');
        if (!me || !me.ok) {
          state.config.token = prev;
          return json({ ok: false, error: `Telegram rejected this token: ${(me && me.description) || 'unknown'}` }, 400);
        }
        state.config.botUsername = me.result.username || '';
        state.config.botId = String(me.result.id || '');
        await saveConfig();
        state.lastError = null;
        pollLoop();
        return json({ ok: true, botUsername: state.config.botUsername, botId: state.config.botId });
      } catch (e) {
        return json({ ok: false, error: e.message }, 400);
      }
    }

    if (req.method === 'POST' && pathn === '/send') {
      try {
        const body = await req.json();
        const okSend = await sendText(String(body.chatId || ''), String(body.text || ''));
        return okSend ? json({ ok: true }) : json({ ok: false, error: state.lastError || 'send failed' }, 502);
      } catch (e) {
        return json({ ok: false, error: e.message }, 400);
      }
    }

    return json({ ok: false, error: 'not found' }, 404);
  },
});

// ────────────────────────── boot ──────────────────────────

await loadConfig();
state.adminSecret = await loadAdminSecret();
console.log(`[telegram-bridge] listening on :${PORT} | token: ${state.config.token ? 'configured' : 'not set'} | adminSecret: ${state.adminSecret ? 'loaded' : 'MISSING'}`);
if (state.config.token) pollLoop();
else setInterval(() => { if (state.config.token) pollLoop(); }, 3000);
