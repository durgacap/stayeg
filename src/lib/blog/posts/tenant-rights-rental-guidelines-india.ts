import type { BlogPostData } from '../types';

/**
 * POLICY & SAFETY — general-knowledge tenant guidelines.
 * Covers licence-style stay vs registered lease, deposit refund norms,
 * notice periods, privacy in shared housing, dispute steps and
 * documentation habits. Includes a not-legal-advice disclaimer callout.
 * Deliberately stays at general-knowledge level: no invented section
 * numbers, no bill citations.
 */
export const tenantRightsRentalGuidelinesIndia: BlogPostData = {
  slug: 'tenant-rights-rental-guidelines-india',
  title: 'Tenant Rights in India: Rental Guidelines Every PG Resident Should Know',
  seoTitle: "Tenant Rights in India: A PG Resident's Guide",
  metaDescription:
    'General tenant guidelines for PG residents in India: deposits, notice periods, privacy, documentation and dispute steps — plain-English, not legal advice.',
  excerpt:
    'Deposits, notice periods, privacy, documentation and disputes — the general guidelines every PG resident in India should understand before signing anything. Plain-English orientation, not legal advice.',
  category: 'Policy & Safety',
  tags: ['tenant rights', 'rental guidelines', 'PG living', 'deposits', 'India', 'policy'],
  keywords: [
    'tenant rights in India',
    'PG tenant rights',
    'rental guidelines India',
    'PG deposit refund rules',
    'PG notice period rules',
    'renter rights shared housing',
    'tenant documentation checklist',
    'what to do in a rental dispute India',
  ],
  readMinutes: 13,
  publishedAt: '2026-11-16',
  updatedAt: '2026-12-03',
  accent: 'rose',
  icon: 'shield-check',
  blocks: [
    {
      kind: 'lead',
      text:
        'Nobody moves into a PG planning for a dispute. You move in for the location, the food, the price — and then one day the deposit is late, the notice terms turn out to be flexible only for the owner, or a lock gets changed while you are at work. Tenants who navigate these moments well are rarely legal experts; they are people who understood the basics before signing, kept simple records from day one, and followed a calm escalation path. This guide lays out those general guidelines in plain English for PG and shared-housing residents across India: what is typical, what is reasonable, what to document, and where to turn when something goes wrong.',
    },
    {
      kind: 'callout',
      variant: 'info',
      title: 'General information, not legal advice',
      text:
        'This article explains common rental practices and widely understood tenant protections in India at a general-knowledge level. Rental rules are largely governed by state-level laws and vary by state and by the type of agreement you sign. For any real dispute, consult a qualified lawyer or your state\'s official rent-dispute and consumer grievance mechanisms. Nothing here is legal advice.',
    },
    { kind: 'h2', text: 'First, know what kind of stay you are in' },
    {
      kind: 'p',
      text:
        'Most PG residents occupy a licence-style stay rather than a registered lease, and the difference shapes everything. A lease creates a tenancy with stronger statutory protections and longer notice structures; a licence-style arrangement — the standard PG format — grants you permission to occupy a space under agreed terms for a shorter, more flexible period. Neither format makes you powerless. Both are governed by what you signed, by general contract principles and by state-level rental frameworks. You can read a broad overview of how rent regulation is structured across Indian states on Wikipedia before digging into your own state\'s rules.',
    },
    {
      kind: 'p',
      text:
        'Practically, this means the document you sign at move-in is your primary protection — which is why reading it matters more in a PG than people assume. A one-page stay agreement that names the rent, deposit, notice period, meal plan, visitor rules and refund conditions is worth more than ten reassuring conversations. If an owner resists putting basic terms in writing, treat that resistance as information about how the entire stay will go. Owners who run professional operations document willingly; it protects them exactly as it protects you.',
    },
    {
      kind: 'table',
      title: 'Licence-style stay versus registered lease — the general picture',
      head: ['Aspect', 'Licence-style PG stay', 'Registered lease (flat rental)'],
      rows: [
        ['Typical term', 'Short and flexible; monthly or a few months', 'Commonly eleven months or longer'],
        ['Typical deposit', 'About one month of rent', 'Commonly two to three months or more'],
        ['Notice period', 'Commonly 15–30 days', 'Often one to three months'],
        ['Protections', 'Depend on the state framework and the agreement terms', 'Stronger, tenancy-specific protections in most states'],
        ['Common use', 'PGs, hostels, co-living', 'Independent flats and houses'],
      ],
    },
    {
      kind: 'p',
      text:
        'One more orientation point: geography matters. In India, rental law sits largely with the states, so the practical rules in Karnataka, Maharashtra, Tamil Nadu, Delhi and elsewhere differ in detail even where everyday norms — deposits around a month for PGs, short notice periods — feel similar. When you research your specific situation, anchor it to your state\'s framework rather than to a friend\'s experience in another city. General norms travel well; specific entitlements do not.',
    },
    { kind: 'h2', text: 'Deposits: the money that starts every argument' },
    { kind: 'h3', text: 'The receipt rule' },
    {
      kind: 'p',
      text:
        'The security deposit is where tenant-owner relationships most often fray, and the general norms are simple to state. In the PG segment, deposits around one month of rent are the widespread practice; flat rentals commonly run higher. What protects you is not the norm but the paperwork: a receipt stating the exact amount, the refund conditions and the timeline. Verbal promises evaporate; a signed or digital receipt does not. If you pay digitally, keep the transaction record. If you pay cash, insist on a written receipt with a signature — no exceptions, however friendly the conversation was.',
    },
    { kind: 'h3', text: 'Deductions and normal wear' },
    {
      kind: 'p',
      text:
        'Deductions are the second half of the deposit story. Reasonable deductions typically cover unpaid rent, unpaid utility dues, or actual damage beyond normal wear and tear — and the honest disagreement is usually about what normal wear means. Your move-in photographs are the defence. Walk the room on day one and photograph the walls, the mattress, the cupboard interiors, the bathroom fittings and anything already chipped or stained, with the date noted. Two minutes of photography converts an ugly argument into a quick comparison of two sets of pictures.',
    },
    {
      kind: 'list',
      items: [
        'Pay by a traceable method where possible; for cash, take a signed receipt every single time',
        'Get refund conditions and a timeline in writing before you pay, not after you announce you are leaving',
        'Photograph the entire room on day one, including existing damage',
        'Keep rent receipts or digital records for every payment until your deposit is refunded',
        'Report damage during the stay in writing, so it is never confused with damage you caused',
        'On move-out, do a joint walkthrough with the owner and photograph the room again',
      ],
    },
    {
      kind: 'callout',
      variant: 'tip',
      title: 'The photograph habit',
      text:
        'Day-one and move-out photos, taken calmly and completely, prevent the large majority of deposit disputes before they become disputes. Timestamp them, store them in one folder you can find, and mention them politely whenever a deduction is proposed.',
    },
    { kind: 'h2', text: 'Notice periods: leaving cleanly, being left cleanly' },
    {
      kind: 'p',
      text:
        'Notice periods protect both directions of the relationship, which is why they exist. The common PG norm sits in the fifteen-to-thirty-day range: you tell the owner in writing that you are leaving, and the same window typically applies if the owner needs the room back. What tenants should insist on is symmetry and writing. An agreement that demands a month of notice from you but lets the owner end the stay overnight is not a norm — it is a one-sided term you agreed to by not reading. Read the notice clause before signing, and negotiate it if it reads unevenly.',
    },
    { kind: 'h3', text: 'Execution matters more than the clause' },
    {
      kind: 'p',
      text:
        'Execution matters as much as the clause. Give notice through a channel that leaves a record — a message on the platform you booked through, an email, or a written note acknowledged with a reply — and state the exact last day, not just the month. Continue paying rent through the notice window even if you have stopped sleeping there, because abandoning the room early is the most common self-inflicted reason tenants forfeit deposits. When you leave, ask for a written confirmation that dues are clear and the deposit is due for refund; that single line prevents the slow-motion refund drift that frustrates so many departing tenants.',
    },
    {
      kind: 'infographic',
      title: 'The notice-and-move-out timeline',
      caption: 'The typical rhythm of a clean PG exit',
      stats: [
        { value: 'Day 0', label: 'Give written notice with your exact last day' },
        { value: '15–30 days', label: 'Common notice window in PG stays', note: 'Confirm your own agreement\'s number' },
        { value: 'Pay through', label: 'Rent continues during the notice window' },
        { value: 'Move-out day', label: 'Joint walkthrough plus timestamped photos' },
        { value: 'Get it written', label: 'A dues-cleared note and a refund date' },
        { value: 'Refund', label: 'Deposit returned per the agreed timeline', note: 'Follow up in writing if it slips' },
      ],
    },
    { kind: 'h2', text: 'Privacy in shared housing: what is reasonable to expect' },
    {
      kind: 'p',
      text:
        'Shared housing complicates privacy without erasing it. As a general expectation, your rented space — room, bed, cupboard — is yours for the duration of the stay, and entries should be for legitimate purposes: repairs you were told about, inspections agreed in advance, or genuine emergencies. Owners walking in unannounced without cause, or entering while you are away without any stated reason, fall outside what most reasonable agreements and expectations support. The fix is boring and effective: ask at move-in how entry works, and get the entry and visitor rules written into the agreement where both sides can point at them later.',
    },
    { kind: 'h3', text: 'Cameras, rules and even-handedness' },
    {
      kind: 'p',
      text:
        'Privacy also has a collective dimension in PGs. Common areas are genuinely common; cameras in common areas are widely accepted for safety, while cameras inside private rooms are not something a resident should ever accept. House rules on visitors, quiet hours and deliveries are normal and enforceable — but rules applied only to some tenants, or announced retroactively, are not. If you are unsure whether a rule is reasonable, the test is simple: is it written, is it applied to everyone, and did it exist when you agreed to stay? If any answer is no, raise it calmly and in writing.',
    },
    {
      kind: 'list',
      items: [
        'Your room and belongings are yours for the stay; entries need legitimate cause and, where possible, advance notice',
        'CCTV belongs in common areas for safety — never inside private rooms',
        'House rules should be written, known at move-in and applied evenly to every tenant',
        'Inspections and repairs are scheduled where practicable, not sprung on a working day',
        'Your documents and personal data are used for KYC and safety, not circulated',
        'You may ask for rule changes to be shared in writing before they apply to you',
      ],
    },
    {
      kind: 'callout',
      variant: 'warning',
      title: 'When the situation is bigger than a dispute',
      text:
        'If you ever face threats, physical intimidation, a lock-out while you are away, or your belongings being removed, treat it as a safety matter rather than a disagreement. Ensure your personal safety first, involve people you trust, and contact the police where appropriate. Documents and money matters can be sorted later; safety cannot.',
    },
    { kind: 'h2', text: 'Documentation: the habit that wins disputes before they start' },
    {
      kind: 'p',
      text:
        'Every strong tenant position rests on the same small pile of paper: the agreement you signed, the deposit receipt, your rent records, the move-in photographs and any written exchanges about rules or repairs. None of this is bureaucratic paranoia; it is five minutes of filing per month. Digital tenancy has made the habit dramatically easier — StayEg keeps rent records and receipts digital by default, so a year of clean payment history lives in one app instead of a drawer, and QR-based check-ins create a timestamped record that the stay itself was approved and real.',
    },
    {
      kind: 'p',
      text:
        'Documentation also disciplines your own communication, which is half of what disputes are made of. When something bothers you — a broken geyser, a rule applied unevenly, a deduction threat — write one short, polite message stating the fact and the request, and keep the reply. Written messages do two things at once: they create the record, and they slow conversations down enough that both sides stay reasonable. Most rental conflicts, reviewed later, are not disagreements about facts; they are disagreements about what was actually said. Written exchanges remove that entire category.',
    },
    {
      kind: 'checklist',
      title: 'The tenant document kit — build it in month one',
      items: [
        'Signed stay agreement or licence document, stored digitally and physically',
        'Deposit receipt stating amount, refund conditions and timeline',
        'Rent receipts or platform rent records for every payment',
        'Day-one room photographs, timestamped, in one folder',
        'House rules and the notice clause — screenshot or copy',
        'Written record of every repair request and the owner\'s response',
        'Emergency contacts: owner, one local contact, and the local police station number',
      ],
    },
    { kind: 'h2', text: 'Disputes: a calm escalation path' },
    {
      kind: 'p',
      text:
        'When a genuine dispute arrives — a withheld deposit, a sudden rule, an unfair deduction — resist the two failure modes: exploding in the corridor and quietly giving up. The productive path is a ladder, climbed one rung at a time. Start with a written summary of the issue and the outcome you are asking for; most disputes die at this rung because writing forces clarity on both sides. Give it a few days. Escalate only when a rung genuinely fails, and let each escalation be measured rather than emotional — decision-makers, including officials, respond better to organised tenants than to angry ones.',
    },
    {
      kind: 'steps',
      title: 'The dispute resolution ladder',
      steps: [
        {
          title: 'Write the issue down',
          text: 'One message: what happened, what the agreement says, what you are asking for, and by when. Attach photos or receipts if relevant. Keep the reply — or the silence, which is also a record.',
        },
        {
          title: 'Have one structured conversation',
          text: 'Meet or call once, calmly, with your documents in front of you. Restate the written position. Many owners settle the moment they realise the tenant\'s position is documented.',
        },
        {
          title: 'Involve a neutral third party',
          text: 'A residents\' association, a mutually respected common contact, or the platform you booked through. StayEg tenants can raise issues through the app, keeping the conversation inside a record both sides can see.',
        },
        {
          title: 'Use formal local mechanisms',
          text: 'If informal routes fail, look at your state\'s rent-dispute or consumer grievance channels, and local legal-aid options where available. Bring your document kit; organised paper is what these mechanisms are built to read.',
        },
        {
          title: 'Get advice for anything major',
          text: 'For significant amounts or complicated situations, spend an hour with a qualified lawyer before acting. Rental law is state-specific, and professional advice early is cheaper than mistakes later.',
        },
      ],
    },
    {
      kind: 'p',
      text:
        'Keep perspective on what disputes cost. Most PG deposit amounts, while meaningful to a young tenant, are smaller than the emotional and time cost of a prolonged fight — which is exactly why documentation and calm escalation work: they end most conflicts early, at the lowest possible rung. And when you are choosing your next stay, weigh how an owner behaves during a small disagreement far more heavily than how the lobby looks. Dispute behaviour is the truest due-diligence signal a prospective tenant can gather.',
    },
    {
      kind: 'quote',
      text: 'Renters do not win disputes by shouting harder. They win by having the receipt, the photograph and the message the other side forgot existed.',
      attribution: 'A general truth of Indian renting',
    },
    { kind: 'h2', text: 'Digital records are quietly changing tenant protection' },
    {
      kind: 'p',
      text:
        'The most important shift in tenant protection in recent years is not a single law but an infrastructure change: records went digital. Aadhaar-based e-KYC, run under UIDAI, means tenant identity can be verified rather than photocopied; the Digital India push has normalised e-receipts and app-based payments; and platforms like StayEg keep rent records, receipts and check-in approvals in one place both tenant and owner can reference. A tenant with a timestamped digital trail is in a categorically stronger position than one reconstructing history from memory and a lost chat thread.',
    },
    {
      kind: 'p',
      text:
        'Use that shift deliberately. Book and onboard through platforms rather than side deals, choose owners who issue digital receipts, and let the platform\'s records do the remembering for you. When browsing, prefer listings with verification signals — KYC-verified operators and honest labels distinguishing verified information from directory information — because operational transparency before move-in predicts fairness after move-in. Our guide to KYC-verified PGs explains the verification layer in depth, and the complete StayEg tour shows how the pieces fit together.',
    },
    {
      kind: 'quote',
      text: 'The modern tenant\'s superpower is not aggression. It is a timestamp.',
      attribution: 'The quiet lesson of digital renting',
    },
    {
      kind: 'cta',
      title: 'Rent on the record, from day one',
      text: 'StayEg keeps your tenancy traceable: approved QR check-ins, KYC verification, digital rent records and receipts. Explore 2,400+ Bangalore PGs free, enquire with owners directly, and build your document kit as you go.',
      target: 'signup',
      label: 'Create your free tenant account',
    },
  ],
  faqs: [
    {
      q: 'What rights do PG tenants have in India?',
      a: 'PG residents generally hold licence-style stays governed by their signed agreement, state-level rental frameworks and general contract principles. Core expectations include a written deposit receipt, notice periods honoured as agreed, privacy in your rented space, and house rules applied evenly to all tenants.',
    },
    {
      q: 'How much deposit do PGs charge, and when must it be refunded?',
      a: 'One month of rent is the common PG norm, though amounts vary by property and city. Refund conditions and timelines should be in writing before you pay. In practice, refunds follow the move-out walkthrough and settlement of dues — so get the agreed date on paper.',
    },
    {
      q: 'What is the standard notice period for leaving a PG?',
      a: 'Fifteen to thirty days is the typical range, and the same window usually applies to the owner. Give notice in writing through a traceable channel, continue paying rent through the window, and confirm your last day and refund date in the same message.',
    },
    {
      q: 'Can a PG owner enter my room without permission?',
      a: 'Entries are generally reasonable for repairs you were told about, agreed inspections or emergencies. Unannounced entries without cause fall outside normal expectations. Ask at move-in how entry works, and get it written into the agreement.',
    },
    {
      q: 'Are cameras allowed inside PG rooms?',
      a: 'Cameras in common areas for safety are widely accepted; cameras inside private rooms are not something residents should accept. If you find one, raise it immediately in writing and treat it as a serious red flag about the operator.',
    },
    {
      q: 'What should I do if my PG owner refuses to refund my deposit?',
      a: 'Send a written summary citing your receipt, move-out photos and refund terms, allow a few days, then escalate: platform support, a neutral third party, your state\'s rent-dispute or consumer channels, and legal advice for significant amounts. Documentation is what makes each step work.',
    },
    {
      q: 'Is a PG agreement the same as a rent lease?',
      a: 'No. A lease creates a formal tenancy, commonly for eleven months or more, with stronger statutory protections. A PG stay is typically a shorter, flexible licence-style arrangement. Your signed agreement remains the primary protection in both cases, so read it fully.',
    },
    {
      q: 'Do I need Aadhaar to rent a PG in India?',
      a: 'Aadhaar is the most widely accepted photo ID for tenant KYC, and many operators verify it digitally; other government photo IDs are often acceptable too. Verification protects both sides — it confirms exactly who lives on the property.',
    },
  ],
  internalLinks: [
    { slug: 'pg-living-guide-bangalore-2026', anchorText: 'PG Living in Bangalore: The Complete Guide for 2026' },
    { slug: 'move-in-checklist-first-time-pg', anchorText: 'First-Time PG Movers: The Complete Move-In Checklist' },
    { slug: 'digital-rent-receipts-invoices-guide', anchorText: 'Digital Rent Receipts and Invoices: The Guide' },
    { slug: 'kyc-verified-pgs-safety-guide', anchorText: 'KYC-Verified PGs: The Safety Guide' },
    { slug: 'how-stayeg-works-complete-tour', anchorText: 'How StayEg Works: The Complete Tour' },
  ],
  externalLinks: [
    { label: 'Rent regulation — Wikipedia', url: 'https://en.wikipedia.org/wiki/Rent_regulation', description: 'Overview of how rental law is structured across Indian states.' },
    { label: 'Legislative Department, Government of India', url: 'https://legislative.gov.in/', description: 'Official portal for central Acts and legislative texts.' },
    { label: 'National Portal of India', url: 'https://www.india.gov.in/', description: 'Government services and citizen grievance channels.' },
    { label: 'Ministry of Housing and Urban Affairs', url: 'https://www.mohua.gov.in/', description: 'Central ministry for urban housing policy and programmes.' },
    { label: 'Aadhaar — Wikipedia', url: 'https://en.wikipedia.org/wiki/Aadhaar', description: "Background on India's identity system used in tenant KYC." },
    { label: 'UIDAI — official portal', url: 'https://uidai.gov.in/', description: 'Official Aadhaar authority for e-KYC and identity services.' },
    { label: 'Digital India — Wikipedia', url: 'https://en.wikipedia.org/wiki/Digital_India', description: 'Programme behind the shift to digital records and receipts.' },
    { label: 'India — Wikipedia', url: 'https://en.wikipedia.org/wiki/India', description: 'Country context for the federal structure of rental law.' },
    { label: 'Karnataka — Wikipedia', url: 'https://en.wikipedia.org/wiki/Karnataka', description: 'State-level context example for rental frameworks.' },
    { label: 'Lodging — Wikipedia', url: 'https://en.wikipedia.org/wiki/Lodging', description: 'General overview of lodging formats and terminology.' },
  ],
};
