import type { BlogPostData } from '../types';

/**
 * OWNER VOICES — vendors, software pricing and the daily cost of running a
 * PG. Founder field notes from Bengaluru. First names only, per owners'
 * request. Founder voice + StayEg research.
 */
export const ownerVoicesVendorsSoftware: BlogPostData = {
  slug: 'owner-voices-vendors-software-and-running-costs',
  title: 'Owner Voices: The Cook Quit, the Geyser Leaked, and the Software Quoted Per Bed',
  seoTitle: 'PG Owners on Vendors, Staff and Overpriced Software | StayEg',
  metaDescription:
    'Bengaluru PG owners on finding reliable vendors, losing staff overnight, and PG software priced per bed with setup fees. Founder field notes — and the free alternative.',
  excerpt:
    'From StayEg founder field notes in Bengaluru: the vendor hunt that never ends, staff who leave mid-month without notice, and management software that quotes per bed, per month, with setup fees — while the owner is still running the PG on a notebook and a WhatsApp group.',
  category: 'PG Owners',
  tags: ['PG vendors', 'PG software', 'PG owners', 'testimonials', 'StayEg research'],
  keywords: [
    'PG vendor management',
    'PG management software price',
    'PG staff problems',
    'cook for PG Bangalore',
    'PG owner operations',
    'PG software per bed pricing',
    'StayEg vendor directory',
    'PG maintenance vendors',
  ],
  readMinutes: 11,
  publishedAt: '2026-12-04',
  updatedAt: '2026-12-04',
  accent: 'violet',
  icon: 'package-check',
  blocks: [
    {
      kind: 'lead',
      text:
        'The third instalment of our owner voices is the one I nearly titled "Nobody Pictures This Part". Everyone imagines a PG owner\'s job is collecting rent. The owners I met during the StayEg field research painted a different job: recruiting a cook twice a season, hunting an electrician who actually answers his phone, negotiating with a plumber mid-leak, and — in between all of it — sitting through software demos that quoted "per bed per month" like the owner is buying insurance. First names only, no identifying details, as always. This is what running the machine actually costs.',
    },
    {
      kind: 'quote',
      text: 'StayEg founder field notes · Bengaluru. Owner stories are shared with first names only and without identifying details, at their request.',
      attribution: 'StayEg Research, December 2026',
    },
    { kind: 'h2', text: 'Mahesh, North Bengaluru — "Cook chala gaya. Ten days of parcels. Tenants wrote it in reviews."' },
    {
      kind: 'p',
      text:
        'Mahesh\'s cook — with him for years — left overnight for a better-paying canteen job. No notice, no replacement lined up, and Mahesh discovered that a PG with paying tenants and no cook is a house on fire you cannot see. For ten days he ordered food parcels from a nearby restaurant: quality dropped, menu repetition set in, and two tenants mentioned "food went bad after the old cook left" in public reviews. Those reviews are now the first thing a stranger reads. The vacancy he patched in ten days cost him months of reputation.',
    },
    {
      kind: 'p',
      text:
        'His vendor story was the same shape. The "electrician" was a man whose number lived only in Mahesh\'s phone. When that man was busy, Mahesh asked other owners — who guard their good contacts like family jewels, because everyone has been burned by the bad ones. "There is no directory for this," Mahesh said, and that sentence is literally true. India\'s PG industry runs on a vendor network that exists nowhere except in WhatsApp forwards and memory.',
    },
    {
      kind: 'quote',
      text: 'The good electrician has more demand than Bengaluru has PGs. The bad one answers on the first ring. Guess which one I get.',
      attribution: 'Mahesh, PG owner, Bengaluru (first name shared at his request)',
    },
    { kind: 'h2', text: 'Renuka, South Bengaluru — "The software wanted more per bed than I spend per head on breakfast."' },
    {
      kind: 'p',
      text:
        'Renuka runs a compact, well-kept house. She tried, sincerely, to go digital. What she got were demos and quotes: a per-bed monthly fee, an implementation or "onboarding" charge, premium features — complaints, receipts, vendor lists — locked behind higher tiers, and annual contracts payable upfront. She did the arithmetic in front of me: across her bed count, the software would cost more per month than she spends feeding each tenant breakfast. And the feature she most needed — a simple complaint log — was in the expensive tier. "I said I will continue with my notebook," Renuka told me. "The notebook never asked for an annual contract."',
    },
    {
      kind: 'p',
      text:
        'The pricing pattern she described was consistent across owners: price attached to beds (punishing exactly the growth a platform should want), setup fees before any value is seen, and the owner\'s most urgent problems — complaints, rent records, vendor coordination — sitting behind the highest tier. One owner showed me a proposal where "WhatsApp integration" was an add-on. WhatsApp integration. For a PG owner. As a paid add-on.',
    },
    {
      kind: 'infographic',
      title: 'What owners reported being quoted for "PG management software"',
      caption: 'Patterns heard during StayEg founder field research, Bengaluru 2026',
      variant: 2,
      stats: [
        { value: 'Per bed', label: 'The most common pricing unit quoted', note: 'Your growth is their meter' },
        { value: 'Setup fee', label: 'Charged before a single bed is managed', note: 'Value after payment, not before' },
        { value: 'Complaints', label: 'The most-needed feature owners found locked', note: 'In higher tiers' },
        { value: 'Annual', label: 'Typical contract length demanded upfront', note: 'With cancellation friction' },
        { value: 'Notebook', label: 'Where most owners actually still run the house', note: 'Free, trusted, zero onboarding' },
        { value: '₹0', label: 'What StayEg charges for the owner toolkit', note: 'Rent, receipts, complaints, staff — included' },
      ],
    },
    { kind: 'h2', text: 'Imran, East Bengaluru — "My staff register is a school notebook. My vendor list is my memory."' },
    {
      kind: 'p',
      text:
        'Imran is the owner every tenant wants — responsive, warm, present. His operations, though, run entirely on memory and a school notebook: cleaning staff marked with a tick, repair expenses in the margin, vendor names in the back pages. The notebook works until it does not — until a staff member asks "did I get last month\'s advance?", until a plumber overcharges and there is no history to check against, until Imran travels and nobody at the property knows which vendor handles what. He knows the notebook era has to end. He was simply not willing to end it by renting a dashboard he does not own.',
    },
    {
      kind: 'p',
      text:
        'Listening to Imran, I understood something fundamental about why PG owners stay offline: it is not stubbornness or age. It is that every digitisation offer they have seen so far asks them to pay first, learn a new system, sign a contract — for tools that should be as free as the problem is common. A notebook never billed anyone. If software wants to replace it, software has to be worth more than zero rupees, not less than trust.',
    },
    { kind: 'h2', text: 'The three operational gaps every owner described' },
    {
      kind: 'list',
      title: 'What the field research kept hearing, in order of desperation',
      items: [
        'A dependable way to find, record and reach vendors — electricians, plumbers, cleaners, cooks — with service history, not just phone numbers.',
        'A staff record that survives staff turnover: who works on which floor, what was paid, what advance is outstanding.',
        'A complaint log tenants trust — because reputation now lives in public reviews, and an unanswered geyser becomes a star rating.',
      ],
    },
    {
      kind: 'p',
      text:
        'This is exactly the toolkit StayEg ships free in the owner dashboard: complaints arrive as trackable tickets with status and history instead of whispers in a corridor; staff and worker records live in the dashboard with payment and advance trails; vendor management keeps names, trades and service notes in one place instead of one phone. And the rent-and-receipt engine covered in our earlier owner-voices post runs on the same free core. No per-bed meter. No locked complaint log. No onboarding invoice before you have felt any value — because the value has to be felt before any sensible owner would ever pay for anything.',
    },
    {
      kind: 'table',
      title: 'Notebook era vs StayEg owner dashboard',
      head: ['Daily reality', 'The notebook answer', 'The StayEg answer'],
      rows: [
        ['Cook or cleaner quits', 'Hunt by asking around; notebook has no pipeline', 'Staff records with roles and history; replacement faster'],
        ['Geyser leaks at 7am', 'One known plumber\'s number, or a stranger', 'Vendor management: trades, contacts, service notes'],
        ['Tenant complains about WiFi', 'A corridor conversation, easily forgotten', 'A complaint ticket with status tenants can see'],
        ['"Did I get the advance?"', 'Flip pages, hope the note exists', 'Staff payment trail in the dashboard'],
        ['Month-end accounts', 'Margins and ticks, reconciled by memory', 'Rent, receipts and complaints on one screen'],
      ],
    },
    {
      kind: 'callout',
      variant: 'success',
      title: 'The honest pricing promise',
      text:
        'StayEg\'s owner toolkit — listing, claim, rooms and beds, rent tracking with receipts, complaint management, staff and vendor records — is free. Not per bed. Not per feature. Not behind an annual contract. Founding owners keep it free; that is the deal the field research built.',
    },
    {
      kind: 'p',
      text:
        'Mahesh has since put his rooms and beds into the dashboard and says the next cook change will not surprise him the way the last one did. Renuka moved her complaint log off the notebook. Imran, in his words, "finally bought a second notebook — for personal things." These are small sentences. They are also, precisely, the transformation.',
    },
    {
      kind: 'cta',
      title: 'The owner toolkit that never asks per bed',
      text: 'Complaints, staff, vendors, rent and receipts — free on StayEg. Run the machine without renting the dashboard.',
      target: 'claim',
      label: 'Claim Your PG & Explore Free Tools',
    },
  ],
  faqs: [
    {
      q: 'How much does PG management software cost in India?',
      a: 'Owners in StayEg field research reported quotes structured as per-bed monthly fees plus setup or onboarding charges, annual contracts, and premium features such as complaint management locked behind higher tiers. StayEg takes the opposite approach: the owner toolkit is free, with no per-bed metering and no locked essentials.',
    },
    {
      q: 'How do PG owners find reliable vendors like electricians, plumbers and cooks?',
      a: 'Today, mostly through memory, WhatsApp forwards and other owners\' guarded recommendations — which is why good vendors are invisible and bad ones are unavoidable. StayEg gives owners a vendor management space to keep trades, contacts and service history in one place, and a staff record that survives turnover.',
    },
    {
      q: 'What happens to a PG when the cook leaves suddenly?',
      a: 'Owners described ten or more days of parcel food, quality drops, tenant complaints and public reviews that damage occupancy for months. The protection is preparedness: recorded staff roles and a vendor list with food suppliers make the recovery days, not weeks.',
    },
    {
      q: 'Is free PG management software actually usable?',
      a: 'It depends on what "free" hides. Some tools free-tier the essentials and meter by bed. StayEg\'s free core includes the things owners said they need most: listing and claiming, rooms and beds, rent tracking with instant digital receipts, complaint tickets, staff and vendor records.',
    },
    {
      q: 'Why do PG owners still use notebooks if software exists?',
      a: 'Because every digitisation offer so far has asked them to pay first, learn a new system and sign a contract. A notebook is free, trusted and zero-onboarding. Any software that wants to replace it must be free enough to try without risk — which is exactly how StayEg is built.',
    },
  ],
  internalLinks: [
    { slug: 'pg-owner-digital-transformation', anchorText: 'PG owner digital transformation' },
    { slug: 'pg-rent-collection-tracking-guide', anchorText: 'PG rent collection and tracking guide' },
    { slug: 'digital-rent-receipts-invoices-guide', anchorText: 'digital rent receipts and invoices guide' },
    { slug: 'owner-voices-rent-that-never-comes-on-time', anchorText: 'owner voices: the rent chase' },
    { slug: 'qr-check-in-modern-pg-management', anchorText: 'QR check-in for modern PG management' },
  ],
  externalLinks: [
    {
      label: 'Google Business Profile',
      url: 'https://www.google.com/business/',
      description: 'Free presence on Search and Maps — where most tenant discovery already happens before any paid tool.',
    },
    {
      label: 'Startup India, Government of India',
      url: 'https://www.startupindia.gov.in/',
      description: 'The national startup ecosystem StayEg is part of — building for Indian small businesses like PG owners.',
    },
    {
      label: 'National Consumer Helpline, Government of India',
      url: 'https://consumerhelpline.gov.in/',
      description: 'Official grievance channel for service disputes, including overcharging by vendors or providers.',
    },
  ],
};
