/**
 * StayEg Free AI Tools Catalog — curated by Nova (Free AI Tools Explorer).
 *
 * CLIENT-SAFE module: rendered in the AI Team Hub UI and also served to the
 * Nova agent through the free_tools_catalog tool in the chat API.
 *
 * Honesty rule: every entry lists what is actually free and its known limits.
 * Free tiers change often — the UI and the agent both tell users to verify
 * limits on the official site.
 */

export interface FreeTool {
  name: string;
  category: string;
  what: string;
  freeFor: string;
  url: string;
}

export const FREE_TOOLS: FreeTool[] = [
  // AI chat & assistants
  { name: 'ChatGPT (Free)', category: 'AI Chat', what: 'General AI assistant for drafting, code help, explanations', freeFor: 'Free tier with usage limits; GPT mini models', url: 'https://chat.openai.com' },
  { name: 'Google Gemini', category: 'AI Chat', what: 'AI assistant with strong multilingual support (great for Hindi/Telugu/Kannada)', freeFor: 'Free tier at gemini.google.com; AI Studio has a free API tier', url: 'https://gemini.google.com' },
  { name: 'Claude (Free)', category: 'AI Chat', what: 'Long-context assistant, excellent for docs and careful analysis', freeFor: 'Free tier with daily message limits', url: 'https://claude.ai' },
  { name: 'Perplexity', category: 'AI Chat', what: 'AI search engine with citations — fast market research', freeFor: 'Unlimited basic searches on free tier', url: 'https://perplexity.ai' },
  { name: 'StayEg Built-in AI (z-ai SDK)', category: 'AI Chat', what: 'LLM, image generation, web search, TTS/ASR already wired into StayEg backend', freeFor: 'Fully free for this project — no external key needed', url: 'https://stayeg.in' },

  // Developer tools
  { name: 'GitHub', category: 'Developer', what: 'Code hosting, actions CI, issues — StayEg repo lives here', freeFor: 'Unlimited private/public repos on free plan', url: 'https://github.com' },
  { name: 'Supabase', category: 'Developer', what: 'Postgres database, auth, REST API — StayEg production DB', freeFor: 'Free tier: 500MB DB, 2 projects, pauses after inactivity', url: 'https://supabase.com' },
  { name: 'Vercel', category: 'Developer', what: 'Hosting for Next.js apps with preview deploys', freeFor: 'Hobby plan free for non-commercial; commercial needs Pro', url: 'https://vercel.com' },
  { name: 'Ollama', category: 'Developer', what: 'Run open-source LLMs (Llama, Mistral) locally on your laptop', freeFor: '100% free, self-hosted, works offline', url: 'https://ollama.com' },
  { name: 'Groq Cloud', category: 'Developer', what: 'Extremely fast LLM inference API', freeFor: 'Free tier with rate limits', url: 'https://groq.com' },
  { name: 'Hugging Face', category: 'Developer', what: 'Open-source models, datasets, free hosted demos (Spaces)', freeFor: 'Free tier for models and Spaces with limits', url: 'https://huggingface.co' },

  // Design & content
  { name: 'Canva', category: 'Design', what: 'Social posters, banners, presentations with templates', freeFor: 'Free plan; some assets watermarked or Pro-only', url: 'https://canva.com' },
  { name: 'Unsplash', category: 'Design', what: 'High-quality free stock photos (PG rooms, Bangalore city)', freeFor: 'Free commercial use under Unsplash license', url: 'https://unsplash.com' },
  { name: 'Pexels', category: 'Design', what: 'Free stock photos and videos', freeFor: 'Free commercial use under Pexels license', url: 'https://pexels.com' },
  { name: 'CapCut', category: 'Design', what: 'Fast video editing for reels and promo clips', freeFor: 'Free desktop/mobile editing; Pro features paid', url: 'https://capcut.com' },
  { name: 'ElevenLabs (Free tier)', category: 'Design', what: 'AI voiceovers for promo videos', freeFor: 'Free monthly character quota', url: 'https://elevenlabs.io' },

  // Productivity & project management
  { name: 'Notion', category: 'Productivity', what: 'Docs, wikis, SOPs, product roadmap', freeFor: 'Free personal plan; small teams limited', url: 'https://notion.so' },
  { name: 'Trello', category: 'Productivity', what: 'Kanban boards for task tracking', freeFor: 'Free boards with unlimited cards', url: 'https://trello.com' },
  { name: 'Google Sheets', category: 'Productivity', what: 'Trackers, rent ledgers, growth metrics', freeFor: 'Free with Google account', url: 'https://sheets.google.com' },
  { name: 'Calendly (Free)', category: 'Productivity', what: 'Schedule owner calls without back-and-forth', freeFor: '1 event type free', url: 'https://calendly.com' },
  { name: 'n8n (self-hosted)', category: 'Productivity', what: 'Workflow automation connecting APIs (alternative to Zapier)', freeFor: '100% free self-hosted (Community edition)', url: 'https://n8n.io' },

  // Communication & support
  { name: 'Telegram Bot API', category: 'Communication', what: 'Free bots — StayEg AI Team is reachable on Telegram via our bridge', freeFor: 'Completely free, unlimited bots', url: 'https://core.telegram.org/bots/api' },
  { name: 'WhatsApp Cloud API', category: 'Communication', what: 'Send order/rent/complaint updates to tenants and owners', freeFor: 'Service conversations free within 24h window; template conversations charged', url: 'https://business.whatsapp.com' },
  { name: 'Tawk.to', category: 'Communication', what: 'Website live chat widget with mobile apps', freeFor: 'Free forever chat widget', url: 'https://tawk.to' },
  { name: 'Resend (Free tier)', category: 'Communication', what: 'Transactional email API for receipts and OTP emails', freeFor: '3,000 emails/month free (needs domain verification)', url: 'https://resend.com' },

  // Analytics
  { name: 'Google Analytics 4', category: 'Analytics', what: 'Traffic and funnel analytics for stayeg.in', freeFor: 'Free', url: 'https://analytics.google.com' },
  { name: 'PostHog (Free tier)', category: 'Analytics', what: 'Product analytics, session replay, feature flags', freeFor: 'Free tier: 1M events/month', url: 'https://posthog.com' },
  { name: 'Google Search Console', category: 'Analytics', what: 'Search rankings, indexing, SEO health for stayeg.in', freeFor: 'Free', url: 'https://search.google.com/search-console' },
];

export const FREE_TOOL_CATEGORIES = Array.from(new Set(FREE_TOOLS.map((t) => t.category)));

/** Compact text form for Nova's tool result (keeps tokens low). */
export function freeToolsCatalogText(): string {
  const groups = new Map<string, string[]>();
  for (const t of FREE_TOOLS) {
    if (!groups.has(t.category)) groups.set(t.category, []);
    groups.get(t.category)!.push(`${t.name} — ${t.what} (free: ${t.freeFor})`);
  }
  const lines: string[] = [];
  for (const [cat, items] of groups) {
    lines.push(`${cat}:`);
    for (const i of items) lines.push(`  - ${i}`);
  }
  lines.push('Always add: "verify current free limits on the official site, tiers change".');
  return lines.join('\n');
}
