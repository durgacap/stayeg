import type { BlogPostData } from '../types';

/**
 * GUIDES — the first-time move-in playbook.
 * Flow: timeline infographic → week before → packing → day-one verification
 * steps and photo list → first 48 hours → first-week survival → common
 * mistakes → escalation ladder → CTA → FAQ.
 */
export const moveInChecklistFirstTimePg: BlogPostData = {
  slug: 'move-in-checklist-first-time-pg',
  title: 'First Time Moving Into a PG? The Complete Move-In Checklist',
  seoTitle: 'First Time in a PG: The Complete Move-In Checklist',
  metaDescription:
    'The complete first-time PG move-in checklist: what to pack, what to verify on day one, what to photograph, and how to survive your first week.',
  excerpt:
    'Everything a first-time PG tenant needs, arranged by timeline: the week-before confirmations, the packing list, the day-one verification walk-through, and a first-week survival plan. Print it, follow it, and move in like you have done this before.',
  category: 'Guides',
  tags: ['move-in checklist', 'first time PG', 'packing list', 'PG tenants', 'beginners', 'deposit'],
  keywords: [
    'PG move-in checklist',
    'first time PG',
    'what to pack for PG',
    'PG move in documents',
    'day one PG checklist',
    'PG first week tips',
    'moving to Bangalore PG',
  ],
  readMinutes: 11,
  publishedAt: '2026-11-24',
  updatedAt: '2026-12-03',
  accent: 'orange',
  icon: 'package-check',
  blocks: [
    {
      kind: 'lead',
      text:
        'The first week in a PG decides the tone of your entire stay. Move in prepared and by Sunday you know the cook\'s name, the Wi-Fi password, the shortcut to the metro and which neighbour will lend you an extension board. Move in unprepared and the same week becomes a blur of missing chargers, awkward escalations and a deposit dispute that starts on day one because nobody photographed the cracked wardrobe shelf. This checklist is written for your actual timeline — the week before, day one, the first forty-eight hours and the first week — so nothing important is discovered late.',
    },
    {
      kind: 'infographic',
      title: 'The move-in timeline at a glance',
      caption: 'Four phases, one smooth landing',
      stats: [
        { value: '7 days', label: 'Before: confirmations and packing' },
        { value: '20 minutes', label: 'Day one: walk-through, photos, records' },
        { value: '48 hours', label: 'Setup: corner, commute, essentials' },
        { value: '2 weeks', label: 'Fair trial for the kitchen and house rhythm' },
        { value: '3 layers', label: 'Packing: survival, comfort, leave-behind' },
        { value: '1 album', label: 'Cloud photo record that ends deposit disputes' },
      ],
    },
    { kind: 'h2', text: 'The week before: confirmations that prevent day-one drama' },
    {
      kind: 'checklist',
      title: 'Pre-move confirmations',
      items: [
        'Move-in date and time confirmed with the owner in writing, with the person who will hand over the keys named',
        'Deposit amount and refund terms restated on chat or the platform — screenshot it',
        'First month\'s rent, payment method and receipt format agreed',
        'Meal plan confirmed: how many meals, veg or non-veg, and what is served on your first Sunday',
        'What the room includes: bed, mattress, wardrobe, table, fan, geyser — and what you must bring',
        'House rules re-read once: gate timings, visitor policy, quiet hours, delivery policy',
        'ID documents ready: Aadhaar for KYC, plus college or office ID as secondary',
        'Digital copies of everything — IDs, agreement, receipts — stored in cloud you can reach from your phone',
        'A rough commute test done at real hours: metro, bus or auto from the PG to work or college',
        'Emergency contacts saved locally: owner or warden, and someone back home',
      ],
    },
    {
      kind: 'p',
      text:
        'One habit separates smooth move-ins from chaotic ones: everything agreed verbally gets restated in writing before you travel. It takes four minutes and it is not confrontation — it is coordination. Owners respect tenants who confirm details, because the same clarity protects them. If any of the confirmations above cannot be put in writing, treat that as the first problem to solve before the first bag is packed.',
    },
    { kind: 'h2', text: 'What to pack — and what to deliberately leave behind' },
    {
      kind: 'p',
      text:
        'PG rooms reward minimalism: space is finite, cupboards are shared with a previous tenant\'s dust, and anything you do not use weekly becomes clutter you manage daily. Pack in three layers. The survival layer covers your first night even if the truck or train is delayed. The comfort layer makes the room yours within a week. The leave-behind layer is the discipline of the experienced mover — most things are cheaper to buy in the neighbourhood than to carry across the country, and you will learn the area faster by shopping for them.',
    },
    {
      kind: 'checklist',
      title: 'The packing list, in three layers',
      items: [
        'Survival layer: one change of clothes, toiletries, chargers, power bank, medications, original IDs, some cash, a bedsheet in case the room is still being readied',
        'Documents: Aadhaar, college or office ID, offer or admission letter, passport photos, agreement copy, deposit receipt',
        'Bed basics: two bedsheets, pillow covers, a light blanket — confirm mattress size before buying more',
        'Bath kit: towel, slippers for bathroom floors, laundry bag — bucket and mug only if the house does not provide them',
        'Room kit: extension board with a long cable, basic medicines, small tools, spare bulb if the room takes one',
        'Study or work kit: laptop stand, headphones, a small desk lamp if the room lighting is single-point',
        'Kitchen extras: a bottle, a flask, a few dry snacks for late nights — most PG kitchens handle the rest',
        'Leave behind: furniture, appliances, heavy winterwear for warm cities, books you can read digitally, anything unused for six months',
        'Buy there: buckets, hangers, detergents, curtains if allowed, anything heavy or cheap locally',
      ],
    },
    {
      kind: 'table',
      title: 'Carry it or buy it there',
      head: ['Item', 'Carry from home', 'Buy in the neighbourhood', 'Reasoning'],
      rows: [
        ['Documents and medicines', 'Always', 'Never', 'Irreplaceable, and needed immediately'],
        ['Bedsheets and towel', 'One set', 'Spares', 'Light to carry; sizes confirmed on arrival'],
        ['Bucket, mug, hangers', 'No', 'Yes', 'Cheap locally; heavy and awkward in transit'],
        ['Extension board and chargers', 'Yes', 'Spare if needed', 'Quality control matters for electronics'],
        ['Furniture and appliances', 'No', 'Ask the PG first', 'Furnished rooms usually cover the basics'],
        ['Dry snacks and a flask', 'Yes', 'Refill locally', 'Survival layer for the first nights'],
      ],
    },
    {
      kind: 'callout',
      variant: 'tip',
      title: 'The one-bag test',
      text:
        'Pack your survival layer so that, if everything else is delayed by a day, one bag still lets you shower, sleep, charge your phone and reach work or college the next morning. If that bag does not exist yet, you are not ready to travel.',
    },
    { kind: 'h2', text: 'Day one: verify before you unpack' },
    {
      kind: 'p',
      text:
        'Timing helps too: arrive in daylight, and if possible mid-morning, when the house is awake but not at peak meal rush. You will see the property honestly, find the owner reachable, and have hours left to run the full sequence before dark. Night arrivals compress the worst of both worlds — a tired tenant, unhelpful light, no shops open — so move the schedule, not the checklist.',
    },
    {
      kind: 'p',
      text:
        'Day one has a precise job: establish the condition of the room and the terms of the stay before your belongings make everything harder to see. Unpack after the walk-through below, not before. The order matters because every photograph taken before boxes fill the room is cleaner evidence, every defect reported on day one is a defect the owner accepts, and every receipt saved immediately is a dispute that never happens in month six.',
    },
    {
      kind: 'steps',
      title: 'The arrival sequence',
      steps: [
        { title: 'Meet and identify', text: 'Meet the owner or the person handing over keys, confirm their name matches the platform listing, and complete any pending KYC on the spot with your Aadhaar.' },
        { title: 'Walk the room with the checklist', text: 'Lights, fan, plug points, wardrobe shelves, window latch, door lock, mattress, geyser if attached. Test everything by operating it, not by looking at it.' },
        { title: 'Photograph and video everything', text: 'All four walls, ceiling, floor, bathroom, existing damage, the meter if your room is metered, and the main door lock. Date-stamped, saved to cloud the same evening.' },
        { title: 'Report defects immediately', text: 'Send one message listing defects with photos: "reporting on day one". This converts arguments into maintenance requests.' },
        { title: 'Pay and collect records', text: 'Pay through a traceable method, collect or generate the receipt, and store the agreement copy. On StayEg, digital rent records keep this trail in the app.' },
        { title: 'Collect the basics', text: 'Wi-Fi credentials, kitchen timings, dustbin arrangement, laundry day, the owner\'s after-hours contact, and the name of at least one current tenant.' },
        { title: 'Unpack last', text: 'Only after the walk-through, photos and records are done. It sounds fussy; it takes twenty minutes and it ends deposit arguments before they are born.' },
      ],
    },
    { kind: 'h3', text: 'What to photograph, precisely' },
    {
      kind: 'checklist',
      title: 'The day-one photo list',
      items: [
        'Every wall, corner to corner, plus the ceiling for damp patches',
        'Wardrobe insides and shelves, open, with any cracks visible',
        'Bathroom: floor, drain, geyser, bucket area, mirror',
        'Existing damage: stains, dents, broken tiles, chipped paint — each in its own frame',
        'The door lock and latch working, captured mid-motion if possible',
        'Electric meter reading if the room is individually metered',
        'Main door, corridor and common areas you could be blamed for later',
        'A short video panning the whole room, narrating the date and defects aloud',
      ],
    },
    {
      kind: 'p',
      text:
        'Store these in a dedicated album in cloud storage, not just your phone gallery — phones die, and galleries get wiped. The album is not pessimism; it is the quietest form of self-respect in shared housing. Every tenant who has ever had a deposit dispute wishes they had done this, and every owner who runs a fair house appreciates it, because it protects their side of the record too.',
    },
    { kind: 'h2', text: 'The first 48 hours: setup that saves months' },
    {
      kind: 'list',
      items: [
        'Set up your corner first: bed made, desk cleared, charger permanent — a functional corner makes a strange room feel yours by night two',
        'Save the owner\'s and one neighbour\'s numbers in your phone with proper names, not "PG owner"',
        'Test the commute once at your real hour, both directions, and note the fastest alternative route',
        'Find the essentials within walking distance: pharmacy, stationery, laundry, tea stall, ATM',
        'Learn the food rhythm: meal timings, where plates are kept, how Sunday works in this house',
        'Set your first rent reminder and note the due date in your calendar — early payers get the best treatment in every PG',
        'Read the notice period and house rules once more, now that the room is real',
        'Join any house group or platform feed — on StayEg the community feed is where such notices circulate',
      ],
    },
    {
      kind: 'callout',
      variant: 'warning',
      title: 'Do not skip the meter reading',
      text:
        'If your room is individually metered for electricity, photograph the reading on day one and share it with the owner in writing. Unrecorded day-one readings are the single most common source of avoidable billing disputes in shared housing.',
    },
    { kind: 'h2', text: 'Build the small systems that compound' },
    {
      kind: 'p',
      text:
        'Beyond the emergency skills, first-week tenants who thrive build tiny systems that pay out all year. None of them takes more than a few minutes to start, and all of them remove a class of problem permanently — the way a good habit outperforms a good memory. Set these up while your motivation is still high and your calendar is still empty.',
    },
    {
      kind: 'list',
      items: [
        'A one-page personal log: rent paid dates, receipts, notice terms — one note file, updated in seconds',
        'A standing essentials run: one fixed evening weekly, so small needs never become urgent trips',
        'A laundry rhythm tied to the house cycle, not to running out of clothes',
        'A backup commute tested once — the second-best route saves you on strike days and in heavy rain',
        'A weekly ten-minute reset of the room: floor, desk, laundry bag; inspection-proof and mood-proof',
        'A savings rule for the deposit: treat it as spent until it returns, and let the refund be a bonus',
      ],
    },
    { kind: 'h2', text: 'First-week survival: food, people, money' },
    { kind: 'h3', text: 'Food and routine' },
    {
      kind: 'p',
      text:
        'Give the kitchen two weeks before you judge it, and judge it by consistency rather than any single meal. Eat the breakfasts, learn the Sunday pattern, and keep one emergency shelf of dry snacks for the week the cook travels. If the food genuinely fails after a fair trial, raise it early, politely and specifically — "dinner has been late four days this week" lands better than "the food is bad", and good owners fix specific complaints. Chronic kitchens are exactly why tenant reviews exist; add yours once you have enough experience to be fair.',
    },
    { kind: 'h3', text: 'People and house culture' },
    {
      kind: 'p',
      text:
        'Every house has an unwritten constitution: who takes the last chapati, which floor is quiet after eleven, whose guests sit where. Learn it by observation before you suggest changes, and offer help early — carrying one grocery bag in week one buys more goodwill than a month of polite nods. Shared housing rewards the people who treat common spaces like shared property rather than someone else\'s problem. Within two weekends you will know whether this house is your pace or a stepping stone, and both outcomes are useful information.',
    },
    { kind: 'h3', text: 'Money and records' },
    {
      kind: 'p',
      text:
        'Keep every rupee traceable from week one. Pay rent on the due date through a recorded channel, keep receipts as they arrive — digital rent records and receipts make this nearly automatic on StayEg — and never let a cash payment exist without a message confirming it. Note the deposit receipt somewhere you will still find it in a year. These habits cost minutes and they are precisely the habits that make your final month, and your refund, uneventful.',
    },
    {
      kind: 'checklist',
      title: 'First-week survival checklist',
      items: [
        'Corner set up: bed, desk, charging point permanent',
        'Commute tested both directions at real hours',
        'Essentials mapped: pharmacy, laundry, stationery, ATM, tea',
        'Meal timings learned and one emergency snack shelf stocked',
        'Owner and one neighbour saved by name in your phone',
        'Rent due date set in calendar with a reminder',
        'Deposit receipt and agreement stored in cloud',
        'Meter photo shared in writing, if metered',
        'House rhythm observed: quiet hours, kitchen queue, laundry day',
        'One act of goodwill done: helped someone, or left the kitchen cleaner than you found it',
      ],
    },
    {
      kind: 'quote',
      text: 'You only move into a PG once per city. The habits you set in week one tend to outlive the room itself.',
      attribution: 'Field notes from first-time tenants',
    },
    { kind: 'h2', text: 'Mistakes first-timers make in month one' },
    {
      kind: 'list',
      items: [
        'Skipping the day-one photo album, then arguing about pre-existing damage at exit',
        'Paying cash with no receipt because it felt awkward to ask — it never is',
        'Treating the notice period as a formality and discovering it is a contract when plans change',
        'Judging the kitchen in three days and rage-ordering dinner for a month',
        'Staying silent about a broken geyser for weeks, then calling it negligence later',
        'Buying furniture and appliances the room or house already provided',
        'Not testing the commute before committing, then paying the traffic tax daily for a year',
        'Keeping all records on a phone that can be lost, instead of in cloud storage',
      ],
    },
    {
      kind: 'p',
      text:
        'Notice that none of these mistakes require bad luck or bad owners — every one is prevented by a habit from the checklists above. That is the deeper pattern of smooth PG living: the tenants who thrive are rarely the ones who found a perfect house. They are the ones whose paperwork, photos and communication made an ordinary house work extraordinarily well.',
    },
    { kind: 'h2', text: 'When something goes wrong: the escalation path' },
    {
      kind: 'steps',
      title: 'The escalation ladder',
      steps: [
        { title: 'Raise it early and specifically', text: 'One message, one issue, with a photo if physical. "The geyser stopped heating yesterday" gets fixed; vague frustration does not.' },
        { title: 'Put a reasonable deadline on it', text: 'Ask when it will be addressed, and offer flexibility on timing. Most repairs in well-run PGs happen within days of a specific request.' },
        { title: 'Escalate within the house', text: 'If the caretaker does not respond, take it to the owner directly, calmly, referencing the earlier message — timestamps on platforms make this easy.' },
        { title: 'Use the platform', text: 'If you booked through StayEg, the conversation and records live in the app, which keeps the history straight for everyone involved.' },
      ],
    },
    {
      kind: 'p',
      text:
        'The escalation ladder works because it stays boring. Shouting in the corridor wins the moment and loses the year; a dated message with a photograph wins quietly and keeps the relationship functional. Remember that owners live with these problems too — most want reliable tenants who report things clearly, and the clearer you are, the faster you become the tenant whose requests get done first.',
    },
    {
      kind: 'p',
      text:
        'Finally, keep the relationship warm outside of problems. Greet the owner when you pass, thank the cook occasionally by name, and mention small repairs before you are asked about them. In the economy of shared housing, goodwill is a currency with real exchange rates: the tenant known as clear and easy gets the faster repair, the flexible visitor exception and the smoothest refund. None of that is flattery; it is simply how houses work when humans run them.',
    },
    {
      kind: 'cta',
      title: 'Move in the smart way',
      text: 'Explore 2,400+ real Bangalore PGs on StayEg, enquire free, complete KYC and QR check-in with owner approval, and keep every rent record and receipt in one app.',
      target: 'explore',
      label: 'Find your room',
    },
  ],
  faqs: [
    {
      q: 'What should I carry on my first day at a PG?',
      a: 'Carry a survival bag: one change of clothes, toiletries, chargers, medications, original ID documents, some cash and a bedsheet in case the room is still being readied. Everything else can follow on day two — the survival bag is what makes travel delays harmless.',
    },
    {
      q: 'What documents do I need for PG move-in?',
      a: 'A photo ID — Aadhaar is the most accepted for KYC — plus a college or office ID as secondary, passport photos, your stay agreement and the deposit receipt. Keep digital copies in cloud storage so you can reach them from your phone.',
    },
    {
      q: 'Should I photograph my room when I move in?',
      a: 'Yes, before unpacking: every wall, the wardrobe interior, the bathroom, any existing damage, the door lock and the meter reading if your room is metered. Store the album in cloud storage with dates visible. It takes twenty minutes and ends most deposit disputes before they can start.',
    },
    {
      q: 'What if the PG food is bad after I move in?',
      a: 'Give the kitchen a fair two-week trial, then raise specific, dated complaints — "dinner was late four days this week" rather than "the food is bad". Good owners fix specific issues fast. If the problem persists, your platform record and reviews protect both you and the next tenant.',
    },
    {
      q: 'Can I change my room after moving into a PG?',
      a: 'Usually yes, subject to availability and possibly a small shifting charge in some properties. Ask the owner early and frame it around a specific problem — noise, light, floor. In well-run houses, room changes are routine; in strict ones, your notice period is always the guaranteed option.',
    },
    {
      q: 'How do I get my deposit back when I leave a PG?',
      a: 'Serve written notice within your agreement\'s period — typically 15 to 30 days — hand over the room in the condition your day-one photos prove it was in, settle dues, and ask for the refund timeline in writing. A platform record of payments and notices makes this process nearly automatic.',
    },
    {
      q: 'What do I do if something in my room is broken?',
      a: 'Report it the day you notice, in one message with a photo, and ask when it will be addressed. If the caretaker does not respond, escalate calmly to the owner referencing the earlier message. In well-run PGs, most repairs happen within days of a specific request.',
    },
    {
      q: 'How long does it take to adjust to PG life?',
      a: 'Most people feel settled in two to three weeks: the house rhythm becomes familiar, the commute is memorised and a few housemate relationships form. Setting up your corner on day one, learning meal timings in week one and doing one act of goodwill early reliably speeds this up.',
    },
  ],
  internalLinks: [
    { slug: 'how-to-choose-right-pg-checklist', anchorText: 'how to choose the right PG before you move in' },
    { slug: 'pg-living-guide-bangalore-2026', anchorText: 'PG living in Bangalore: the complete guide' },
    { slug: 'pg-vs-flat-vs-hostel', anchorText: 'PG vs flat vs hostel: the honest comparison' },
    { slug: 'kyc-verified-pgs-safety-guide', anchorText: 'KYC-verified PGs and tenant safety' },
    { slug: 'community-living-culture-india', anchorText: 'the culture of community living in India' },
  ],
  externalLinks: [
    { label: 'Aadhaar — Wikipedia', url: 'https://en.wikipedia.org/wiki/Aadhaar', description: 'The ID most PG KYC flows are built on.' },
    { label: 'UIDAI — official portal', url: 'https://uidai.gov.in/', description: 'Official Aadhaar portal for identity services.' },
    { label: 'Roommate — Wikipedia', url: 'https://en.wikipedia.org/wiki/Roommate', description: 'The dynamics of sharing space with strangers.' },
    { label: 'Digital India — Wikipedia', url: 'https://en.wikipedia.org/wiki/Digital_India', description: 'The digitisation drive behind digital receipts and records.' },
    { label: 'QR code — Wikipedia', url: 'https://en.wikipedia.org/wiki/QR_code', description: 'The technology behind QR-based check-in.' },
    { label: 'Digital lock — Wikipedia', url: 'https://en.wikipedia.org/wiki/Digital_lock', description: 'Modern lock hardware appearing in managed stays.' },
    { label: 'Bengaluru — Wikipedia', url: 'https://en.wikipedia.org/wiki/Bengaluru', description: 'City context for new arrivals.' },
    { label: 'Namma Metro — Wikipedia', url: 'https://en.wikipedia.org/wiki/Namma_Metro', description: 'Commute planning once you have moved in.' },
    { label: 'Rent regulation — Wikipedia', url: 'https://en.wikipedia.org/wiki/Rent_regulation', description: 'Where tenant protections come from in India.' },
    { label: 'National Portal of India', url: 'https://www.india.gov.in/', description: 'Citizen services and grievance-redressal links.' },
  ],
};
