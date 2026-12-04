import type { BlogPostData } from '../types';

/**
 * TENANT VOICES — maintenance, food, community and the complaint that goes
 * nowhere. Founder field notes from Bengaluru tenants. First names only,
 * no identifying details. Founder voice + StayEg research.
 */
export const tenantVoicesMaintenanceCommunity: BlogPostData = {
  slug: 'tenant-voices-when-your-pg-doesnt-listen',
  title: 'Tenant Voices: The Geyser Died on a Monday. So Did Every Complaint I Filed.',
  seoTitle: 'Tenants on PG Maintenance, Food and Community Problems | StayEg',
  metaDescription:
    'Bengaluru tenants on geysers that take a week, WiFi that dies at midnight, food that never matches the menu, and community frictions nobody mediates. Founder field notes — and the fix.',
  excerpt:
    'From StayEg founder field notes: what daily life in a PG is really like when nobody is accountable — the maintenance queue that leads nowhere, the menu-versus-plate gap, the roommate and rule frictions — and how a complaint system with receipts changes the whole house.',
  category: 'Tenants',
  tags: ['tenant stories', 'PG maintenance', 'PG food', 'community living', 'StayEg research'],
  keywords: [
    'PG maintenance problems',
    'PG complaints ignored',
    'PG food quality issues',
    'PG community problems',
    'roommate issues PG',
    'PG living problems Bangalore',
    'StayEg complaint system',
    'PG reviews India',
  ],
  readMinutes: 12,
  publishedAt: '2026-12-04',
  updatedAt: '2026-12-04',
  accent: 'orange',
  icon: 'users',
  blocks: [
    {
      kind: 'lead',
      text:
        'Booking is where tenants lose money. Living is where they lose patience. For the second half of our tenant voices research, I stopped asking about finding a PG and started asking about living in one — and the answers were an anthropology of small, fixable things that have been going wrong the same way for years. A geyser that dies in December and gets "fixed" in February. A menu on the wall and a different menu on the plate. A roommate problem nobody wants to own. These are Bengaluru tenants, first names only, telling it the way they lived it.',
    },
    {
      kind: 'quote',
      text: 'StayEg founder field notes · Bengaluru. Tenant stories are shared with first names only and without identifying details, at their request.',
      attribution: 'StayEg Research, December 2026',
    },
    { kind: 'h2', text: 'Rahul, East Bengaluru — "I reported the geyser four times. I have screenshots of all four."' },
    {
      kind: 'p',
      text:
        'Rahul\'s December was cold showers. The geyser in his floor\'s bathroom failed on a Monday morning; he reported it the same day, by message, and kept the screenshot the way you learn to keep evidence in this city. Then a second report. Then, at the seven-day mark, a polite one with the word "request" in it. The fix arrived after a week and a half — and only, he is fairly sure, because a new tenant was coming to see the house that weekend. "The geyser knew the calendar," Rahul said. The maintenance moved when the revenue moved. His reports had become weather reports: filed, accurate, ignored.',
    },
    {
      kind: 'p',
      text:
        'What makes maintenance neglect so corrosive is not the inconvenience alone — it is what it teaches a tenant about their own status. The same message that gets a geyser fixed in a week at a PG that tracks complaints, goes nowhere in a house where complaints live in a chat scroll between "good morning" forwards. Rahul did not become a difficult tenant; he became a quiet one, the kind that renews only when nothing better appears, and leaves a measured but pointed review when he does. Owners rarely connect that review to the week of silence. The ledger of ignored complaints is kept in stars.',
    },
    {
      kind: 'quote',
      text: 'Maintenance is never about the geyser. It is about whether the house thinks you matter.',
      attribution: 'Rahul, tenant, Bengaluru (first name shared at his request)',
    },
    { kind: 'h2', text: 'Sneha, Central Bengaluru — "The menu says paneer on Tuesdays. The plate has opinions."' },
    {
      kind: 'p',
      text:
        'Sneha\'s run-ins were with the food gap. The printed menu — photographed for the listing, laminated for the wall — promised a rotation the kitchen did not recognise. Paneer Tuesdays that became egg-costs-are-up Tuesdays. Breakfasts that started fifteen minutes late and ended five minutes early. And the response, every time, was the same shrug: "this is PG food, adjust." She is not a difficult eater. She is a paying customer whose only feedback channel was a conversation that always ended in the same place it started — nowhere, because there was no record, no log, no count. "I complained six times in four months," she said. "I could not tell you which times, and neither could they. That is the problem."',
    },
    {
      kind: 'p',
      text:
        'The food gap is the single most review-generating topic in the PG world, and the most preventable. Houses that log complaints — even on paper — discover patterns: the Tuesday problem, the late-breakfast problem, the cook-change problem. Houses that do not log anything relive the same week forever, and their reviews relive it with them.',
    },
    {
      kind: 'infographic',
      title: 'The complaint ledger nobody kept — and what it cost',
      caption: 'Patterns from Bengaluru tenant field notes, 2026',
      variant: 3,
      stats: [
        { value: '4 reports', label: 'Times Rahul reported one geyser', note: 'Before it mattered to anyone' },
        { value: '10+ days', label: 'Winter without hot water', note: 'Fixed the week a new tenant viewed the house' },
        { value: '6 vs 0', label: 'Complaints Sneha made vs complaints on record', note: 'No log, no pattern, no fix' },
        { value: '1 star', label: 'Where every ignored complaint eventually lands', note: 'Public reviews remember' },
        { value: '3 minutes', label: 'Time to file a structured complaint on StayEg', note: 'With a status tenants can see' },
        { value: 'Every rupee', label: 'What the fix costs when the system exists', note: 'Attention, not money' },
      ],
    },
    { kind: 'h2', text: 'Aditi, South Bengaluru — "The house rules changed the month I got comfortable."' },
    {
      kind: 'p',
      text:
        'Aditi\'s friction was the moving goalposts. The notice period was "basically flexible" when she joined and became strictly thirty days when she wanted to leave. Visitor hours tightened without a word to the house. A common-area microwave she and other tenants had effectively paid for disappeared during a "renovation". None of it was dramatic; all of it was unrecorded — and that is the mechanism. Rules that live in conversation can be rewritten by whoever speaks last. Aditi\'s summary was precise: "I do not mind rules. I mind rules with no memory."',
    },
    {
      kind: 'p',
      text:
        'Community frictions — noise, cleaning rotas, the one kitchen shelf war, the visitor who stays a week — are normal in shared living. What turns them toxic is the absence of a written baseline: no house rules document at move-in, no complaint trail, no fair way for a quieter tenant to raise something without it becoming a confrontation. In the houses where those things exist, the same frictions happen and dissolve in days.',
    },
    { kind: 'h2', text: 'What changes when a house keeps records' },
    {
      kind: 'p',
      text:
        'Here is the encouraging finding from all sides of the research: owners are not villains and tenants are not victims. Both sides were trapped in a structure with no memory. Complaints lived in chats that scroll. Rules lived in conversations that drift. Reviews lived on public platforms the owner rarely saw in time to fix. The moment any of it becomes structured, the temperature of the whole house drops — and every owner and tenant I spoke with recognised it instantly.',
    },
    {
      kind: 'table',
      title: 'The same month, with and without a complaint system',
      head: ['Event', 'Without a system', 'With a system'],
      rows: [
        ['Geyser fails Monday', 'Chat message among forwards; fixed "eventually"', 'Complaint ticket with status; owner sees it in the dashboard'],
        ['Tenant complains twice', 'Owner honestly forgot; tenant honestly unreported', 'Both sides see the log — patterns and receipts'],
        ['Food quality dips', 'Shrug conversations; review damage later', 'Logged pattern (Tuesdays!); fixable in one week'],
        ['House rules dispute', 'Who-said-what conversation', 'Rules on the listing and move-in record'],
        ['Leaving day', 'Feelings and hearsay', 'Checkout feedback that helps the next tenant'],
      ],
    },
    {
      kind: 'p',
      text:
        'On StayEg this is the quiet heart of the product: complaints become trackable tickets with a status tenants can see, so "I reported it" is a fact instead of a memory contest. Reviews and ratings flow both ways, so responsible houses become visible and careless ones feel it where it counts. House rules and rent live on the listing — written, not whispered. And the QR check-in flow means the person arriving is the person who booked, ending a whole category of "who is this new guy" friction that community houses know well.',
    },
    {
      kind: 'callout',
      variant: 'tip',
      title: 'For owners reading the tenant side',
      text:
        'Every complaint a system surfaces early is a review you never have to recover from. Rahul\'s geyser cost ten days of silence and a public star; it would have cost one dashboard glance and one call on StayEg. The complaint log is not surveillance of your tenants — it is early warning for your reputation.',
    },
    {
      kind: 'p',
      text:
        'Rahul\'s new PG answers messages the same day, and he has stayed a year. Sneha\'s house now logs food feedback weekly — the cook knows about Tuesdays. Aditi moved to a place where the rules were on the listing and her deposit refund needed no marathon. None of these people became richer. All of them became calmer. That is what "living well in a PG" actually means: a house with a memory.',
    },
    {
      kind: 'cta',
      title: 'A complaint should have a status, not a shrug',
      text: 'StayEg keeps complaints trackable, reviews two-way and rules written — for tenants and owners on the same page, in the same house.',
      target: 'community',
      label: 'See Community Living on StayEg',
    },
  ],
  faqs: [
    {
      q: 'What do I do when my PG ignores maintenance complaints?',
      a: 'Keep every report in writing with dates, and raise it through a channel that creates a visible record. On StayEg, complaints are structured tickets with a status the tenant can see — which turns "I reported it four times" from memory into a trackable fact owners see in their dashboard.',
    },
    {
      q: 'How do I raise food quality issues in a PG without conflict?',
      a: 'Log the specifics — date, meal, what was served vs the menu. Patterns are impossible to argue with and easy to fix: most owners genuinely do not know their Tuesday problem exists until a log shows it. Structured complaint systems exist precisely to remove the confrontation from feedback.',
    },
    {
      q: 'Can a PG change house rules midway through a stay?',
      a: 'Rules that were never written can drift; rules on the listing and in the move-in record cannot. This is why StayEg displays rent, deposit and house rules on the listing itself — so the baseline is written before the first month begins, protecting tenant and owner equally.',
    },
    {
      q: 'How do I know if a PG has real community problems before joining?',
      a: 'Read reviews from people who lived there, not just the marketing copy. Two-way reviews on StayEg exist for exactly this: residents describe how complaints are handled, how food actually is, and how rules are enforced — the three things no listing photo can show.',
    },
    {
      q: 'Why do PG reviews matter so much for maintenance?',
      a: 'Because ignored complaints become public stars. Owners rarely connect a lukewarm review to the week a geyser went unanswered, but prospective tenants read exactly that. A complaint system protects the owner\'s reputation as much as the tenant\'s comfort.',
    },
  ],
  internalLinks: [
    { slug: 'community-living-culture-india', anchorText: 'community living culture in India' },
    { slug: 'tenant-voices-the-real-cost-of-finding-a-pg', anchorText: 'tenant voices: the real cost of finding a PG' },
    { slug: 'why-stayeg-is-best-pg-platform', anchorText: 'why tenants and owners choose StayEg' },
    { slug: 'stayeg-ai-assistant-smart-pg-living', anchorText: 'the StayEg AI assistant for smart PG living' },
    { slug: 'tenant-rights-rental-guidelines-india', anchorText: 'tenant rights and rental guidelines in India' },
  ],
  externalLinks: [
    {
      label: 'National Consumer Helpline, Government of India',
      url: 'https://consumerhelpline.gov.in/',
      description: 'Official escalation for service grievances that a structured complaint could have prevented.',
    },
    {
      label: 'Bengaluru civic body — BBMP',
      url: 'https://bbmp.gov.in/',
      description: 'City civic authority for issues that go beyond the property: water, sanitation and building safety.',
    },
    {
      label: 'Ministry of Housing and Urban Affairs, Government of India',
      url: 'https://mohua.gov.in/',
      description: 'Central reference for rental housing norms, deposits and notice periods.',
    },
  ],
};
