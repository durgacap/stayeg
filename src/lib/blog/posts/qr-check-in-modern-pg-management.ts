import type { BlogPostData } from '../types';

/**
 * PG OWNERS — QR check-in guide.
 * What QR onboarding is, the full flow (generate → scan → profile + KYC →
 * owner approval), why it replaces paper registers, gate-pass benefits,
 * audit trails, how it feels on both sides, and running the first QR week.
 */
export const qrCheckInModernPgManagement: BlogPostData = {
  slug: 'qr-check-in-modern-pg-management',
  title: 'QR Check-In for PGs: The Modern Way to Onboard Tenants',
  seoTitle: 'QR Check-In for PGs: Modern Tenant Onboarding',
  metaDescription:
    'How QR check-in works for PGs: the owner generates a code, the tenant scans, completes profile and KYC, and the owner approves the move-in. No paper register.',
  excerpt:
    'The paper register proves someone could write; QR check-in proves who they are. A complete walkthrough of QR onboarding for PGs — the flow, the security, the audit trail, and how to run your first digital move-in week.',
  category: 'PG Owners',
  tags: ['QR check-in', 'PG onboarding', 'tenant KYC', 'PG owners', 'digital move-in'],
  keywords: [
    'QR check-in PG',
    'PG tenant onboarding',
    'digital tenant verification',
    'PG paper register alternative',
    'owner approved move-in',
    'KYC for PG tenants',
    'QR code check-in India',
    'StayEg onboarding',
  ],
  readMinutes: 11,
  publishedAt: '2026-11-08',
  updatedAt: '2026-12-03',
  accent: 'cyan',
  icon: 'qr-code',
  blocks: [
    {
      kind: 'lead',
      text:
        'The paper register at your PG\'s front desk has one job: prove who lives under your roof. It does that job badly — entries in three different handwritings, dates guessed after the fact, no identity attached. QR check-in replaces it with something stronger: the incoming tenant scans a code you generated, builds their profile, completes KYC, and waits for your approval before a single bag crosses the threshold. This guide walks the whole flow from both sides — yours and the tenant\'s — and shows how to run your first QR move-in week without a single hiccup.',
    },
    { kind: 'h2', text: 'What QR onboarding actually is' },
    {
      kind: 'p',
      text:
        'QR onboarding is a check-in process where the entry ticket is a code instead of a form. As the owner, you generate a QR tied to a specific vacant bed in a specific room in a specific PG. The incoming tenant scans it with their phone — no app install, no printed forms — and a guided profile opens: personal details, emergency contact, occupation, and KYC using Aadhaar-backed digital verification. When they submit, the request lands in your approval queue. You review it, approve, and the move-in is recorded with a timestamp against that bed. The register did not move online; it was replaced by an audit trail.',
    },
    {
      kind: 'p',
      text:
        'What makes this different from "doing KYC on WhatsApp" is structure and ownership. On WhatsApp, identity documents sit in chat folders, the tenant\'s details live in your head, and there is no linkage between a person, a bed and a date. In a QR flow, those three things are joined at the moment of check-in — person to bed to date — and stay joined in the tenant\'s profile forever after. That linkage is what turns a list of names into property management: rent attaches to the person, notices attach to the person, the vacancy appears the day they leave. Everything downstream in your operations inherits this one clean record.',
    },
    {
      kind: 'p',
      text:
        'It is also worth saying what QR onboarding is not. It is not a surveillance tool — the tenant controls their own profile and sees their own record. It is not a replacement for meeting the person: most owners still do a visit, a call or a video chat before approving, and they should. And it is not a lock on your door — physical access stays exactly as physical as it always was, keys and gates and common sense. What it replaces is the paperwork identity of the stay: who arrived, when, into which bed, with what verification, approved by whom. That single record is what everything else in modern PG management builds on.',
    },
    {
      kind: 'infographic',
      title: 'The QR move-in, at a glance',
      caption: 'Four steps, two phones, zero paper',
      variant: 3,
      stats: [
        { value: '1 scan', label: 'Tenant scans the QR you generated', note: 'No app install, no forms to print' },
        { value: 'Profile', label: 'Details and emergency contact captured digitally', note: 'Readable, searchable, permanent' },
        { value: 'KYC', label: 'Aadhaar-backed identity verification', note: 'You know exactly who is moving in' },
        { value: 'Approval', label: 'The move-in happens only when you approve', note: 'Your property, your final say' },
        { value: 'Timestamp', label: 'Every check-in recorded against a bed', note: 'The register becomes an audit trail' },
        { value: '0 pages', label: 'Paper consumed in the process', note: 'Nothing to lose, nothing to decipher' },
      ],
    },
    { kind: 'h2', text: 'The flow, end to end' },
    {
      kind: 'p',
      text:
        'The beauty of a good onboarding flow is that it feels shorter than it is, because nothing waits on anything else: the tenant fills their part on their own time, and your part is a single review. Here is the complete sequence, from an empty bed to a fully recorded tenant.',
    },
    {
      kind: 'steps',
      title: 'From empty bed to approved tenant',
      steps: [
        {
          title: 'You generate the QR',
          text: 'From the owner dashboard, create a check-in QR for a specific vacant bed. The code is tied to that bed — not a generic poster QR for the whole property.',
        },
        {
          title: 'The tenant scans',
          text: 'They point their phone camera at the code and the onboarding flow opens directly. Nothing to download, nothing to print, nothing to carry across the city.',
        },
        {
          title: 'Profile and KYC completed',
          text: 'The tenant fills personal details, an emergency contact and occupation, and completes KYC with Aadhaar-backed digital verification — the same identity system used across India.',
        },
        {
          title: 'You review the request',
          text: 'The move-in request lands in your approval queue with the tenant\'s details and verification status attached. Review it the way you would assess any guest at your door.',
        },
        {
          title: 'You approve the move-in',
          text: 'Approve, and the tenant is recorded as occupying that bed from that date. Decline, and nothing proceeds — the platform never overrides your judgement.',
        },
        {
          title: 'The record lives on',
          text: 'Move-in date, room, bed, rent cycle and identity all stay linked in one tenant profile — feeding rent tracking, notices and the day they eventually leave.',
        },
      ],
    },
    {
      kind: 'p',
      text:
        'Notice what the owner never does in this flow: chase documents, decipher handwriting, or maintain a parallel spreadsheet of who is where. The system asks the tenant for everything once, in a form designed for a phone screen, and hands it to you structured. Your part is the judgement call — approve or decline — which is the part only you can do anyway. Owners typically find their first QR move-in faster than a paper onboarding, mostly because the back-and-forth of "send your ID photo again, it is blurry" happens inside a guided flow instead of across a dozen scattered messages.',
    },
    { kind: 'h2', text: 'Why it replaces the paper register' },
    {
      kind: 'p',
      text:
        'The paper register deserves respect — it ran Indian lodging for a century — but its failure modes are well known to anyone who has kept one. Entries depend on who was at the desk and when. Dates get written after the fact, from memory. Identities are whatever the tenant said aloud. Important columns stay blank because the book was borrowed, the pen was dry, or the warden was at the market. And when you actually need the register — a verification query, a parent\'s question, a dispute about a move-out date — the answer depends on deciphering three handwritings and an ink smudge. None of this is the register\'s fault. It is the nature of unstructured, single-copy, human-maintained records.',
    },
    {
      kind: 'p',
      text:
        'A QR-based flow fixes these structurally rather than asking staff to be more careful. There is one copy, not a book that can be lost. The tenant enters their own details, so handwriting and transcription errors vanish. Dates are system timestamps, not recollections. Identity is attached through KYC at the moment of entry, not asserted verbally. And the record is queryable — "who moved into Room 2 in March" is a search, not an afternoon. Owners who switch rarely miss the paper; what they miss, briefly, is the ritual. The ritual is replaceable. The audit trail was never truly there in paper form at all.',
    },
    {
      kind: 'list',
      items: [
        'Single copy: a register has no backup — rain, termites, a spilled tiffin or a misplaced book erases the property\'s memory.',
        'Handwritten dates: move-ins recorded "from memory" two days later are the root of most move-out disputes.',
        'No identity linkage: names in a register are strings, not verified people; KYC closes that gap at the door.',
        'Idle-column decay: visitor and notice columns go blank exactly in the weeks you need them most.',
        'No search: answering "when did the Room 5 tenant move in" requires flipping pages instead of running a search.',
      ],
    },
    {
      kind: 'table',
      title: 'Paper register vs QR check-in',
      head: ['Aspect', 'Paper register', 'QR onboarding'],
      rows: [
        ['Who enters data', 'Whoever is at the desk, by hand', 'The tenant, in a guided phone flow'],
        ['Identity', 'Whatever is stated verbally', 'KYC-verified before approval'],
        ['Move-in date', 'Written later, from memory', 'A system timestamp on approval'],
        ['Copies and backup', 'One physical book, one location', 'Digital record, accessible from any phone'],
        ['Linkage to rent and notices', 'Manual cross-referencing forever', 'Person, bed and date stay joined in one profile'],
        ['Audit and queries', 'Page-flipping and deciphering', 'Search and filter in seconds'],
      ],
    },
    {
      kind: 'p',
      text:
        'One underrated moment deserves a mention: the confirmation screen. When you approve, the tenant immediately sees their approved status, their bed, and their recorded move-in date on their own side. That single screen does what a photocopied register page never could — it gives the tenant proof of their own tenancy from day one, which they will later use for address proofs, reimbursements and simple peace of mind. Owners underestimate how much reassurance lives in that moment: the tenant is not waiting to find out whether they were "logged"; they are shown, instantly and permanently, that they belong.',
    },
    { kind: 'h2', text: 'Gate-pass benefits and audit trails' },
    {
      kind: 'p',
      text:
        'Two ideas hide inside QR check-in and are worth naming separately. The first is the gate-pass idea: access to tenancy proceeds through a controlled checkpoint. A move-in cannot silently happen before documents are complete, because the flow simply does not finish until KYC is done and you have approved. That protects you from the classic small-PG problem — someone "temporarily" staying in a friend\'s bed who never becomes a recorded tenant, never pays on the books, and is invisible if anything goes wrong. With QR onboarding, an unrecorded occupant is a choice you declined, not a gap you failed to notice.',
    },
    {
      kind: 'p',
      text:
        'The second is the audit trail. Every step — QR generated, profile submitted, KYC completed, move-in approved — is a timestamped event tied to a person and a bed. Over a year, this becomes the property\'s institutional memory: when every tenant arrived, under what verification, approved by whom. If authorities ever ask for occupancy records, if a parent wants reassurance about who else lives on the floor, if a deposit dispute needs the actual move-out date, the trail answers in seconds. In a country where resident verification is increasingly expected of shared housing, having this trail ready is not paranoia — it is professional hygiene.',
    },
    {
      kind: 'list',
      items: [
        'Who lives in the property right now — every bed, every floor, every PG, in one search.',
        'When each tenant moved in, against which bed, and who approved it.',
        'Whether a prospective tenant completed KYC, and what their verification status is.',
        'Which beds are vacant now, and which will be vacant on a known future date.',
        'How many people you have onboarded this year, per property, for capacity and planning.',
        'The exact move-out date a deposit conversation is quietly arguing about.',
        'A clean occupancy answer for a parent, a verification query or an audit — in seconds.',
        'The pattern of onboarding requests across seasons and sources, which informs where you market next.',
      ],
    },
    { kind: 'h3', text: 'What stays paper (for now)' },
    {
      kind: 'p',
      text:
        'Honesty requires noting the edges. The QR flow records identity and occupancy; it does not walk the tenant to their room, explain that the geyser has a temper, or hand over keys — those human minutes are yours, and they are worth keeping. Physical inspection before approval remains wise: photos on day one, meter readings noted, the room\'s existing condition recorded for the deposit conversation months away. And some tenants — older, less phone-comfortable, arriving exhausted from a train — may need you to guide them through the scan once. The flow removes the paperwork burden, not the welcome. The best-run properties treat it as the frame of the move-in, not the whole picture.',
    },
    {
      kind: 'callout',
      variant: 'warning',
      title: 'Treat your QR like a key, not a poster',
      text:
        'A QR tied to a specific vacant bed is safe to share with one prospective tenant. A QR stuck on the gate for anyone to scan is not — it invites unvetted onboarding requests and muddies your records. Generate per-bed codes, share them with the intended tenant, and regenerate if a deal falls through.',
    },
    { kind: 'h2', text: 'How it feels on both sides' },
    { kind: 'h3', text: 'From the owner\'s chair' },
    {
      kind: 'p',
      text:
        'From your side, the change is mostly subtraction. No printed forms to find. No ID photos arriving sideways in WhatsApp at 11 pm, no re-shooting blurry Aadhaar scans, no spreadsheet where tenant details go to be forgotten. The request arrives complete: details, emergency contact, verification status — and your decision is one tap. The quiet benefit is psychological: because every approval is deliberate, you never have that vague unease of not being quite sure who is currently in the property. Owners describe the first fully digital month as the first time the property felt "counted" — beds, people and dates all reconciled at once, on one screen, from anywhere.',
    },
    { kind: 'h3', text: 'From the tenant\'s phone' },
    {
      kind: 'p',
      text:
        'Tenants, meanwhile, experience onboarding the way they experience everything else in 2026: a scan, a form, a confirmation. For a 23-year-old relocating to Bangalore for a first job, filling a paper register while a stranger watches is an unfamiliar, slightly anxious ritual; scanning a QR on their own phone is not. They keep a copy of their own profile and KYC status, which matters later for reimbursements and address proofs. And because the move-in is explicitly approved, they begin the stay with clarity: they are expected, recorded, and welcome. First impressions compound — the tenant who onboarded smoothly is noticeably more forgiving of the small frictions every PG has.',
    },
    {
      kind: 'quote',
      text: 'The register proved someone could write. KYC proves who they are.',
      attribution: 'The difference between a logbook and an audit trail',
    },
    { kind: 'h2', text: 'Running your first QR move-in week' },
    {
      kind: 'p',
      text:
        'Your first digital move-in will go smoothly if you set it up like a small rehearsal rather than a live experiment. Pick a tenant you already know or a straightforward, low-pressure booking for the debut. Keep the paper register running in parallel for that one week — not because you need it, but because confidence comes from watching the digital record match reality. Tell the tenant plainly what will happen: scan, profile, KYC, approval, keys. By the second move-in, you will not bother with the parallel register, and by the third, the flow will feel like the only way this was ever done.',
    },
    {
      kind: 'checklist',
      title: 'First QR move-in week: the owner\'s checklist',
      items: [
        'Generate the QR against one specific vacant bed — not a generic property code',
        'Share it only with the intended tenant, over one channel, so there is no confusion',
        'Ask the tenant to complete profile and KYC before arrival day, not at the gate',
        'Review the request calmly once — details, verification status, agreed rent terms',
        'Approve, and confirm the bed shows occupied on your dashboard',
        'Hand over keys only after approval — make the sequence a house rule',
        'Run the paper register in parallel for this one week, then retire it',
        'Note anything that confused the tenant and fold it into your next onboarding',
      ],
    },
    {
      kind: 'p',
      text:
        'After the first week, standardise the sequence as a house rule and say it out loud to every prospective tenant: QR scan, profile, KYC, approval, keys. The consistency is what builds your reputation — tenants tell each other which PGs are organised, and "they onboarded me in ten minutes with everything digital" is exactly the kind of detail that appears in reviews and referrals. You will also start noticing the downstream dividends within a month: the rent cycle begins from a recorded date, notices are tracked against a recorded profile, and the next vacancy is visible before it happens instead of after.',
    },
    {
      kind: 'callout',
      variant: 'tip',
      title: 'Pair QR onboarding with your rent cycle',
      text:
        'Approve the move-in, set the tenant\'s rent cycle date, and set the first receipt expectation in the same sitting. A tenant whose first week includes a clean rent record starts as they mean to continue — and your ledger starts complete instead of catching up.',
    },
    {
      kind: 'cta',
      title: 'Onboard your next tenant with a QR',
      text: 'StayEg\'s QR check-in ties every move-in to a bed, a date and a KYC-verified profile — with owner approval before keys change hands. Claim your PG and run your first digital move-in this week.',
      target: 'signup',
      label: 'Set up QR check-in',
    },
  ],
  faqs: [
    {
      q: 'What is QR check-in in a PG?',
      a: 'It is a digital onboarding flow where the owner generates a QR code tied to a vacant bed, the tenant scans it to complete their profile and KYC, and the owner approves the move-in. It replaces the paper register with a timestamped, searchable audit trail.',
    },
    {
      q: 'Does the tenant need to install an app?',
      a: 'No. The QR opens the onboarding flow directly on their phone browser. They fill their details, complete KYC digitally and wait for your approval — no downloads, no printed forms, no paperwork carried across the city.',
    },
    {
      q: 'How does KYC work during QR onboarding?',
      a: 'The tenant completes identity verification digitally, using Aadhaar-backed verification — the same national identity system used across Indian services. Their verification status is visible to you in the approval request, so you know who is moving in before you approve.',
    },
    {
      q: 'Can a tenant move in without owner approval?',
      a: 'No. On StayEg, the move-in is recorded only when you approve it. The platform structures the process and keeps the records; the final say on who enters your property always stays with the owner.',
    },
    {
      q: 'Is a QR check-in code safe to share?',
      a: 'Yes, when treated like a key: generate the code for a specific vacant bed and share it only with the intended tenant. Avoid leaving a standing QR at the gate, and regenerate codes for any deal that falls through.',
    },
    {
      q: 'What happens to my existing paper register?',
      a: 'Keep it in a drawer as history; start fresh with current tenants and new move-ins on the platform. New onboarding goes through QR, existing tenants carry profiles, and over one cycle the digital record becomes the live source of truth.',
    },
    {
      q: 'How long does a QR move-in take?',
      a: 'The tenant\'s part — scan, profile, KYC — usually takes minutes when done before arrival day. Your part is a review and one approval tap. Most delay comes from incomplete documents, which the guided flow is designed to prevent.',
    },
    {
      q: 'Does QR onboarding help with parent or authority queries?',
      a: 'It makes the answers fast and precise. Every move-in is timestamped against a bed with KYC status attached, so occupancy questions — who lives here, since when — are answerable in seconds rather than by deciphering a register.',
    },
  ],
  internalLinks: [
    { slug: 'pg-owner-digital-transformation', anchorText: 'From Paper Registers to a PG Operating System' },
    { slug: 'kyc-verified-pgs-safety-guide', anchorText: 'KYC-Verified PGs: A Safety Guide' },
    { slug: 'move-in-checklist-first-time-pg', anchorText: 'The First-Time PG Move-In Checklist' },
    { slug: 'pg-rent-collection-tracking-guide', anchorText: 'PG Rent Collection and Tracking Guide' },
    { slug: 'how-stayeg-works-complete-tour', anchorText: 'How StayEg Works: A Complete Tour' },
  ],
  externalLinks: [
    { label: 'QR code — Wikipedia', url: 'https://en.wikipedia.org/wiki/QR_code', description: 'How QR codes work — the technology behind digital check-in.' },
    { label: 'Aadhaar — Wikipedia', url: 'https://en.wikipedia.org/wiki/Aadhaar', description: 'India\'s national identity system used in tenant KYC.' },
    { label: 'UIDAI — official portal', url: 'https://uidai.gov.in/', description: 'Official Aadhaar authority for identity verification.' },
    { label: 'Digital India — Wikipedia', url: 'https://en.wikipedia.org/wiki/Digital_India', description: 'The programme driving India\'s shift to digital processes.' },
    { label: 'Digital lock — Wikipedia', url: 'https://en.wikipedia.org/wiki/Digital_lock', description: 'Background on electronic access tech common in modern PGs.' },
    { label: 'Co-living — Wikipedia', url: 'https://en.wikipedia.org/wiki/Co-living', description: 'Shared housing models, the category PGs belong to.' },
    { label: 'Hostel — Wikipedia', url: 'https://en.wikipedia.org/wiki/Hostel', description: 'The shared-lodging format PGs evolved alongside.' },
    { label: 'Lodging — Wikipedia', url: 'https://en.wikipedia.org/wiki/Lodging', description: 'Overview of lodging formats and their histories.' },
    { label: 'India — Wikipedia', url: 'https://en.wikipedia.org/wiki/India', description: 'Country context for shared-housing norms.' },
    { label: 'Ministry of Housing and Urban Affairs', url: 'https://www.mohua.gov.in/', description: 'Central urban housing policy and programmes.' },
  ],
};
