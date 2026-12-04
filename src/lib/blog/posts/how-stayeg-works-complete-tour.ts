import type { BlogPostData } from '../types';

/**
 * BLOG-E / StayEg category — complete product tour.
 * Walks through authentication (OTP first, then User ID + password), the full
 * tenant journey (explore → detail → enquire → onboarding → My Stay, payments,
 * complaints, community) and the full owner journey (claim → verify →
 * dashboard → rooms/beds → tenants → rent → QR check-in).
 */
export const howStayegWorksCompleteTour: BlogPostData = {
  slug: 'how-stayeg-works-complete-tour',
  title: 'How StayEg Works: A Complete Tour for Tenants and PG Owners',
  seoTitle: 'How StayEg Works: Complete Tour for Tenants & Owners',
  metaDescription:
    'A step-by-step tour of StayEg: OTP sign-up, browsing 2,400+ Bangalore PGs, free enquiries, onboarding, My Stay, owner claiming, dashboards and QR check-in.',
  excerpt:
    'Everything StayEg does, in the order you will actually touch it: accounts and OTP verification, browsing, free enquiries, onboarding, My Stay, owner claiming, dashboards and QR check-in. Follow the tenant journey and the owner journey step by step, and learn where everything lives before you need it.',
  category: 'StayEg',
  tags: ['StayEg', 'product tour', 'how it works', 'PG owners', 'tenants', 'Bangalore'],
  keywords: [
    'how StayEg works',
    'StayEg app guide',
    'StayEg tenant tour',
    'StayEg owner dashboard',
    'StayEg OTP login',
    'StayEg QR check-in',
    'claim PG listing StayEg',
    'StayEg KYC verification',
  ],
  readMinutes: 13,
  publishedAt: '2026-11-30',
  updatedAt: '2026-12-03',
  accent: 'emerald',
  icon: 'compass',
  blocks: [
    {
      kind: 'lead',
      text:
        "New apps ask a lot of you before they show their value: sign up, verify, set up, configure — and only then do you find out whether the thing actually works. This tour is written in the opposite order of effort. It walks through StayEg exactly as you will experience it, whether you are a tenant hunting for a bed near your new office or an owner trying to fill one, and it explains every screen before you reach it. By the end, you will know where everything lives and what happens at every step.",
    },
    { kind: 'h2', text: 'The one idea behind every screen' },
    {
      kind: 'p',
      text:
        "StayEg has a single organising principle: put tenants and PG owners in a direct, recorded conversation and stay out of the way. Every feature in the app is a variation on that theme. Listings are real and browsable so tenants never need an agent; enquiries are free so contact costs nothing; records and receipts are digital so both sides argue with data instead of memory; and check-ins are QR-based so the first day of a stay produces a clean, shared record. When you wonder why something in the app exists, ask what middleman or paper trail it replaces — the answer is usually obvious.",
    },
    { kind: 'h2', text: 'Getting in: OTP first, then your User ID' },
    {
      kind: 'p',
      text:
        "Authentication on StayEg follows a pattern you have seen in banking and government apps, because it borrows the best part of them. The first time you create an account, you enter your phone number or email and receive a one-time password (OTP). Verifying that code proves the contact point is genuinely yours — it is the digital equivalent of showing up in person. Only after that verification do you create your User ID and password. This ordering matters: the platform knows who you are before you can enquire, claim, or onboard, which is what makes every later step trustworthy.",
    },
    {
      kind: 'steps',
      title: 'Creating your account, step by step',
      steps: [
        { title: 'Enter your contact point', text: 'Choose a phone number or an email address. This becomes the identity your enquiries, records and receipts attach to.' },
        { title: 'Receive and enter the OTP', text: 'A one-time code arrives by SMS or email. Enter it to prove the number or inbox is yours. Codes are short-lived, so complete this in one sitting.' },
        { title: 'Create your User ID', text: 'Pick the identifier you will use on the platform. This is the name owners and tenants will see in enquiries, records and receipts.' },
        { title: 'Set a password', text: 'Choose a password you do not use anywhere else. From this point, your account is complete and you are signed in.' },
        { title: 'Sign in next time your way', text: 'On every later visit, sign in with your password, or request a fresh OTP if you prefer. Both paths reach the same verified account.' },
      ],
    },
    {
      kind: 'callout',
      variant: 'info',
      title: 'Why verification comes first',
      text:
        "An OTP-verified contact point means an owner knows an enquiry came from a reachable person, and a tenant knows a response came from a real property. It removes the anonymous-lead problem that made broker-driven markets so noisy, before any listing conversation begins.",
    },
    {
      kind: 'p',
      text:
        "Signing in later is deliberately boring: password or OTP, whichever suits the moment. Forgot the password? The OTP path still reaches your account, because the verified contact point — not the password — is the root of identity. That is also why StayEg never asks you to re-verify unless something material changes, like a new phone number.",
    },
    {
      kind: 'list',
      items: [
        'Sending free enquiries to any listing in the Bangalore directory.',
        'Saving and comparing shortlists as you narrow your search.',
        'Completing KYC so onboarding never blocks a move-in.',
        'Using My Stay: rent schedule, payments, receipts and complaints.',
        'Taking part in the community feed for your property.',
        'For owners: claiming a listing, verifying with a claim ID and opening the dashboard.',
      ],
    },
    {
      kind: 'p',
      text:
        "Beyond sign-in, the deeper identity layer is KYC. Tenants complete KYC before onboarding into a property, and owners verify when claiming a listing. In India this typically means Aadhaar, the national identity system run by UIDAI, alongside whichever photo ID a property asks for. KYC turns both sides of every stay from anonymous usernames into accountable, verifiable people — which is precisely what shared housing has always needed and rarely had.",
    },
    { kind: 'h2', text: 'The tenant journey: from browsing to checked in' },
    { kind: 'h3', text: 'Step 1 — Explore the directory' },
    {
      kind: 'p',
      text:
        "Your first stop is the StayEg directory: more than 2,400 real PG listings across Bangalore, from Koramangala and HSR Layout to Whitefield, Electronic City and beyond. Filter by area, budget, gender policy, sharing type and amenities, and sort by what matters to you. Browsing is free, so shortlist generously — five properties, not one. Because every listing shows price, deposit and inclusions up front, you can rule places out on facts before you ever spend a phone call on them.",
    },
    { kind: 'h3', text: 'Step 2 — Read the listing detail page' },
    {
      kind: 'p',
      text:
        "Each listing page gathers what a visit would otherwise take three trips to learn: photos, rent and deposit, meal plan, house rules, amenities, location context and availability. StayEg labels what is owner-verified and what is directory-level information, so you know exactly what has been confirmed and what you should double-check on your visit. Treat the detail page as your pre-visit briefing: arrive with two or three specific questions instead of ten vague ones, and the visit itself becomes twice as useful.",
    },
    { kind: 'h3', text: 'Step 3 — Enquire free, talk to the owner' },
    {
      kind: 'p',
      text:
        "When a listing fits, send an enquiry — free, unlimited by packages or unlock fees. Your enquiry goes directly to the property, and the conversation that follows is between you and the owner. No agent joins, no commission accrues, nobody re-prices the room between your call and your visit. Ask about food, notice periods, visitor rules, deposit refunds and anything the detail page left unclear; the person answering is the person who decides.",
    },
    { kind: 'h3', text: 'Step 4 — Onboard and move in' },
    {
      kind: 'p',
      text:
        "Once you and the owner agree, onboarding moves into the app. You complete KYC, the owner reviews and approves your move-in, and the deposit and rent terms are recorded where both of you can see them. On day one, the QR check-in flow ties your profile, your room and your move-in date into a single record. From that moment, the stay exists in the system — with receipts, history and accountability attached — rather than in a register that lives in the owner's drawer.",
    },
    {
      kind: 'steps',
      title: 'Tenant onboarding, click by click',
      steps: [
        { title: 'Agree terms with the owner', text: 'Confirm rent, deposit, notice period and meal plan in your conversation. Everything you agree here is what the platform records.' },
        { title: 'Complete KYC', text: 'Submit your identity details in the app. Aadhaar is the most commonly used ID; have it handy to finish in minutes.' },
        { title: 'Owner approves the move-in', text: 'The owner reviews your request and approves it in their dashboard. Nothing proceeds without their explicit yes.' },
        { title: 'Pay deposit and first rent', text: 'Pay the owner directly. The payment is recorded against your stay so both sides hold the same numbers from day one.' },
        { title: 'QR check-in', text: 'Scan, confirm and you are in — your profile, room and date locked into one clean record.' },
      ],
    },
    { kind: 'h3', text: 'Step 5 — My Stay: your daily control panel' },
    {
      kind: 'p',
      text:
        "After check-in, the My Stay area becomes the part of the app you open most. It is the single place where your stay lives: your property and room, your rent schedule and payment history, your receipts, and the status of anything you have raised with the owner. Everything below hangs off this panel, so it is worth spending five minutes exploring it on your first evening rather than discovering it during your first problem.",
    },
    {
      kind: 'p',
      text:
        "Payments and records come first. Rent due dates are visible before they arrive, payments are recorded against your stay, and receipts are generated digitally — no more photographing pages of the owner's register or reconstructing six months of UPI transfers when you need proof of address. When you eventually move out, the same record is what makes a deposit conversation a five-minute formality instead of a fortnight of argument.",
    },
    {
      kind: 'p',
      text:
        "Issues and requests have a home too. A leaking tap, a geyser that quit, a mess concern — raise it in the app and it becomes a tracked item with a status the owner updates, rather than a message that evaporates in a WhatsApp thread. You can see what you raised, when, and where it stands, which quietly changes the tone of every such conversation.",
    },
    {
      kind: 'p',
      text:
        "One habit worth forming early: records matter most on the way out. When you eventually give notice and move on, the same panel that tracked your move-in now carries your payment history, your receipts and your complaint log — everything a fair deposit conversation needs. Tenants who keep their records clean from day one rarely argue in month twelve; the numbers speak first, and the owner usually just agrees with them.",
    },
    {
      kind: 'p',
      text:
        "The community feed rounds out daily life. PG living is social living, and the feed is where property-level updates and resident conversations happen — notices, shared decisions, the small logistics of a building full of people. It also gives you a feel for a property's culture before you join it, which no amenity list can convey.",
    },
    {
      kind: 'infographic',
      title: 'The tenant toolkit, at a glance',
      caption: 'What you get between first browse and final receipt',
      stats: [
        { value: '2,400+', label: 'Bangalore listings to explore free' },
        { value: '₹0', label: 'Enquiry cost — always free, no unlocks' },
        { value: 'Direct', label: 'Owner contact, no middleman' },
        { value: 'QR', label: 'Check-in on day one' },
        { value: 'Digital', label: 'Rent records and receipts' },
        { value: 'Tracked', label: 'Complaints with visible status' },
      ],
    },
    { kind: 'h2', text: 'The owner journey: from claim to full control' },
    {
      kind: 'p',
      text:
        "Owners usually arrive at StayEg from one of two doors. Some hear about the platform from a tenant who found their property in the directory; others come looking for a better way to manage what they already run. Both doors lead to the same place: claim your listing, verify you are the owner, and take the controls of everything tenants see and everything you need to run. Here is that path in order.",
    },
    { kind: 'h3', text: 'Step 1 — Claim your listing' },
    {
      kind: 'p',
      text:
        "Search the directory for your property. If it is already listed — and with 2,400-plus Bangalore PGs, many are — you do not create anything from scratch; you claim it. Claiming tells StayEg that you operate this property, and the platform responds by issuing you a claim ID: a reference number that ties your claim to a verification process. Once our team verifies your details, the listing becomes yours to edit, and impersonation becomes structurally impossible.",
    },
    {
      kind: 'steps',
      title: 'Claiming and verifying your property',
      steps: [
        { title: 'Find your property', text: 'Search the directory by name and area. Most Bangalore PGs already have a directory listing you can claim.' },
        { title: 'Submit your claim', text: 'Provide your ownership or operating details in the claim form. This is where the platform learns who actually runs the place.' },
        { title: 'Receive your claim ID', text: 'StayEg issues a claim ID referencing your request. Keep it handy — it anchors all verification communication.' },
        { title: 'Verification', text: 'Our team verifies your details against the claim. This protects you: nobody else can claim or edit your listing.' },
        { title: 'Dashboard unlocked', text: 'Once verified, your listing is under your control — price, photos, availability and amenities are yours to update in minutes.' },
      ],
    },
    { kind: 'h3', text: 'Step 2 — The dashboard' },
    {
      kind: 'p',
      text:
        "The owner dashboard is the room-by-room, bed-by-bed view of your business. Live occupancy shows which beds are filled, reserved and vacant; enquiry and move-in requests queue for your approval; and your listing edit controls sit one tap away. The design goal was simple: everything an owner used to track in notebooks, registers and memory should be visible in one screen, updated in real time, and impossible to lose.",
    },
    { kind: 'h3', text: 'Step 3 — Rooms, beds and tenants' },
    {
      kind: 'p',
      text:
        "Under rooms and beds, you structure the property the way it physically exists: rooms, sharing types, and individual beds that can be marked available, held or occupied. Tenant management builds on that structure — each tenant carries a profile with KYC status, their room and bed, their move-in record and their rent history. When someone gives notice, the bed flips back to available and the vacancy becomes visible to every tenant browsing the directory that same day.",
    },
    { kind: 'h3', text: 'Step 4 — Rent tracking and receipts' },
    {
      kind: 'p',
      text:
        "Rent tracking shows paid, pending and overdue at a glance, per tenant and per month, so collection stops being a monthly memory exercise. Digital receipts are generated against records both sides can see, which means the tenant never has to take your word for it and you never have to prove it from a paper register. Owners who have run PGs for years tend to describe this one feature in the same words: it ends the arithmetic arguments.",
    },
    {
      kind: 'p',
      text:
        "The rhythm of the tool matters as much as the features. Enquiries and move-in requests arrive where you will actually see them, rent statuses update as money moves, and anything needing your decision queues in one place instead of scattering across calls and messages. Most owners settle into a two-minute morning check — approvals, dues, anything new — and find that the property now runs on a rhythm rather than on interruptions.",
    },
    { kind: 'h3', text: 'Step 5 — QR check-in on move-in day' },
    {
      kind: 'p',
      text:
        "Move-in day is where the owner and tenant journeys meet. The tenant completes onboarding and KYC, you approve the move-in, and the QR check-in flow ties the person to the bed and the date in one record. It takes minutes, produces documentation both sides keep, and sets the tone for the whole stay: this is a managed, recorded, two-sided arrangement — not a verbal deal that starts bending by month two.",
    },
    {
      kind: 'steps',
      title: 'The QR check-in flow, end to end',
      steps: [
        { title: 'Move-in approved', text: 'You approve the incoming tenant in your dashboard after their KYC is complete and terms are confirmed.' },
        { title: 'QR generated', text: 'The check-in flow produces the QR step for the tenant. A QR code is simply a machine-readable link — no special hardware needed.' },
        { title: 'Tenant scans and confirms', text: 'The tenant completes the check-in step on arrival, confirming identity, room and date in the app.' },
        { title: 'You see it instantly', text: 'The record lands in your dashboard: who checked in, where, and when. Occupancy updates itself.' },
        { title: 'Stay begins on record', text: 'From the first night, rent schedules, receipts and the tenant history all hang off this record.' },
      ],
    },
    {
      kind: 'table',
      title: 'Where everything lives in the app',
      head: ['Area', 'What it holds', 'Who uses it'],
      rows: [
        ['Directory / Explore', '2,400+ Bangalore PG listings with filters', 'Tenants'],
        ['Listing detail', 'Photos, price, deposit, meals, rules, verification labels', 'Tenants'],
        ['Enquiries', 'Direct conversations between tenant and owner', 'Both'],
        ['KYC', 'Identity verification for onboarding and claiming', 'Both'],
        ['My Stay', 'Room, rent schedule, payments, receipts, complaints', 'Tenants'],
        ['Community feed', 'Property-level updates and resident conversations', 'Both'],
        ['Owner dashboard', 'Rooms, beds, occupancy, enquiries, move-in approvals', 'Owners'],
        ['Rent tracking', 'Paid, pending and overdue, with digital receipts', 'Owners'],
      ],
    },
    {
      kind: 'p',
      text:
        "Keep that table as your mental map, because it is also the map of the app. Nothing important lives more than two taps from the home screen, and the names mean the same thing everywhere: an enquiry is always an enquiry, a receipt is always a receipt, and a move-in always needs the owner\u2019s approval. Learn the map once and every future screen — new features included — slots into a place you already understand.",
    },
    {
      kind: 'callout',
      variant: 'tip',
      title: 'The five-minute rule for new users',
      text:
        "When you first sign in, spend five minutes filling your profile and exploring each section before you need it urgently. Tenants who know where receipts live and owners who know where move-in approvals sit handle their first real event twice as calmly.",
    },
    {
      kind: 'quote',
      text: "A good platform does not add steps. It takes the steps you were doing in notebooks and makes them disappear into the flow of the thing.",
    },
    {
      kind: 'p',
      text:
        "One honest note as you explore: StayEg is actively being improved, and some capabilities carry feature-lock notices in the app. A lock is not a broken thing — it is a marked promise that the feature is being built properly before it reaches you. The core loop described in this tour is live; the locks cluster around newer layers like deeper analytics and automation, and they open as each one proves itself.",
    },
    {
      kind: 'checklist',
      title: 'Your first week on StayEg',
      items: [
        'Sign up with OTP and create your User ID and password',
        'Tenants: complete KYC so onboarding never blocks a move-in',
        'Tenants: shortlist five listings and send free enquiries',
        'Owners: search the directory and claim your property',
        'Owners: structure rooms and beds to match reality',
        'Both: explore My Stay or the dashboard before you need it',
      ],
    },
    {
      kind: 'cta',
      title: 'Take the tour yourself',
      text: 'Create your account in minutes — browse 2,400+ Bangalore PGs as a tenant, or claim and verify your property as an owner.',
      target: 'signup',
      label: 'Create your StayEg account',
    },
    {
      kind: 'p',
      text:
        "That is the whole loop: verify who you are, see what is real, talk directly to the other side, and keep every step on the record. If you want the surrounding context — why the platform exists and what it is still improving — read the case for StayEg. And when you are ready to move, pair this tour with the first-time move-in checklist so nothing gets forgotten on the day itself.",
    },
  ],
  faqs: [
    {
      q: 'Do I need an account to browse PG listings on StayEg?',
      a: 'You can explore the directory freely, and a free account unlocks the parts of StayEg that need identity — sending enquiries, saving preferences, onboarding and My Stay. Creating one takes minutes with OTP verification.',
    },
    {
      q: 'How does signing in to StayEg work?',
      a: 'The first time, you verify your phone number or email with an OTP and then create your User ID and password. After that you can sign in with either your password or a fresh OTP — both reach the same verified account.',
    },
    {
      q: 'Why does StayEg verify by OTP before anything else?',
      a: 'OTP verification proves your contact point is real before you enquire or claim. That single step removes anonymous leads and fake enquiries, which is what made broker-era markets noisy and untrustworthy for everyone.',
    },
    {
      q: 'What KYC documents does StayEg need?',
      a: 'Tenants complete KYC before onboarding and owners verify when claiming a listing. Aadhaar, issued by UIDAI, is the most commonly used identity document in India, and properties may ask for additional photo IDs as needed.',
    },
    {
      q: 'How do I claim my PG listing as an owner?',
      a: 'Search the directory for your property, submit a claim, and receive a claim ID. StayEg verifies your details, after which the listing is under your control and you can edit price, photos, availability and amenities yourself.',
    },
    {
      q: 'What happens after I send an enquiry?',
      a: 'Your enquiry goes directly to the property and the conversation is between you and the owner — no agent joins and no commission applies. You discuss food, rules, deposit and notice terms, then move into onboarding when you agree.',
    },
    {
      q: 'How does QR check-in work on move-in day?',
      a: 'After the owner approves your move-in, the QR-based flow confirms your identity, room and date in the app, creating one record both sides keep. It takes minutes and anchors your rent records and receipts for the whole stay.',
    },
    {
      q: 'Where do I find my rent receipts and stay records?',
      a: 'In the My Stay area of the app. It holds your rent schedule, payment history and digitally generated receipts, plus any complaints you have raised — so everything about your stay is in one place when you need proof.',
    },
  ],
  internalLinks: [
    { slug: 'why-stayeg-is-best-pg-platform', anchorText: 'the case for StayEg, from tenants and owners' },
    { slug: 'move-in-checklist-first-time-pg', anchorText: 'the first-time move-in checklist' },
    { slug: 'qr-check-in-modern-pg-management', anchorText: 'why QR check-in is changing PG management' },
    { slug: 'pg-rent-collection-tracking-guide', anchorText: 'the owner guide to rent collection and tracking' },
    { slug: 'kyc-verified-pgs-safety-guide', anchorText: 'how KYC verification makes PGs safer' },
  ],
  externalLinks: [
    { label: 'QR code — Wikipedia', url: 'https://en.wikipedia.org/wiki/QR_code', description: 'How QR codes work, the technology behind StayEg check-in.' },
    { label: 'Aadhaar — Wikipedia', url: 'https://en.wikipedia.org/wiki/Aadhaar', description: 'India\u2019s national identity system, central to KYC.' },
    { label: 'UIDAI — official portal', url: 'https://uidai.gov.in/', description: 'The Aadhaar authority\u2019s official identity services portal.' },
    { label: 'Digital India — Wikipedia', url: 'https://en.wikipedia.org/wiki/Digital_India', description: 'The programme behind India\u2019s OTP-and-UPI digital rails.' },
    { label: 'Bengaluru — Wikipedia', url: 'https://en.wikipedia.org/wiki/Bengaluru', description: 'The city whose neighbourhoods structure the StayEg directory.' },
    { label: 'National Portal of India', url: 'https://www.india.gov.in/', description: 'Government services and citizen information hub.' },
    { label: 'Ministry of Housing and Urban Affairs', url: 'https://www.mohua.gov.in/', description: 'Central urban housing policy and programmes.' },
    { label: 'Digital lock — Wikipedia', url: 'https://en.wikipedia.org/wiki/Digital_lock', description: 'Background on digital access, kin to QR-based flows.' },
    { label: 'Co-living — Wikipedia', url: 'https://en.wikipedia.org/wiki/Co-living', description: 'The shared-housing category PGs belong to.' },
    { label: 'Information technology in India — Wikipedia', url: 'https://en.wikipedia.org/wiki/Information_technology_in_India', description: 'The industry that drives Bangalore\u2019s tenant demand.' },
  ],
};
