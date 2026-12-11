import type { BlogPostData } from '../types';

/**
 * TENANTS — the escalation playbook. The "when systems fail" companion to
 * tenant rights content: receipts, deadlines, joint pressure, rent-authority
 * and consumer-commission routes. Targets "pg complaint bangalore", "pg
 * deposit refund", "tenant help karnataka", "how to complain against pg".
 */
export const tenantEscalationPlaybookBangalore2026: BlogPostData = {
  slug: 'tenant-escalation-playbook-bangalore-2026',
  title: 'When Your PG Ignores You: The Tenant Escalation Playbook That Gets Things Fixed',
  seoTitle: 'PG Problems? The Tenant Escalation Playbook 2026',
  metaDescription:
    "Broken geyser 3 weeks, deposit 'processing' 3 months. When your PG stops listening, this escalation ladder works: receipts, deadlines, authorities.",
  excerpt:
    'Every Bangalore tenant knows the sequence: the complaint, the nod, the "kal pakka bhaiya", the week, the silence. Broken geysers in winter. Deposit refunds in "processing" forever. Rent receipts that never arrive. The problem is not that PGs never fix things — it is that most tenants escalate emotionally instead of strategically. This playbook is the strategy: the four-rung ladder from polite record-keeping to legal pressure, the exact phrases that work, the mistakes that weaken your case, and how StayEg\'s complaint SLA turns the ladder into a checkbox.',
  category: 'Tenants',
  tags: ['tenant rights', 'complaints', 'deposit refund', 'escalation', 'Bangalore', 'SLA'],
  keywords: [
    'pg complaint bangalore',
    'how to complain against pg owner',
    'pg deposit refund india',
    'tenant help karnataka',
    'pg problems solutions',
    'tenant escalation letter',
  ],
  readMinutes: 12,
  publishedAt: '2026-12-14',
  updatedAt: '2026-12-14',
  accent: 'violet',
  icon: 'clipboard-check',
  blocks: [
    {
      kind: 'image',
      src: 'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/038bc2f7e1b0.jpg',
      alt: 'Person writing a complaint letter with documents and a pen on a desk',
      caption: 'Anger is free. Documentation is what gets your geyser fixed and your deposit back.',
      credit: 'Stock image',
    },
    {
      kind: 'lead',
      text:
        'It starts small. The geyser dies on a December morning. You mention it at breakfast; the caretaker nods. Two days later you mention it again; "part is coming, sir". Day ten, you are boiling water in a bucket and typing furiously in the residents\' WhatsApp group, where your message sits between a Good Morning gif and someone\'s lost charger. Day twenty, you are furious, and the owner is not returning calls, and somewhere in the back of your mind a quieter fear: what happens to my deposit with this man? Here is the uncomfortable truth nobody tells you: in the informal PG market, being right counts for nothing. Having receipts, dates, and a paper trail counts for everything. Tenants do not lose because their complaints are invalid — they lose because their complaints are unverifiable. This playbook converts every complaint into a document, every document into leverage, and leverage into results — rung by rung, from the polite first message to the authorities who can actually compel a refund.',
    },
    { kind: 'h2', text: 'The golden rule: every problem becomes a document' },
    {
      kind: 'p',
      text:
        'Before the ladder, one rule that makes every rung stronger. From the day you move in, convert every significant interaction into a record: pay rent digitally (never cash — a UPI reference is a receipt that exists whether or not anyone writes one), ask for rent receipts monthly and file them, keep the move-in photos (rooms, meter readings, existing damage) with timestamps, and put every complaint in writing — not because a WhatsApp message is legally magical, but because a dated, specific message that went unanswered is the first exhibit in every rung that follows. The tenant with a folder wins; the tenant with a memory loses. This costs you four minutes a month and decides every dispute you will ever have.',
    },
    { kind: 'h2', text: 'The four-rung escalation ladder' },
    {
      kind: 'steps',
      title: 'Calm, dated, and impossible to ignore',
      steps: [
        {
          title: 'Rung 1 — The dated, specific written complaint',
          text: 'Not "geyser not working since long, please look" — instead: "Geyser in room 204 has not worked since 8 Dec. Reported to caretaker on 8 and 10 Dec. Requesting repair by 12 Dec." Send it on a channel the owner actually reads, and keep a copy. A deadline in the first message changes everything: now silence is a decision, not an oversight.',
        },
        {
          title: 'Rung 2 — The joint note with teeth',
          text: 'If Rung 1 stalls in 3-5 days, escalate as residents, not a tenant. Three residents signing one note about the same issue (food quality, water, security) is management pressure no caretaker can absorb quietly. Deliver it physically, get an acknowledgment of receipt if possible, and attach Rung 1\'s unanswered messages. Two exhibits, one conclusion: reported, ignored.',
        },
        {
          title: 'Rung 3 — The platform ticket (the modern rung)',
          text: 'On StayEg, Rung 1 is structural: complaints are tickets with SLA deadlines the owner must answer, visible in the app — the "kal dekhenge" dodge dies here. If you booked through StayEg, this rung is automatic; if you did not, this rung is why booking through a platform is the single best escalation decision you will ever make: records exist before disputes start, not after.',
        },
        {
          title: 'Rung 4 — The formal letters (rent authority / consumer forum)',
          text: 'For the big ones — deposit refusal, illegal eviction, safety violations — paper pressure becomes legal pressure. Karnataka\'s rent framework gives tenants formal recourse through rent authorities, and deposit disputes can reach consumer commissions; the national Consumer Helpline (1915 / consumerhelpline.gov.in) is the free front door. Your folder from Rungs 1-3 is now the case file. Most owners settle the week a formal reference appears — not because they fear courts, but because they fear records.',
        },
      ],
    },
    {
      kind: 'callout',
      variant: 'warning',
      title: 'The three mistakes that weaken every case',
      text: '1) Paying rent in cash — your leverage lives in payment trails. 2) Complaining only verbally — "I told him many times" proves nothing; "I messaged on these dates" proves everything. 3) Withholding rent impulsively — unless you have advice and a paper trail, this converts you from creditor to violator in the owner\'s story. Escalate upward, never sideways into sloppy retaliation.',
    },
    { kind: 'h2', text: 'Case files: the ladder in action' },
    {
      kind: 'table',
      title: 'Three classic disputes, rung by rung',
      head: ['Dispute', 'Ladder path', 'Typical resolution'],
      rows: [
        ['Geyser dead 3 weeks', 'Dated complaint (R1) → joint note with 2 roommates (R2) → platform ticket with SLA (R3)', 'Fixed within SLA window; owner reputation now includes repair speed'],
        ['Deposit "in processing" 3 months', 'Exit photos + digital rent receipts + written refund request with 15-day deadline (R1) → formal letter citing Karnataka rent framework (R4)', 'Most refunds arrive within days of a formal letter; consumer commission route for the stubborn'],
        ['Surprise rent hike mid-stay', 'Check agreement terms → written objection citing signed terms (R1) → platform records the exchange (R3) → choice: negotiate or exit with clean record', 'Hikes limited to agreed terms; your documented good-tenant history helps you relocate on your timeline'],
      ],
    },
    { kind: 'h2', text: 'Why platforms end the ladder race' },
    {
      kind: 'p',
      text:
        'Notice what the whole playbook is really about: manufacturing the records the informal market refuses to keep. Every rung — dated messages, joint notes, formal letters — is you building, by hand, the infrastructure that a platform builds automatically. On StayEg, the booking exists before the dispute; rent receipts generate monthly; complaints become tickets with SLA deadlines; the owner\'s response history lives on their record, which they guard because it decides future bookings. Tenants on StayEg still complain — of course they do — but their complaints start at Rung 3 with a folder already assembled. That is the quiet difference between shouting into a WhatsApp group and pressing a button that starts a clock. The market becomes fair the moment it becomes legible — and legibility is exactly what platforms are.',
    },
    {
      kind: 'quote',
      text: 'Be polite. Be specific. Be documented. In that order, you rarely need to be loud.',
      attribution: 'StayEg tenant playbook',
    },
    {
      kind: 'cta',
      title: 'Complaints with deadlines, not dead ends',
      text: 'Book stays where complaints become SLA-tracked tickets and every rent payment builds your record. Structure is the best tenant protection ever shipped.',
      target: 'explore',
      label: 'Book on StayEg',
    },
  ],
  faqs: [
    {
      q: 'How do I complain against a PG owner in Bangalore?',
      a: 'In writing, with dates: a specific complaint with a deadline (message or email), escalated to a joint residents\' note if ignored in 3-5 days, then a formal ticket if you booked via a platform like StayEg (complaints carry SLA deadlines), and finally formal recourse — Karnataka rent authorities or the Consumer Helpline (1915) for deposit and legal disputes. Keep every rent receipt and response.',
    },
    {
      q: 'How do I get my PG deposit back?',
      a: 'Documented tenants get deposits. Before exit: take timestamped photos, settle dues digitally, and send a written refund request with a 15-day deadline citing your clean payment record. If ignored, a formal letter referencing Karnataka\'s rent framework and consumer-commission recourse usually settles it. Cash rent and verbal promises are what make refunds "disappear".',
    },
    {
      q: 'Is it legal for a PG to refuse repairs?',
      a: 'A PG that provides amenities as part of its terms must maintain them; refusing repairs on basics like water, electricity or safety falls below the terms most agreements state and can justify formal complaints. The practical route is the escalation ladder — dated complaints, joint pressure, platform SLA, then formal channels.',
    },
    {
      q: 'Can I withhold rent if my PG is not fixing problems?',
      a: 'Rarely advisable without a paper trail: withholding converts you into the breaching party in the owner\'s narrative. Prefer escalation: documented complaints, joint notes, platform tickets with SLA, then formal letters. If you do adjust rent, do it in writing as a conditional offer, never silently.',
    },
  ],
  internalLinks: [
    { slug: 'tenant-rights-rental-guidelines-india', anchorText: 'tenant rights and rental guidelines in India' },
    { slug: 'karnataka-rent-act-2025-deposit-truth', anchorText: 'the Karnataka Rent Act 2025 deposit truth' },
    { slug: 'digital-rent-receipts-invoices-guide', anchorText: 'why digital rent receipts matter' },
    { slug: 'tenant-voices-maintenance-community', anchorText: 'real tenant stories on maintenance and community' },
  ],
  externalLinks: [
    {
      label: 'National Consumer Helpline, Government of India',
      url: 'https://consumerhelpline.gov.in/',
      description: 'The free front door for consumer grievances — including rental deposit disputes — via 1915 or online.',
    },
    {
      label: 'Karnataka Act No. 07 of 2026 — official Gazette amendment (Department of Parliamentary Affairs)',
      url: 'https://dpal.karnataka.gov.in/uploads/media_to_upload1769769041.pdf',
      description: 'The authoritative text of Karnataka\'s rent amendment — read the law, not the reels.',
    },
    {
      label: 'r/LegalAdviceIndia — Bad hostel food, how to take action against it?',
      url: 'https://www.reddit.com/r/LegalAdviceIndia/comments/1wwrzrx/bad_hostel_food_how_to_take_action_against_it/',
      description: 'A worked example of residents building the documentation ladder for a formal complaint.',
    },
  ],
};
