import type { BlogPostData } from '../types';

/**
 * COMMUNITY GUIDE — Tenants category.
 * Covers the social side of PG life, festivals in shared homes, kitchen
 * etiquette, roommate conflict resolution, introverts in shared housing,
 * and how StayEg's community feed helps residents connect.
 */
export const communityLivingCultureIndia: BlogPostData = {
  slug: 'community-living-culture-india',
  title: 'Community Living Culture in India: How Shared Homes Build Real Friendships',
  seoTitle: 'Community Living in India: Friendships in Shared Homes',
  metaDescription:
    'The social side of PG life: festivals in shared homes, kitchen etiquette, resolving roommate conflicts, introvert survival and how StayEg connects residents.',
  excerpt:
    'Beyond rent savings, India\'s PG culture quietly builds friendships: festivals in shared homes, kitchen politics, conflict repair and the introvert\'s survival guide. Here is the social side of shared living — and how StayEg\'s community feed helps.',
  category: 'Tenants',
  tags: ['community living', 'PG culture', 'roommates', 'festivals', 'co-living', 'friendship'],
  keywords: [
    'community living India',
    'PG life culture',
    'roommate friendship',
    'shared housing etiquette',
    'festivals in PG',
    'co-living community India',
    'introvert shared housing',
    'PG kitchen etiquette',
  ],
  readMinutes: 11,
  publishedAt: '2026-11-14',
  updatedAt: '2026-12-03',
  accent: 'violet',
  icon: 'users',
  blocks: [
    {
      kind: 'lead',
      text:
        'Ask anyone who has spent a few years in Indian cities what they actually remember about their PG years, and the answer is almost never the furniture. It is the Diwali when six strangers strung lights in a corridor; the friend who sat up through a bad result; the kitchen arguments that became running jokes. Shared housing is India\'s oldest housing hack for affordability — but its quieter export is community. This piece is about that social side: how shared homes turn strangers into networks, what etiquette keeps the peace, how conflicts get repaired, what life is like for introverts, and how StayEg\'s community feed is trying to make all of it easier to find.',
    },
    { kind: 'h2', text: 'The social side of PG life: India\'s oldest housing hack' },
    {
      kind: 'p',
      text:
        'Shared living in India long predates the word co-living. Students boarding near colleges, apprentices occupying rooms behind workshops, early-career workers crowding into flats near mill districts — the paying guest format grew from a simple bargain: share the roof, split the cost, keep the flexibility. What economics started, sociology finished. Living with people from other states, languages and food habits turned PGs into small, involuntary seminars in coexistence, decades before anyone marketed diversity as a feature. The format survived because it worked twice: it made cities affordable, and it made them navigable for newcomers with no local family.',
    },
    {
      kind: 'p',
      text:
        'That second function deserves more credit than it gets. Moving to a new city alone is one of modern India\'s most common and most quietly difficult experiences — the fresh graduate landing in Bengaluru, the nurse transferring to a new hospital belt, the aspirant arriving for a year of preparation. A good PG does something a solo flat never does: it hands you a ready-made micro-community on day one. Someone knows which doctor is open on Sunday, which auto driver is fair, which corner serves acceptable filter coffee. That information network is invisible in any listing, and it is often the difference between a city that feels hostile and one that feels like home within a month.',
    },
    {
      kind: 'infographic',
      title: 'What shared living quietly provides',
      caption: 'The non-rent value of PG life, as residents describe it',
      stats: [
        { value: 'Day 1', label: 'A ready-made micro-community on arrival' },
        { value: '3 meals', label: 'Shared daily, usually included in rent' },
        { value: '15–30 days', label: 'Typical notice period, keeping rooms and friendships fluid', note: 'Confirm your agreement\'s number' },
        { value: '2,400+', label: 'Bangalore PG listings on StayEg', note: 'Each property a small community of its own' },
        { value: 'Zero', label: 'Brokerage on StayEg, leaving more budget for living' },
        { value: '365', label: 'Days of company on tap — participation optional' },
      ],
    },
    { kind: 'h2', text: 'Festivals in shared homes: the culture that builds itself' },
    {
      kind: 'p',
      text:
        'No policy creates PG festival culture; it assembles itself. Someone brings sweets back from a home visit, and suddenly the floor has a reason to gather. Diwali turns corridors into lighting projects negotiated between vegetarians and firecracker fans; Onam gets a flower carpet drawn on newspaper because someone\'s mother sent instructions over video call; Eid means the whole floor eats from one kitchen that afternoon; Christmas, Pongal, Durga Puja — every Indian festival eventually finds its way into a shared home, usually organised by whoever misses it most. Participation is the ticket, and the ticket is cheap: help hang the lights, and you are in.',
    },
    {
      kind: 'p',
      text:
        'These small celebrations do real social work. They give shy tenants a low-stakes way to join in, they turn food habits from friction points into showcases — the Bengali tenant\'s sweets, the Keralite\'s payasam — and they create the shared memories that convert roommates into friends. Operators who understand this leave room for it: a common hall that can hold a gathering, a kitchen tenants may use for festival cooking, a notice board where plans form. If you are evaluating PGs, ask what last year\'s Diwali looked like there. The answer tells you whether the property is a building with rooms in it, or a community with a roof on it.',
    },
    {
      kind: 'list',
      items: [
        'The corridor Diwali: shared lamps, one compromise on crackers, everyone\'s sweets on one table',
        'Regional New Years as potluck days — Pongal, Baisakhi, Poila Baishakh and friends',
        'Onam flower carpets drawn in the common hall with whatever the market had',
        'Eid and Christmas meals where the whole floor eats from one kitchen',
        'Birthday protocols: the midnight cake, the inevitable photo, the next-day mess joke',
        'Exam-season solidarity: whoever cooks during internals, cooks for the floor',
      ],
    },
    {
      kind: 'quote',
      text: 'Nobody remembers the rent they paid. Everybody remembers who they ate with.',
      attribution: 'The unofficial history of every PG',
    },
    { kind: 'h2', text: 'Kitchen etiquette: the unspoken constitution' },
    {
      kind: 'p',
      text:
        'Every shared home eventually drafts a constitution, and it is written in the kitchen. The frictions are universal and small: the labelled curd that disappears, the pan left to soak into next week, the last cup of milk at midnight, the burner someone monopolises during the dinner rush. No lease covers any of this. What works instead is a set of norms so boring they almost feel silly to discuss — and discussing them anyway is exactly what separates the floors that function from the ones that seethe. The good news: kitchen etiquette is learnable in an afternoon, and observing it is the fastest way to earn a shared home\'s trust.',
    },
    { kind: 'h3', text: 'Reciprocity made visible' },
    {
      kind: 'p',
      text:
        'The deep principle underneath every kitchen rule is reciprocity made visible. Cook what you will clean; replace what you finish or announce it loudly; label what matters to you; take calls and meetings out of the common area; ask before borrowing anything with a name on it. Notice that none of these require closeness or friendship — they are simply the operating system that lets eight people with eight schedules use one stove. Tenants who follow them become the floor\'s quiet infrastructure, the people others voluntarily share food with. Tenants who do not end up technically correct and completely alone.',
    },
    {
      kind: 'list',
      items: [
        'Clean as you finish, not later — the sink is the floor\'s most contested territory',
        'Finished it? Replace it or announce it the same day',
        'Label personal food; respect every label you find',
        'Strong smells get the window open and a heads-up to the floor',
        'Late-night cooking stays quiet: lids gently, no blender after eleven',
        'Common supplies — oil, salt, chilli — work best on an announced shared refill plan',
        'Guests eat when the kitchen says yes, and help with the dishes when it does',
      ],
    },
    {
      kind: 'callout',
      variant: 'tip',
      title: 'Start the conversation in week one',
      text:
        'Do not wait for the first curd crisis. In your first week, propose the floor\'s kitchen norms over one shared meal: replacements, labelling, cleaning, late-night noise. Rules agreed before a conflict feel like teamwork; the same rules after it feel like an accusation.',
    },
    { kind: 'h2', text: 'Roommate conflict resolution: repairing without rupturing' },
    {
      kind: 'p',
      text:
        'Conflict in shared housing is not a system failure; it is the system working. Eight strangers sharing one kitchen, one Wi-Fi password and one bathroom schedule will generate friction the way any dense environment does — the only question is whether the friction gets repaired or accumulates. The floors that feel peaceful are not the ones without disagreements; they are the ones where disagreements are small, early and verbal. The pattern that corrodes shared homes is silence followed by explosion: three weeks of resentment compressed into one unbearable Tuesday, usually over something that could have been fixed in a sentence back in week one.',
    },
    { kind: 'h3', text: 'The repair conversation' },
    {
      kind: 'p',
      text:
        'The repair conversation has a reliable shape. Choose a calm moment, not the moment of irritation. Describe the behaviour, not the character — the plates left till morning, not the person who left them. State the impact once, plainly, and propose the fix in the same breath: can we try a rinsing rule, can music move to headphones after eleven, can we alternate who restocks the common supplies. Then let it go. Most roommate conflicts resolve exactly here. The ones that do not — genuine schedule incompatibility, cleanliness standards a decade apart — are better solved by involving the warden or owner as a neutral party, or as a last resort by changing rooms, than by months of cold war.',
    },
    {
      kind: 'steps',
      title: 'The roommate repair playbook',
      steps: [
        {
          title: 'Cool down first',
          text: 'Raise issues when you are calm, not at the moment of maximum irritation. Twenty-four hours of patience turns an accusation into a request.',
        },
        {
          title: 'Describe behaviour, not character',
          text: 'The dishes left till morning are the problem; the person is not careless by nature. Keep that distinction sharp in your wording and the conversation stays fixable.',
        },
        {
          title: 'Propose the fix in the same breath',
          text: 'Do not just flag the problem; offer the system — a rinsing rule, a headphones norm, a rotating restock. Concrete asks get concrete answers.',
        },
        {
          title: 'Give it a genuine chance',
          text: 'Habits take a couple of weeks to shift. Acknowledge improvement when you see it; positive feedback is the cheapest conflict-prevention tool in shared housing.',
        },
        {
          title: 'Escalate to a neutral, not to the floor',
          text: 'If it truly will not move, bring in the warden or owner. Campaigning to other tenants turns a two-person issue into a floor-wide split.',
        },
      ],
    },
    {
      kind: 'quote',
      text: 'In shared homes, the loud argument is rarely the problem. The unspoken one is.',
      attribution: 'Every warden, quietly',
    },
    { kind: 'h2', text: 'Introverts in shared housing: the honest survival guide' },
    {
      kind: 'p',
      text:
        'Much of the advice around co-living assumes an extrovert customer — community events, shared dinners, corridor banter. Introverts need a different framing, because the goal is not to become the loudest voice on the floor; it is to get genuine value from shared living while keeping the solitude that keeps you sane. Shared housing is fully compatible with introversion, because the micro-community it provides works quietly. The neighbour who tells you which doctor is open on Sunday does not require you to be charming; they require you to be present, fair in the kitchen and occasionally willing to say yes.',
    },
    { kind: 'h3', text: 'Design your participation' },
    {
      kind: 'p',
      text:
        'Design your participation deliberately instead of drifting. Choose your yeses: one shared meal a week may be enough; festival participation pays disproportionate social dividends for minimal time; headphone norms and a closed door are universally understood signals — use them without guilt. Invest in one or two real connections rather than performing friendliness across the whole floor; in most PGs, one reliable ally covers most of what a newcomer actually needs. And when the floor gets loud beyond tolerance, the fix is logistical, not personal: a room change, a quieter property, or simply an honest word with the warden. Solitude is a need; shared housing is a tool. With small design choices, they fit together fine.',
    },
    {
      kind: 'callout',
      variant: 'info',
      title: 'For the quiet ones',
      text:
        'Presence beats performance in shared homes. You do not have to host, chat daily or attend everything. Fair kitchen habits, a festival appearance now and then and one dependable friendship will earn you the real benefits of community — without draining the energy you need for your actual life.',
    },
    {
      kind: 'p',
      text:
        'Operators increasingly understand this spectrum too. The better co-living spaces build gradients instead of demands: common areas you can pass through without engaging, events that are opt-in rather than policed, quiet floors for heavy sleepers and readers. When you evaluate a PG, notice whether the property has a version of belonging that suits your temperament. A community that only works for extroverts is a club; a community with room for the quiet ones is a home. Our guide for working professionals covers how schedules and social energy interact in shared housing, from the night-shift angle.',
    },
    { kind: 'h2', text: 'How StayEg\'s community feed helps residents connect' },
    {
      kind: 'p',
      text:
        'The hardest part of PG community has always been discovery, not desire: everybody wants the flatmate who plays guitar, the running partner at six in the morning, the person who knows where the cheapest monthly bus pass is sold — but there has never been a way to find them beyond corridor luck. StayEg\'s community feed is built for exactly that discovery layer. Inside the platform, residents can post and see what is happening around their stay — a lost-and-found note, a shared-cab call for the airport at five in the morning, a cricket match forming for Sunday, a study group that three tenants on different floors happen to be attempting.',
    },
    {
      kind: 'p',
      text:
        'The feed changes the social math of a property in quiet ways. New joiners find their first connections before the loneliness week arrives; interests surface that corridor small-talk never reveals; small practical asks — a borrowed iron, a split grocery order, a second pair of hands for furniture shifting — find takers in minutes instead of days. Combined with StayEg\'s other tenant-side rails — QR-based check-in, owner-approved move-ins, KYC verification, digital rent records and an AI assistant for day-to-day questions — the community feed rounds out the picture: a PG platform that treats residents as people in a network, not just names on a rent roll. StayEg ships feature improvements continuously, with feature lock notices shown while something is being polished, and your feedback inside the app shapes what the feed becomes.',
    },
    {
      kind: 'cta',
      title: 'Join the community side of PG living',
      text: 'StayEg is free for tenants: explore 2,400+ Bangalore PGs, enquire directly with owners at zero brokerage, and use the community feed to find your people — from Sunday cricket to shared cabs — once you check in.',
      target: 'community',
      label: 'Explore the StayEg community',
    },
    { kind: 'h2', text: 'The last word: shared homes make cities humane' },
    {
      kind: 'p',
      text:
        'India\'s cities run on shared homes the way engines run on fuel — quietly, constantly, mostly unthanked. The PG you choose for its rent will hand you, if you let it, a network: the festival corridors, the kitchen constitution, the repaired conflicts, the one good friend who makes a strange city navigable. None of it is guaranteed; all of it is available. Choose properties where community is possible, practise the small etiquette that makes it probable, and give a little more than you take in the common spaces. The rent buys the room. What you build inside it is the part you keep.',
    },
  ],
  faqs: [
    {
      q: 'How do PG roommates become real friends?',
      a: 'Through repetition and small reciprocity: shared meals, festival participation, fair kitchen habits and the odd favour. Friendship in shared homes is rarely instant; it compounds from months of predictable, decent behaviour on both sides.',
    },
    {
      q: 'What is proper kitchen etiquette in a shared PG?',
      a: 'Clean what you use immediately, replace or announce anything you finish, label personal food, keep late-night cooking quiet and ventilate strong-smelling cooking. Discuss the norms in week one rather than after the first conflict.',
    },
    {
      q: 'How do you handle a difficult roommate without drama?',
      a: 'Raise the specific behaviour calmly and privately, describe the impact once, propose a concrete fix and give it a couple of weeks. If nothing shifts, involve the warden or owner as a neutral party rather than campaigning to other tenants.',
    },
    {
      q: 'Can introverts be happy in PG or co-living accommodation?',
      a: 'Yes, with deliberate choices: opt into one or two shared rituals, invest in a single reliable connection, use headphones and door signals without guilt, and pick properties with quiet floors or opt-in events. Presence, not performance, earns community benefits.',
    },
    {
      q: 'Do people celebrate festivals in PGs?',
      a: 'Constantly, and organically — corridor Diwalis, Onam flower carpets, Eid and Christmas meals from one kitchen, regional New Year potlucks. Whoever misses the festival most usually organises it, and helping with preparations is the easy entry ticket.',
    },
    {
      q: 'What is the difference between co-living and a traditional PG?',
      a: 'They overlap heavily. Co-living is a branded, professionally managed version of shared housing with events and design; traditional PGs vary from family-run homes to large operators. Both are licence-style stays with furnished rooms and short notice periods.',
    },
    {
      q: 'How does the StayEg community feed work?',
      a: 'After you check in through the platform, the community feed lets residents post and discover what is happening around their stay — shared cabs, lost-and-found, sports groups, study circles and everyday practical asks. It is included free for tenants.',
    },
    {
      q: 'What should I look for in a PG if community matters to me?',
      a: 'Visit in the evening to read the floor\'s social rhythm, ask what last year\'s festivals looked like, check whether common areas invite gathering, and read tenant reviews mentioning friendliness. Roommate matching and an active resident network are strong signals.',
    },
  ],
  internalLinks: [
    { slug: 'working-professionals-coliving-guide', anchorText: "Working Professionals' Guide to Co-Living and PGs" },
    { slug: 'student-pg-guide-bangalore', anchorText: 'Student PG Guide for Bangalore' },
    { slug: 'pg-living-guide-bangalore-2026', anchorText: 'PG Living in Bangalore: The Complete Guide for 2026' },
    { slug: 'history-of-pg-living-india', anchorText: 'The History of PG Living in India' },
    { slug: 'future-of-coliving-india-2030', anchorText: 'The Future of Co-Living in India by 2030' },
  ],
  externalLinks: [
    { label: 'Co-living — Wikipedia', url: 'https://en.wikipedia.org/wiki/Co-living', description: 'Overview of the shared-housing movement this piece sits inside.' },
    { label: 'Roommate — Wikipedia', url: 'https://en.wikipedia.org/wiki/Roommate', description: 'Research and dynamics of sharing living space.' },
    { label: 'Hostel — Wikipedia', url: 'https://en.wikipedia.org/wiki/Hostel', description: 'The other classic shared-lodging format, for comparison.' },
    { label: 'India — Wikipedia', url: 'https://en.wikipedia.org/wiki/India', description: 'Country context for regional festivals and migration.' },
    { label: 'Bengaluru — Wikipedia', url: 'https://en.wikipedia.org/wiki/Bengaluru', description: 'The migration city where much of this culture plays out.' },
    { label: 'Koramangala — Wikipedia', url: 'https://en.wikipedia.org/wiki/Koramangala', description: 'Neighbourhood famous for young-professional shared living.' },
    { label: 'Indiranagar — Wikipedia', url: 'https://en.wikipedia.org/wiki/Indiranagar', description: 'Social, walkable hub of Bangalore co-living culture.' },
    { label: 'Digital India — Wikipedia', url: 'https://en.wikipedia.org/wiki/Digital_India', description: 'Programme context for digital community platforms.' },
    { label: 'Startup India — Wikipedia', url: 'https://en.wikipedia.org/wiki/Startup_India', description: 'Startup-era context for new-city migration and co-living.' },
    { label: 'Lodging — Wikipedia', url: 'https://en.wikipedia.org/wiki/Lodging', description: 'Broad overview of lodging types and shared accommodation.' },
  ],
};
