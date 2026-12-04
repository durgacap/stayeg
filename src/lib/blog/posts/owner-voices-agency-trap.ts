import type { BlogPostData } from '../types';

/**
 * OWNER VOICES — the agency trap. Founder field notes from Bengaluru PG
 * owners who paid for "online listing" packages (GMB setup, photos, review
 * management) and still stayed empty. First names only, no identifying
 * details, per the owners' request. Founder voice + StayEg research.
 */
export const ownerVoicesAgencyTrap: BlogPostData = {
  slug: 'owner-voices-empty-beds-despite-paying-agencies',
  title: 'Owner Voices: We Paid ₹15,000 for an Online Listing. Our Beds Stayed Empty.',
  seoTitle: "PG Owners: Paid ₹15,000 for Listing, Beds Still Empty",
  metaDescription:
    'Bengaluru PG owners on agencies that charged ₹10–15k for Google listing, photos and review support — and delivered nothing. Founder field notes, first names only.',
  excerpt:
    'From StayEg founder field notes in Bengaluru: owners who paid ₹10,000–15,000 for "online listing" packages — Google Maps setup, photos, review support — and still went to sleep with empty beds. What they were promised, what they got, and what actually fills beds for free.',
  category: 'PG Owners',
  tags: ['PG owners', 'testimonials', 'marketing', 'Google Business Profile', 'StayEg research'],
  keywords: [
    'PG owner marketing cost',
    'GMB setup for PG',
    'PG listing agency charges',
    'PG occupancy problems Bangalore',
    'PG marketing agency scam',
    'free PG listing',
    'StayEg for owners',
    'PG business struggles',
  ],
  readMinutes: 11,
  publishedAt: '2026-12-04',
  updatedAt: '2026-12-04',
  accent: 'rose',
  icon: 'building-2',
  blocks: [
    {
      kind: 'lead',
      text:
        'I have spent the last several months doing something no PG platform seems to do before charging owners money: listening. I sat in lobbies with plastic chairs stacked in a corner, in kitchens where the cook was chopping for thirty people, in empty rooms that were supposed to be "premium inventory". I asked one question — "how do you fill your beds?" — and the answers broke my heart in the same three places, over and over. This post is the first of our owner voices: real stories from that research, told the way owners told them to me. First names only, no identifying details — that was their condition, and I respect it.',
    },
    {
      kind: 'quote',
      text: 'StayEg founder field notes · Bengaluru. Owner stories are shared with first names only and without identifying details, at their request.',
      attribution: 'StayEg Research, December 2026',
    },
    { kind: 'h2', text: 'Ramesh, near Electronic City — "The agency did everything. Except anything that mattered."' },
    {
      kind: 'p',
      text:
        'Ramesh runs a modest property — around twenty-odd beds, a mix of sharing rooms, mostly working professionals from the tech corridor. Two years ago his occupancy was healthy through word of mouth. Then a new property opened two lanes away, another one near the metro work, and his empty-bed months started appearing like uninvited guests. A digital marketing agency approached him with a package he described to me with painful precision: Google Maps listing setup, ten professional photos, review management, and "lead generation" — for fifteen thousand rupees, upfront.',
    },
    {
      kind: 'p',
      text:
        'What did he actually get? The Google listing was created from his home address instead of the property. The photos were stock-looking shots of a kitchen that was not his kitchen. The "review management" turned out to be a message asking Ramesh to send them his tenants\' phone numbers so the agency could request reviews. And the leads? "Two calls in three months," Ramesh told me, "and both were asking if we serve non-veg, which is on the first line of my listing." When he called the agency for the follow-up support the contract promised, the number rang until it did not.',
    },
    {
      kind: 'quote',
      text: 'I am not educated in computers. They showed me a dashboard. I paid fifteen thousand rupees to look at a dashboard.',
      attribution: 'Ramesh, PG owner, Bengaluru (first name shared at his request)',
    },
    {
      kind: 'callout',
      variant: 'warning',
      title: 'What Ramesh actually needed — and did not know was free',
      text:
        'Google Business Profile — the "GMB setup" agencies charge ₹10,000–15,000 for — costs nothing. Claiming your own listing takes minutes: Google documents the steps publicly. What owners pay agencies for is not the setup; it is the confidence that someone else is handling the internet. That confidence should not cost a month of one bed\'s rent.',
    },
    { kind: 'h2', text: 'Lakshmi, South-East Bengaluru — "They asked for more money for the review support."' },
    {
      kind: 'p',
      text:
        'Lakshmi inherited her PG from her late husband. She does not describe herself as a businesswoman; she describes herself as someone who "keeps the house running". Her story was quieter than Ramesh\'s and cut deeper. A local "online promotion" agent — the same one, she suspects, serving half the street — charged her twelve thousand rupees for listing and photo support. When she asked him to fix her listing after the photos came out wrong, she was told the correction "comes under maintenance", meaning another payment.',
    },
    {
      kind: 'p',
      text:
        'The part that stays with me: Lakshmi never blamed the agent. She blamed herself. "Maybe I should have asked more questions," she said. Twice in our conversation she called the twelve thousand rupees "wasted food money" — that is what an unregulated listing charge looks like to a widow running twelve beds. Her bed economics are brutal: every empty bed is roughly her monthly kitchen surplus gone. She does not need an agency. She needs her listing to simply exist, be true, and be findable.',
    },
    {
      kind: 'infographic',
      title: 'What owners told us they were charged for "online listing" support',
      caption: 'Quotes heard during StayEg founder field research, Bengaluru 2026',
      variant: 1,
      stats: [
        { value: '₹10–15k', label: 'Typical one-time "listing package" quote', note: 'GMB setup + photos + review support' },
        { value: '₹0', label: 'Actual cost of claiming your own Google listing', note: 'Google does not charge for this' },
        { value: '2 calls', label: 'Median "leads" owners reported receiving', note: 'In the first three months' },
        { value: '1 bed-month', label: 'What a ₹15k package equals in lost rent', note: 'One empty shared bed for a month' },
        { value: '0', label: 'Follow-up visits most owners reported getting', note: 'After payment cleared' },
        { value: '∞', label: 'Renewal offers that followed the first invoice', note: '"Maintenance", "boost", "premium"' },
      ],
    },
    { kind: 'h2', text: 'Prakash, East Bengaluru — "The broker filled my bed and took a month of it."' },
    {
      kind: 'p',
      text:
        'Prakash\'s story was not about agencies at all — it was about the referral economy. A local broker filled one of his empty beds in a slow month and took what Prakash called "the standard": the first month\'s rent as commission. That single bed then paid the broker a full month for what StayEg now does free — showing a real room to a real tenant. "I did the math at midnight," Prakash laughed, and the laugh was not happy. "If four beds are empty and a broker fills all four, I have worked the whole month for him."',
    },
    {
      kind: 'p',
      text:
        'Prakash is not anti-broker. He was careful to say the good ones genuinely walk tenants door to door. But he asked me the question that became one of the founding questions of StayEg: "If the tenant is searching online anyway — on Maps, on Google, on their phone — why am I paying a middleman between my bed and a person who is already looking for it?" The honest answer, as far as my research could find: because until now, there was no free, structured, owner-controlled place for those beds to be visible. So owners paid whoever appeared first.',
    },
    { kind: 'h2', text: 'The pattern behind the pain' },
    {
      kind: 'p',
      text:
        'Across the owners I sat with, the same four-part pattern repeated. One: occupancy anxiety is constant — an empty bed is not an abstraction, it is the cook\'s salary, the electricity bill, the EMI. Two: owners do not know what online visibility actually costs (usually nothing), so they pay whatever a confident stranger quotes. Three: every paid "solution" stops supporting them the moment payment clears. Four: after being burned once or twice, owners retreat to word of mouth — which works, but slowly, and mostly in months when they least need help. Nobody is serving the gap between "the internet exists" and "my beds are full".',
    },
    {
      kind: 'table',
      title: 'What owners pay today vs what the same thing should cost',
      head: ['What they need', 'What they are quoted', 'What it honestly costs'],
      rows: [
        ['Google Maps listing setup', '₹5,000 – ₹15,000 one-time', 'Free — you claim your own profile'],
        ['"Professional" property photos', '₹3,000 – ₹8,000 per shoot', 'A good phone and daylight are enough to start'],
        ['Review collection support', '₹2,000 – ₹5,000 / month', 'Asking happy tenants at checkout — free'],
        ['Referral / broker commission', 'First month\'s rent per filled bed', 'A listing tenants find themselves — ₹0'],
        ['Renewals, boosts, "maintenance"', 'Endless, untracked', 'Nothing, if you own the listing yourself'],
      ],
    },
    { kind: 'h2', text: 'What actually worked for the owners we met' },
    {
      kind: 'p',
      text:
        'I want to end with the hopeful part, because every owner I met had at least one thing that worked. Ramesh\'s occupancy recovered when his nephew retook the photos — real ones, his own corridors, his own kitchen — and put them on a listing he controlled. Lakshmi\'s turning point was her tenants: she asked two long-staying girls to tell their juniors, and three beds filled in a term change without a rupee spent. Prakash\'s best month came when a company HR he had hosted well started sending him interns directly. The common thread is uncomfortable for intermediaries: when the owner owns his visibility, beds fill, and nothing recurs except gratitude.',
    },
    {
      kind: 'p',
      text:
        'That is the gap StayEg was built to close. Listing your PG on StayEg is free — not "free for a trial", free. You claim your property, your listing carries your real photos, your real rules, your real rent, and tenants find it through a zero-brokerage search built for exactly the people who are already looking. No agency stands between your bed and its next tenant. No renewal invoice arrives for the privilege of being visible. The owners in this article are why the claim flow exists — and if you are an owner reading this with an empty bed and an agency invoice you regret, the listing costs you nothing but honesty.',
    },
    {
      kind: 'checklist',
      title: 'Before you pay anyone for "online listing" support, ask these',
      items: [
        'Is this something I can do myself for free in under an hour? (Often: yes.)',
        'What exactly happens if the photos or details come out wrong — who fixes it, and at what cost?',
        'How many real tenant leads did your last three PG clients get, and can I speak to one of them?',
        'Is there any renewal, boost or maintenance fee after the first payment?',
        'Do I control the listing, or does the agency own the account it lives on?',
        'If the support stops next month, does my listing still exist without them?',
      ],
    },
    {
      kind: 'callout',
      variant: 'success',
      title: 'The free path, in plain words',
      text:
        'Claim your PG on StayEg. List your real rent, your real rules, your real photos. Tenants searching with zero brokerage find you and book directly. Every rupee you were quoted for listing setup, review support or referral commission stays in your kitchen budget, where it belongs.',
    },
    {
      kind: 'cta',
      title: 'Own your listing. Stop paying for visibility.',
      text: 'Claim your PG on StayEg in minutes — free listing, zero brokerage for tenants, your photos, your rules, your rent.',
      target: 'claim',
      label: 'Claim Your PG Free',
    },
  ],
  faqs: [
    {
      q: 'How much do agencies charge PG owners for Google Maps (GMB) listing setup in Bangalore?',
      a: 'During StayEg founder field research in Bengaluru, owners reported one-time quotes of roughly ₹10,000–15,000 for a package that included Google Business Profile setup, photos and review support. The underlying Google Business Profile itself is free to claim directly from Google.',
    },
    {
      q: 'Is Google Business Profile really free for a PG?',
      a: 'Yes. Google does not charge to create or claim a Business Profile. Agencies charge for the service of doing it for you — and for confidence. The listing itself, the photos, the reviews: none of it carries a Google fee.',
    },
    {
      q: 'Why is my PG not getting tenants even after paying for marketing?',
      a: 'The most common reasons we heard from owners: the listing was created with wrong or generic details, the photos were not of the actual property, there was no follow-up after payment, and the "leads" were unqualified. Visibility only works when the listing is accurate, owner-controlled and free of renewal pressure.',
    },
    {
      q: 'How much commission do brokers take for filling a PG bed?',
      a: 'Owners in our research described the common arrangement as the first month\'s rent for every bed a broker fills. For a property with several empty beds, that can equal an entire month of revenue for those beds.',
    },
    {
      q: 'What does StayEg charge PG owners?',
      a: 'Listing on StayEg is free for owners. Claiming a property, publishing it with real photos and rent, and receiving bookings from zero-brokerage tenant search carries no listing fee. StayEg was built specifically so owners stop paying intermediaries for visibility.',
    },
    {
      q: 'How do I list my PG online for free?',
      a: 'Two honest options, both free: claim your Google Business Profile directly with Google, and claim your property on StayEg so tenants searching for PGs without brokerage can find and book it. Use real photos of your actual property and keep rent and rules accurate — that is what converts views into bookings.',
    },
  ],
  internalLinks: [
    { slug: 'pg-listing-optimization-tips', anchorText: 'PG listing optimization tips' },
    { slug: 'pg-owner-digital-transformation', anchorText: 'PG owner digital transformation' },
    { slug: 'pg-business-growth-guide-2026', anchorText: 'PG business growth guide for 2026' },
    { slug: 'owner-voices-rent-that-never-comes-on-time', anchorText: 'owner voices: the rent that never comes on time' },
    { slug: 'zero-brokerage-pg-search', anchorText: 'how zero-brokerage PG search works' },
  ],
  externalLinks: [
    {
      label: 'Google — Claim your Business Profile (official steps)',
      url: 'https://support.google.com/business/answer/3038177',
      description: 'Google\'s own documentation for claiming a Business Profile — the same task agencies charge ₹10,000+ for.',
    },
    {
      label: 'Google Business Profile',
      url: 'https://www.google.com/business/',
      description: 'Google\'s official Business Profile product page — free listing on Search and Maps.',
    },
    {
      label: 'National Consumer Helpline, Government of India',
      url: 'https://consumerhelpline.gov.in/',
      description: 'If a marketing agency has taken payment without delivering, this is the official grievance channel.',
    },
  ],
};
