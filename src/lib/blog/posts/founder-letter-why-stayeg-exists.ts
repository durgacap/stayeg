import type { BlogPostData } from '../types';

/**
 * FOUNDER LETTER — why StayEg exists, told from the field research that
 * produced the owner and tenant voices. Weaves both sides into the founding
 * promise: free for owners, zero brokerage for tenants, honest for everyone.
 */
export const founderLetterWhyStayegExists: BlogPostData = {
  slug: 'founder-letter-why-stayeg-exists',
  title: 'A Letter from the Founder: Why StayEg Exists — and Why It Is Free',
  seoTitle: 'Founder Letter: Why StayEg Exists and Why It Is Free',
  metaDescription:
    'StayEg founder Durga Prasad on months of field research with Bengaluru PG owners and tenants — the ₹15k agency trap, the rent chase, the booking games — and the platform built to end them, free.',
  excerpt:
    'I did not start StayEg with a spreadsheet. I started it in PG lobbies and tenant balconies across Bengaluru, listening. This letter is what I heard, what we built because of it, and why the platform is free for owners and zero-brokerage for tenants. This is the honest version.',
  category: 'StayEg',
  tags: ['founder letter', 'StayEg', 'PG owners', 'tenants', 'zero brokerage'],
  keywords: [
    'StayEg founder',
    'why StayEg is free',
    'PG platform India',
    'zero brokerage PG platform',
    'free PG listing',
    'PG startup Bangalore',
    'StayEg mission',
    'Durga Prasad StayEg',
  ],
  readMinutes: 9,
  publishedAt: '2026-12-04',
  updatedAt: '2026-12-04',
  featured: true,
  accent: 'cyan',
  icon: 'rocket',
  blocks: [
    {
      kind: 'lead',
      text:
        'Dear owner, dear tenant, dear friend who has lived in a PG or runs one — this letter is overdue. Everyone keeps asking why StayEg is free, what the catch is, and who is paying for what. The honest answer starts in a plastic chair in a PG kitchen in Bengaluru, with a man telling me about the fifteen thousand rupees he paid an agency for nothing. Let me tell you how that chair became a company.',
    },
    {
      kind: 'quote',
      text: 'I did not find a market gap. The market gap found me — it was sitting across the table, telling me what it had paid for nothing.',
      attribution: 'Durga Prasad, Founder, StayEg',
    },
    { kind: 'h2', text: 'The chair in the kitchen' },
    {
      kind: 'p',
      text:
        'Before StayEg, I did what I recommend every founder do: I went where the work happens. I sat with owners in their kitchens while the cook chopped for thirty. I sat with tenants on balconies with two suitcases still unpacked. I asked owners one question — "how do you fill your beds?" — and tenants one question — "what did it cost you to find this place?" I kept my mouth shut and my notebook open. The notes became the three owner-voices posts and two tenant-voices posts on this blog; the people in them gave me their first names and their pain, and asked for nothing in return except that something change.',
    },
    {
      kind: 'p',
      text:
        'An owner near Electronic City who paid for a "complete online listing package" — Google Maps setup, photos, review support — and received a listing with the wrong address and photos of a kitchen that was not his. A woman running her late husband\'s PG who called a twelve-thousand-rupee listing charge "wasted food money". An owner whose best vendor lives only in his phone\'s contact list. A tenant whose geyser died on a Monday and got four reports and ten days of cold showers. A student who paid an advance online for a bed that was handed to someone else, with no record anywhere. A professional who heard "no brokerage" on every board and paid a month\'s rent to a man who "helped him find" what he had already found.',
    },
    {
      kind: 'p',
      text:
        'I want you to notice, as I finally did, that these are two halves of the same wound. The owner pays intermediaries to be found by tenants who are already searching. The tenant pays intermediaries to be introduced to owners who already want them. The bed and the person looking for the bed are standing in the same city, often the same neighbourhood — and there is an invoice between them. Not once, in months of listening, did I meet the villain of the story. I met a structure. The structure bills both sides for the distance between them, and the distance was never real.',
    },
    {
      kind: 'infographic',
      title: 'What the field research heard, and what StayEg does about it',
      caption: 'The whole thesis in one table of promises',
      variant: 2,
      stats: [
        { value: '₹10–15k', label: 'What owners were quoted for listing setups', note: 'StayEg listing and claim: free' },
        { value: '1 month\'s rent', label: 'Broker commission per filled bed', note: 'StayEg booking: zero brokerage, both sides' },
        { value: '4 reports', label: 'One geyser, ignored, in screenshots', note: 'StayEg complaints: trackable tickets, visible status' },
        { value: 'Notebook', label: 'Where rent, staff and vendors actually live', note: 'StayEg dashboard: rent, receipts, staff, vendors — free' },
        { value: '9 PGs', label: 'PGs a tenant toured in one Sunday', note: 'Honest listings, written rules, real photos, reviews' },
        { value: '₹0', label: 'What either side pays to start', note: 'This is not a trial. It is the deal.' },
      ],
    },
    { kind: 'h2', text: 'So why is StayEg free?' },
    {
      kind: 'p',
      text:
        'Because of when we are. Every owner I met had already paid somebody — an agency, a "boost", a software quote priced per bed. Every tenant had already paid somebody — a broker, a "holding charge", an advance that evaporated. If StayEg arrived as the next invoice in that line, we would be indistinguishable from the structure we were built to end. The founding owners who claim their PGs keep the owner toolkit free: listing, rooms and beds, rent tracking with digital receipts, complaint management, staff and vendor records. Tenants pay no brokerage and no booking fee, ever, because the tenant paying to find a home is the part of this industry I refuse most.',
    },
    {
      kind: 'p',
      text:
        'I am not pretending a company runs on air. What I am telling you is that we chose to earn trust before revenue — to let the free side prove itself in occupancy, receipts and calmer houses, so that when we eventually charge for genuinely new value, nobody will have to take it on faith. That is not a business-model confession; it is a sequencing choice. Trust first. Then, together, we will see.',
    },
    { kind: 'h2', text: 'What we built, in one honest paragraph' },
    {
      kind: 'p',
      text:
        'Owners claim their real property and list it with real photos, written rent, deposit and house rules — the listing a stranger can trust without a visit. Tenants search Bengaluru PGs with zero brokerage, see bed availability instead of vibes, and book free with a record on both sides. Inside a house, complaints become trackable tickets with a status tenants can see and owners answer in a dashboard, not a corridor. Rent runs on one cycle date with automatic reminders and instant digital receipts both sides keep. Staff, vendors and service history live in the owner dashboard instead of a notebook\'s back pages. Reviews run both ways, so honest houses outrank photogenic ones. That is the whole product. It is not exotic. It is the table stakes this market never had a reason to build — until it was built by someone whose incentive was the tenant\'s trust, not the middle of the transaction.',
    },
    { kind: 'h2', text: 'What I ask of you' },
    {
      kind: 'p',
      text:
        'If you run a PG — even one bed of one — claim it on StayEg and see your own listing the way a tenant sees it. It costs you nothing and it is yours. If you are looking for a PG, search the directory, read the reviews, book free, and keep your advance attached to a real bed. And if you have a story like the ones in our owner and tenant voices posts, send it to me through the feedback page in the app; the field notes continue, and the next version of this platform is being written by the people in those chairs. I am asking for your honesty, not your money. The money was the old way.',
    },
    {
      kind: 'quote',
      text: 'The bed and the person looking for the bed were never far apart. We are just removing the invoice that stood between them.',
      attribution: 'Durga Prasad, Founder, StayEg',
    },
    {
      kind: 'callout',
      variant: 'info',
      title: 'The founding promise, in three lines',
      text:
        'Owners: your listing, your rules, your rent — free, with the full owner toolkit. Tenants: zero brokerage, free booking, written rules, two-way reviews. Everyone: records instead of hearsay, receipts instead of screenshots, statuses instead of shrugs.',
    },
    {
      kind: 'steps',
      title: 'How to start today — both sides, five minutes',
      steps: [
        {
          title: 'Owners: claim your PG',
          text: 'Open the claim flow, find your property, verify, and publish your real photos, rent and rules. Your dashboard opens with rent, receipts, complaints, staff and vendors — all free.',
        },
        {
          title: 'Tenants: search before you tour',
          text: 'Open Explore, filter by your area and budget, and read the written rules and reviews first. Shortlist on the sofa; visit only the houses that already earned it.',
        },
        {
          title: 'Both: tell us the truth',
          text: 'Reviews and feedback flow both ways on StayEg. The next owner reading your honest words is deciding how honest to run their house. That is how a market cleans itself.',
        },
      ],
    },
    {
      kind: 'cta',
      title: 'Join the founding owners and first tenants',
      text: 'Claim your PG free, or search Bengaluru PGs with zero brokerage — and be part of the house this platform is building.',
      target: 'claim',
      label: 'Get Started — Free',
    },
  ],
  faqs: [
    {
      q: 'Who is the founder of StayEg?',
      a: 'StayEg was founded by Durga Prasad, who spent months of field research sitting with PG owners and tenants across Bengaluru before building the platform. The owner-voices and tenant-voices posts on this blog come directly from that research.',
    },
    {
      q: 'Why is StayEg free for PG owners?',
      a: 'Because owners in our research had already paid repeatedly — listing agencies charging ₹10,000–15,000 for what Google offers free, broker commissions of a month\'s rent per bed, software quoted per bed with locked essentials. StayEg gives the owner toolkit free to founding owners so trust is earned before any revenue conversation.',
    },
    {
      q: 'Does StayEg charge tenants brokerage or booking fees?',
      a: 'No. Tenants search and book on StayEg with zero brokerage and no booking fee. The tenant paying to find a home is the part of the industry StayEg exists to end.',
    },
    {
      q: 'How does StayEg make money if listings and booking are free?',
      a: 'The sequencing is deliberate: free first, so the platform proves itself in occupancy, receipts and calmer houses. When monetisation comes, it will be for genuinely new value — never a tax on visibility or a brokerage on a bed. No per-bed metering, no locked complaint log, no listing renewal.',
    },
    {
      q: 'What can PG owners and tenants do on StayEg?',
      a: 'Owners claim and list properties with real photos, written rent and rules, and manage rooms, beds, rent tracking with digital receipts, complaints, staff and vendors from a free dashboard. Tenants search with zero brokerage, see honest listings and reviews, book free with a record on both sides, and track complaints with visible status.',
    },
    {
      q: 'How can I share my PG story with the StayEg team?',
      a: 'Through the feedback page in the app. The founder\'s field research continues, and stories from owners and tenants shape both the blog and the product roadmap. First names only, identifying details never published.',
    },
  ],
  internalLinks: [
    { slug: 'owner-voices-empty-beds-despite-paying-agencies', anchorText: 'owner voices: empty beds despite paying agencies' },
    { slug: 'owner-voices-rent-that-never-comes-on-time', anchorText: 'owner voices: the rent that never comes on time' },
    { slug: 'owner-voices-vendors-software-and-running-costs', anchorText: 'owner voices: vendors, software and running costs' },
    { slug: 'tenant-voices-the-real-cost-of-finding-a-pg', anchorText: 'tenant voices: the real cost of finding a PG' },
    { slug: 'tenant-voices-when-your-pg-doesnt-listen', anchorText: 'tenant voices: when your PG does not listen' },
    { slug: 'why-stayeg-is-best-pg-platform', anchorText: 'why StayEg is the best PG platform' },
    { slug: 'how-stayeg-works-complete-tour', anchorText: 'how StayEg works — a complete tour' },
  ],
  externalLinks: [
    {
      label: 'Startup India, Government of India',
      url: 'https://www.startupindia.gov.in/',
      description: 'The national startup ecosystem StayEg is built within — Indian infrastructure for Indian housing problems.',
    },
    {
      label: 'Ministry of Housing and Urban Affairs, Government of India',
      url: 'https://mohua.gov.in/',
      description: 'Central reference for rental housing norms that StayEg follows on deposits, notice and records.',
    },
    {
      label: 'Google Business Profile',
      url: 'https://www.google.com/business/',
      description: 'Free Google visibility for PGs — the honest complement to claiming your listing on StayEg.',
    },
  ],
};
