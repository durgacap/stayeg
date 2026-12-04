import type { BlogPostData } from '../types';

/**
 * TENANT VOICES — what finding and booking a PG in Bangalore really costs.
 * Founder field notes from tenants. First names only, no identifying
 * details. Founder voice + StayEg research.
 */
export const tenantVoicesBookingNightmare: BlogPostData = {
  slug: 'tenant-voices-the-real-cost-of-finding-a-pg',
  title: 'Tenant Voices: Brokerage, Fake Photos and the Deposit That Never Came Back',
  seoTitle: 'Tenants on Finding a PG in Bangalore: Real Stories | StayEg',
  metaDescription:
    'Tenants in Bengaluru on brokerage charged despite no-brokerage boards, listings that never matched reality, deposits withheld and weekend house-hunting marathons. Founder field notes.',
  excerpt:
    'From StayEg founder field notes: the real cost of finding a PG in Bengaluru — brokerage nobody warns you about, photos from a different building, advance payments made online for rooms that were already taken, and the Sunday you spent visiting nine PGs. And what booking through a zero-brokerage platform changes.',
  category: 'Tenants',
  tags: ['tenant stories', 'PG booking', 'brokerage', 'testimonials', 'StayEg research'],
  keywords: [
    'PG brokerage Bangalore',
    'PG booking problems',
    'fake PG photos',
    'security deposit not returned PG',
    'zero brokerage PG booking',
    'how to find PG in Bangalore',
    'StayEg booking',
    'PG search tips',
  ],
  readMinutes: 11,
  publishedAt: '2026-12-04',
  updatedAt: '2026-12-04',
  accent: 'teal',
  icon: 'compass',
  blocks: [
    {
      kind: 'lead',
      text:
        'Before StayEg existed as anything more than frustration, I asked tenants a simple question: "what did it actually cost you to find your current PG?" Not the rent — everyone knows the rent. The cost before the rent. The answers became this post. A first visit fee disguised as a "viewing". A platform subscription nobody mentioned until the third call. An advance transferred online for a bed that, it turned out, had been promised to someone else an hour earlier. These are tenant voices from Bengaluru, first names only, exactly as they were shared with me.',
    },
    {
      kind: 'quote',
      text: 'StayEg founder field notes · Bengaluru. Tenant stories are shared with first names only and without identifying details, at their request.',
      attribution: 'StayEg Research, December 2026',
    },
    { kind: 'h2', text: 'Ananya, new to the city — "The photos had a garden. My room faced a ventilation shaft."' },
    {
      kind: 'p',
      text:
        'Ananya moved to Bengaluru for her first job with two suitcases and a listing she had saved from a classifieds app. The photos showed a bright corner room, a window with plants, a common area with a sofa she now describes as "set dressing". The room she was shown on arrival was interior, windowless and smelled of fresh paint applied over damp. When she pointed at the photos, the person showing her around said the line every new tenant in this city has heard: "that photo is old, madam, but the rent is the same." She took the room anyway — her joining date was two days away, and landlords in her budget bracket do not hold beds for doubts.',
    },
    {
      kind: 'p',
      text:
        'The deeper cost was trust. Ananya told me she now assumes every listing is a rumour until she stands inside the room. That assumption is expensive: it forces physical visits for everything, it extends the vulnerable in-between period where people stay in paying-guest arrangements they dislike, and it makes the good, honest PGs — and they exist, many of them — indistinguishable from the careless ones. Honest owners lose to dishonest photos. Tenants lose either way.',
    },
    {
      kind: 'quote',
      text: 'I stopped trusting photos. That is the saddest sentence I can say about finding a home in this city.',
      attribution: 'Ananya, tenant, Bengaluru (first name shared at her request)',
    },
    { kind: 'h2', text: 'Karthik, transferred from Pune — "The board said no brokerage. The man at the gate disagreed."' },
    {
      kind: 'p',
      text:
        'Karthik\'s story is the brokerage shell game. Every PG he shortlisted said "no brokerage" somewhere — on the board, on the listing, in the WhatsApp description. What he discovered, bed by bed, is that "no brokerage" frequently means "no brokerage from the owner", while a person who "helped you find the place" materialises at the visit and quotes what he called a "service charge" — commonly one month\'s rent in the cases Karthik heard about, sometimes disguised as a "documentation fee" or "room holding charge". Refuse to pay, and the bed that was "available this morning" becomes suddenly unavailable.',
    },
    {
      kind: 'p',
      text:
        'By the end of his search Karthik had paid more in viewings, autos and one non-refundable "holding" amount than two weeks of his rent. He asked me the question that StayEg is built to answer: "Why is the tenant always the one paying for the search? The owner wants the tenant. The tenant wants the bed. Who decided a third person should invoice both of us?"',
    },
    {
      kind: 'infographic',
      title: 'The pre-rent costs tenants described to us',
      caption: 'What "finding a PG" cost before the first month\'s rent, from Bengaluru field notes',
      variant: 1,
      stats: [
        { value: '1 month', label: 'Rent quoted as brokerage in worst cases', note: 'Despite "no brokerage" boards' },
        { value: '9 PGs', label: 'PGs one tenant visited in a single Sunday', note: 'Autos, heat, disappointment, repeat' },
        { value: '₹5–10k', label: 'Advance amounts transferred online unseen', note: 'Some for beds already promised elsewhere' },
        { value: '2 weeks', label: 'Extra days spent distrusting every listing', note: 'The trust gap is the real bill' },
        { value: '0', label: 'Refunds for "holding" amounts when the bed vanished', note: 'No receipt, no recourse' },
        { value: '₹0', label: 'Brokerage and booking fee on StayEg', note: 'Owners list free; tenants book free' },
      ],
    },
    { kind: 'h2', text: 'Meghana, student — "I paid the advance online. The bed went to someone else."' },
    {
      kind: 'p',
      text:
        'Meghana\'s story is the one that changed how I think about booking. Coming from another city, she could not visit — so she transferred an advance online against photos and a phone call, for a bed near her college. When she arrived, the bed had been given to a walk-in who paid the same day, in cash. Her advance, she was told, would "be adjusted against another room" — a room she did not want. There was no receipt for the advance, no booking record, nothing but a WhatsApp chat with a number that stopped replying. She took the unwanted room. She had no alternative and no proof.',
    },
    {
      kind: 'p',
      text:
        'Everything Meghana experienced wrong is structural, not personal: an advance paid without a booking record, a bed sold twice because availability lived in one owner\'s head, a "refund policy" that existed only as a verbal assurance. This is why StayEg\'s booking flow is a flow — real listings with real beds, booking through the platform, a record on both sides, and a payment history a family member can verify from home. The trust Meghana lost in one weekend is exactly what a system is supposed to prevent.',
    },
    { kind: 'h2', text: 'What tenants told us a booking platform must actually do' },
    {
      kind: 'list',
      title: 'The tenant wishlist, from the field notes',
      items: [
        'Photos of the actual property — rooms, bathrooms, kitchen — with an honest note on what is shared vs private.',
        'Rent, deposit and rules written on the listing before any visit, so Sunday trips stop being ambushes.',
        'Zero brokerage, in the real sense: no "service charge" materialising at the gate, from anyone, for either side.',
        'A booking record: what was reserved, against which bed, with what payment — visible to both tenant and owner.',
        'Reviews from real residents, so honest PGs finally outrank photogenic ones.',
      ],
    },
    {
      kind: 'p',
      text:
        'None of that is exotic technology. It is table stakes that the informal market has never had a reason to build — because the brokerage model profits from the trust gap. A tenant who trusts listings books remotely. A tenant who trusts nothing must be walked, shown, "held" and charged. StayEg\'s incentive is the opposite: tenants book free, owners list free, and both sides see the same truthful listing. The platform earns its existence by removing the middle of the story where Karthik and Meghana were standing.',
    },
    {
      kind: 'checklist',
      title: 'Before you pay any advance for a PG, check these',
      items: [
        'Does the listing show photos of the actual rooms and bathrooms — not just the lobby and one styled corner?',
        'Is the deposit amount, refund condition and notice period written on the listing itself?',
        'Do you have a booking record — not a chat promise — for the bed you are paying against?',
        'Has anyone asked you for a "holding", "documentation" or "service" fee at any point? Walk away.',
        'Can you see reviews or feedback from people who have actually lived there?',
        'Does the rent you were told match the rent written down? If it only exists as speech, it does not exist.',
      ],
    },
    {
      kind: 'callout',
      variant: 'info',
      title: 'For families booking from home',
      text:
        'Parents arranging a PG for a son or daughter in another city are the most targeted by the trust gap. A listing with real photos, written rent and rules, reviews from residents, and a booking record you can check from home is the closest thing to visiting yourself. That is what the directory and booking flow on StayEg were designed to be.',
    },
    {
      kind: 'p',
      text:
        'Ananya eventually found a house she likes — through a senior colleague\'s recommendation, the offline version of a trusted listing. Karthik\'s new PG came from a direct conversation with an owner who had nothing to hide. Meghana, this term, is booking through the platform — real beds, written rules, zero brokerage. Their stories have the same ending for the same reason: the moment the listing became honest, the intermediaries became unnecessary.',
    },
    {
      kind: 'cta',
      title: 'Search free. Book free. Pay the PG, not the middle.',
      text: 'Browse real Bengaluru PGs with honest listings, zero brokerage and free booking — and keep your advance attached to a real bed.',
      target: 'explore',
      label: 'Explore PGs, Zero Brokerage',
    },
  ],
  faqs: [
    {
      q: 'Do PGs in Bangalore charge brokerage even when they say no brokerage?',
      a: 'Tenants in StayEg field research described a common pattern: the owner charges no brokerage, but an intermediary appears at the visit quoting a "service charge" or "documentation fee" — often up to a month\'s rent. Booking through a genuinely zero-brokerage platform removes that layer entirely.',
    },
    {
      q: 'How do I verify PG photos are real?',
      a: 'Look for listings with multiple photos of actual rooms, bathrooms and the kitchen rather than a single styled shot, and read reviews from residents. On StayEg, owners claim their own properties and list with real details, and reviews come from people who lived there — making honest listings distinguishable from photogenic ones.',
    },
    {
      q: 'What should I check before paying an advance for a PG from another city?',
      a: 'Never pay against a chat promise. Insist on a booking record that names the bed, the rent, the deposit and the refund condition, with a receipt for any payment. Platforms with a real booking flow — like StayEg — create that record on both sides, which is what protects you when you cannot visit.',
    },
    {
      q: 'Why do PG owners and tenants both pay intermediaries?',
      a: 'Because the informal market profits from the trust gap: a tenant who cannot trust listings must be physically "managed" through the search, and that management is what gets invoiced. When listings are honest and booking is structured and free — as on StayEg — the intermediary layer becomes unnecessary.',
    },
    {
      q: 'What is a "room holding charge" and should I pay it?',
      a: 'It is a fee demanded to "hold" a bed, usually cash or a quick transfer, with no booking record and often no receipt. Tenants reported beds still going to someone else after paying it. A structured booking with a platform record is the safer alternative; an unverifiable holding fee to an untraceable number is not.',
    },
  ],
  internalLinks: [
    { slug: 'zero-brokerage-pg-search', anchorText: 'how zero-brokerage PG search works' },
    { slug: 'how-to-choose-right-pg-checklist', anchorText: 'how to choose the right PG — checklist' },
    { slug: 'move-in-checklist-first-time-pg', anchorText: 'move-in checklist for first-time PG tenants' },
    { slug: 'tenant-voices-when-your-pg-doesnt-listen', anchorText: 'tenant voices: when your PG does not listen' },
    { slug: 'pg-living-guide-bangalore-2026', anchorText: 'the complete PG living guide for Bangalore 2026' },
  ],
  externalLinks: [
    {
      label: 'National Consumer Helpline, Government of India',
      url: 'https://consumerhelpline.gov.in/',
      description: 'Official grievance channel for advance-payment and fee disputes that cannot be resolved politely.',
    },
    {
      label: 'Karnataka Stamps & Registration (Kaveri Online)',
      url: 'https://kaverionline.karnataka.gov.in/',
      description: 'The official Karnataka registration portal — relevant for rent agreement registration and stamp duty.',
    },
    {
      label: 'Ministry of Housing and Urban Affairs, Government of India',
      url: 'https://mohua.gov.in/',
      description: 'Central ministry behind the Model Tenancy framework that guides deposit and notice norms.',
    },
  ],
};
