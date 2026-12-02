#!/usr/bin/env python3
"""StayEg Product Requirements Document - body PDF generator (ReportLab)."""
import hashlib, os
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import inch
from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_JUSTIFY
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
                                PageBreak, CondPageBreak, KeepTogether)
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily

OUT = "/home/z/my-project/deliverables/build_prd_body.pdf"
FONT_DIR = "/usr/share/fonts"

pdfmetrics.registerFont(TTFont("FreeSerif", f"{FONT_DIR}/truetype/freefont/FreeSerif.ttf"))
pdfmetrics.registerFont(TTFont("FreeSerif-Bold", f"{FONT_DIR}/truetype/freefont/FreeSerifBold.ttf"))
pdfmetrics.registerFont(TTFont("FreeSerif-Italic", f"{FONT_DIR}/truetype/freefont/FreeSerifItalic.ttf"))
pdfmetrics.registerFont(TTFont("FreeSerif-BoldItalic", f"{FONT_DIR}/truetype/freefont/FreeSerifBoldItalic.ttf"))
registerFontFamily("FreeSerif", normal="FreeSerif", bold="FreeSerif-Bold",
                   italic="FreeSerif-Italic", boldItalic="FreeSerif-BoldItalic")

# Cascade Palette (design_engine.py palette-cascade, seed 11) - do not hand-edit
PAGE_BG      = colors.HexColor('#f5f5f6')
SECTION_BG   = colors.HexColor('#edeeef')
CARD_BG      = colors.HexColor('#e8eaeb')
TABLE_STRIPE = colors.HexColor('#eff0f0')
HEADER_FILL  = colors.HexColor('#405f6f')
COVER_BLOCK  = colors.HexColor('#49616d')
BORDER       = colors.HexColor('#c0ccd2')
ICON         = colors.HexColor('#467f9c')
ACCENT       = colors.HexColor('#227fad')
ACCENT_2     = colors.HexColor('#bd7962')
TEXT_PRIMARY = colors.HexColor('#1b1c1d')
TEXT_MUTED   = colors.HexColor('#838a8d')
SEM_SUCCESS  = colors.HexColor('#489260')
SEM_WARNING  = colors.HexColor('#9d824c')
SEM_ERROR    = colors.HexColor('#8f4e48')

MARGIN = 0.85 * inch
AVAIL = A4[0] - 2 * MARGIN
H1_ORPHAN = (A4[1] - 2 * MARGIN) * 0.15

S = {}
S['h1'] = ParagraphStyle('H1', fontName='FreeSerif-Bold', fontSize=19, leading=24,
                         textColor=HEADER_FILL, spaceBefore=18, spaceAfter=10)
S['h2'] = ParagraphStyle('H2', fontName='FreeSerif-Bold', fontSize=13.5, leading=18,
                         textColor=TEXT_PRIMARY, spaceBefore=14, spaceAfter=6)
S['h3'] = ParagraphStyle('H3', fontName='FreeSerif-Bold', fontSize=11.5, leading=15,
                         textColor=ACCENT, spaceBefore=10, spaceAfter=5)
S['body'] = ParagraphStyle('Body', fontName='FreeSerif', fontSize=10.5, leading=16,
                           textColor=TEXT_PRIMARY, alignment=TA_JUSTIFY, spaceAfter=8)
S['lead'] = ParagraphStyle('Lead', parent=S['body'], fontName='FreeSerif-Italic',
                           fontSize=11, leading=17, textColor=TEXT_MUTED, spaceAfter=10)
S['li'] = ParagraphStyle('Li', parent=S['body'], alignment=TA_LEFT, leftIndent=16,
                         bulletIndent=4, spaceAfter=4)
S['th'] = ParagraphStyle('TH', fontName='FreeSerif-Bold', fontSize=9.5, leading=12,
                         textColor=colors.white, alignment=TA_LEFT)
S['td'] = ParagraphStyle('TD', fontName='FreeSerif', fontSize=9.5, leading=13,
                         textColor=TEXT_PRIMARY, alignment=TA_LEFT)
S['tdb'] = ParagraphStyle('TDB', parent=S['td'], fontName='FreeSerif-Bold')
S['cap'] = ParagraphStyle('Cap', fontName='FreeSerif-Italic', fontSize=8.5, leading=11,
                          textColor=TEXT_MUTED, alignment=TA_CENTER, spaceBefore=3, spaceAfter=6)
S['callout'] = ParagraphStyle('Callout', fontName='FreeSerif', fontSize=10, leading=15,
                              textColor=TEXT_PRIMARY, alignment=TA_LEFT)
S['toc_t'] = ParagraphStyle('TOCTitle', fontName='FreeSerif-Bold', fontSize=20, leading=26,
                            textColor=HEADER_FILL, spaceAfter=14)
S['meta'] = ParagraphStyle('Meta', fontName='FreeSerif', fontSize=9, leading=13,
                           textColor=TEXT_MUTED, spaceAfter=4)

story = []

def h(text, level=0, style=None):
    st = style or (S['h1'] if level == 0 else S['h2'] if level == 1 else S['h3'])
    key = 'h_' + hashlib.md5(text.encode()).hexdigest()[:8]
    p = Paragraph(f'<a name="{key}"/>{text}', st)
    p.bookmark_name = key
    p.bookmark_level = level
    p.bookmark_text = text
    p.bookmark_key = key
    return p

def H1(t): story.append(CondPageBreak(H1_ORPHAN)); story.append(h(t, 0))
def H2(t): story.append(CondPageBreak(60)); story.append(h(t, 1))
def H3(t): story.append(h(t, 2))
def B(t): story.append(Paragraph(t, S['body']))
def LEAD(t): story.append(Paragraph(t, S['lead']))
def LI(t, mark='-'):
    story.append(Paragraph(t, S['li'], bulletText=mark))

def TBL(headers, rows, ratios=None, caption=None, bold_first_col=False):
    ratios = ratios or [1.0 / len(headers)] * len(headers)
    widths = [r * AVAIL for r in ratios]
    data = [[Paragraph(f'<b>{c}</b>', S['th']) for c in headers]]
    for r in rows:
        row = []
        for i, c in enumerate(r):
            st = S['tdb'] if (bold_first_col and i == 0) else S['td']
            row.append(Paragraph(str(c), st))
        data.append(row)
    t = Table(data, colWidths=widths, hAlign='CENTER', repeatRows=1)
    style = [('BACKGROUND', (0, 0), (-1, 0), HEADER_FILL),
             ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
             ('GRID', (0, 0), (-1, -1), 0.4, BORDER),
             ('LEFTPADDING', (0, 0), (-1, -1), 6), ('RIGHTPADDING', (0, 0), (-1, -1), 6),
             ('TOPPADDING', (0, 0), (-1, -1), 5), ('BOTTOMPADDING', (0, 0), (-1, -1), 5)]
    for i in range(1, len(data)):
        style.append(('BACKGROUND', (0, i), (-1, i), colors.white if i % 2 else TABLE_STRIPE))
    t.setStyle(TableStyle(style))
    story.append(Spacer(1, 10)); story.append(t)
    if caption: story.append(Paragraph(caption, S['cap']))
    story.append(Spacer(1, 8))

def CALLOUT(text, tone='ACCENT'):
    c = {'ACCENT': ACCENT, 'GOLD': ACCENT_2, 'GREEN': SEM_SUCCESS, 'WARN': SEM_WARNING}.get(tone, ACCENT)
    inner = Paragraph(text, S['callout'])
    t = Table([[inner]], colWidths=[AVAIL], hAlign='CENTER')
    t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), SECTION_BG),
                           ('LINEBEFORE', (0, 0), (0, -1), 3, c),
                           ('LEFTPADDING', (0, 0), (-1, -1), 12), ('RIGHTPADDING', (0, 0), (-1, -1), 10),
                           ('TOPPADDING', (0, 0), (-1, -1), 8), ('BOTTOMPADDING', (0, 0), (-1, -1), 8)]))
    story.append(Spacer(1, 8)); story.append(t); story.append(Spacer(1, 8))

# ============================ TOC ============================
class TocDocTemplate(SimpleDocTemplate):
    def afterFlowable(self, flowable):
        if hasattr(flowable, 'bookmark_name'):
            self.notify('TOCEntry', (getattr(flowable, 'bookmark_level', 0),
                                     getattr(flowable, 'bookmark_text', ''),
                                     self.page,
                                     getattr(flowable, 'bookmark_key', '')))

toc = TableOfContents()
toc.levelStyles = [
    ParagraphStyle('TOC0', fontName='FreeSerif-Bold', fontSize=11.5, leading=18, leftIndent=6, textColor=TEXT_PRIMARY),
    ParagraphStyle('TOC1', fontName='FreeSerif', fontSize=10, leading=15, leftIndent=24, textColor=TEXT_PRIMARY),
]
story.append(Paragraph('Table of Contents', S['toc_t']))
story.append(toc)
story.append(PageBreak())

# ============================ CH 1 ============================
H1('1. Executive Summary and Vision')
H2('1.1 Vision')
B('StayEg is building India\'s most trusted discovery and operations platform for Paying Guest (PG) accommodation, starting with Bangalore - the country\'s largest PG market. The platform serves two sides of the same broken marketplace: tenants who struggle to find safe, fairly-priced, verified accommodation, and PG owners who run multi-property businesses on paper registers, WhatsApp groups and guesswork. StayEg connects both sides through a clean tenant-facing discovery experience and a full SaaS operations dashboard for owners.')
LEAD('"Every migrant and student arriving in Bangalore deserves a home they can trust in the first 48 hours - and every PG owner deserves the software to run that home professionally."')
H2('1.2 Mission')
B('Our mission is to organise the fragmented, unorganised PG rental ecosystem of India into a transparent, technology-first marketplace. StayEg makes listings discoverable, information standardised, transactions traceable and daily PG operations - rent, tenants, complaints, staff - manageable from a single dashboard that works on any phone or laptop.')
H2('1.3 Product at a Glance')
TBL(['Attribute', 'Detail'],
    [['Product', 'StayEg - PG discovery + PG owner operations platform (stayeg.in)'],
     ['Segments served', 'Tenants (discovery), PG Owners (SaaS operations), Vendors (services), Platform Admin (trust and moderation)'],
     ['Live inventory', '2,400+ real PG listings indexed across Bangalore at launch'],
     ['Delivery', 'Responsive web application (mobile-first), PWA-ready; native app planned'],
     ['Core stack', 'Next.js 16 (App Router) full-stack, TypeScript, Supabase PostgreSQL, Razorpay payments, Google Maps, JWT auth, AI assistant'],
     ['Monetisation', 'PG owner subscriptions (trial / yearly / biyearly / triyearly), verified badges, featured listings, vendor marketplace, tenant side free forever'],
     ['Document status', 'Version 1.0 - Investor and Partner Showcase Edition, December 2026']],
    ratios=[0.24, 0.76], bold_first_col=True,
    caption='Table 1-1: StayEg product snapshot.')
H2('1.4 Why This Document')
B('This PRD is the single source of truth for what StayEg is, who it serves, what every screen does, and how the backend supports it. It is written for three audiences: investors and grant committees evaluating the business (Chapters 1-4, 9, 15, 16), engineering partners and future hires implementing the product (Chapters 5-8, 10-14), and design partners who should pair this document with the companion StayEg UI/UX Design File, which specifies the complete design system and every screen\'s layout.')
CALLOUT('<b>Companion documents:</b> (1) StayEg UI/UX Design File - full design system, tokens, components and screen-by-screen specifications; (2) StayEg Investor Pitch Deck - funding narrative. Together the three files form the complete product showcase package.', 'GOLD')

# ============================ CH 2 ============================
H1('2. Market Context and Problem Statement')
H2('2.1 The Indian PG Ecosystem')
B('Paying Guest accommodation is the default housing format for India\'s floating professional and student population. Bangalore alone absorbs hundreds of thousands of new migrants every year into its IT corridors - Whitefield, Electronic City, Koramangala, HSR Layout, Marathahalli, Hebbal and beyond. Independent PGs (family-run and small-operator buildings) dominate this supply, yet remain digitally invisible: they live in word-of-mouth, notice boards and classified listings that are stale, unverified and identical-looking.')
B('Managed co-living operators (Stanza Living, Zolo, Colive and peers) proved that organised housing is a large, fundable category - but they capture only the premium slice of supply with institutional capital. The long tail of thousands of independent PGs remains unorganised, unsoftwareed and untrustworthy. StayEg targets exactly this long tail: bring discovery to tenants and operations software to owners, without requiring owners to hand over their properties.')
H2('2.2 Tenant Pain Points')
for t in ['<b>Invisible supply:</b> most independent PGs have no web presence; discovery relies on brokers, Facebook groups and street walking.',
          '<b>No trust signals:</b> classified listings lack verification, real photos, honest pricing and rule information (curfew, visitors, food, gender policy).',
          '<b>Information chaos:</b> rent components (advance, deposit, food, electricity) are opaque; comparisons are impossible.',
          '<b>Gender and fit mismatch:</b> tenants need precise filtering by gender policy (ladies / gents / co-living), room type and budget - filters that classifieds do not offer reliably.',
          '<b>Broker friction and fees:</b> tenants pay brokerage for information that should be free and open.']:
    LI(t)
H2('2.3 PG Owner Pain Points')
for t in ['<b>Zero software:</b> occupancy, rent dues, complaints and staff are tracked on paper and WhatsApp; revenue leakage is routine.',
          '<b>No digital demand channel:</b> owners depend on brokers and boards for leads, paying commissions per booking.',
          '<b>Manual rent collection:</b> chasing monthly rent, recording UPI transfers and issuing receipts consumes days each month.',
          '<b>Complaint handling without SLA:</b> maintenance issues arrive by phone at any hour and disappear without traceability.',
          '<b>No operational identity:</b> an owner running 3 properties has no dashboard, no analytics, no tenant database - nothing that scales.']:
    LI(t)
H2('2.4 Why Now')
B('Three forces converge: (1) UPI and mobile-first behaviour make digital rent payment and eKYC normal for both owners and tenants; (2) cloud infrastructure costs have collapsed - a full SaaS stack for a 20-bed PG can cost the platform pennies per day; (3) DPDP Act 2023 and rising safety expectations create demand for verified, accountable housing intermediaries. StayEg\'s asset-light model - software and marketplace, not beds - lets it scale across cities without real-estate capital risk.')
CALLOUT('<b>Market sizing (indicative, to be validated in diligence):</b> India organised co-living/PG spend is estimated in the low-single-digit billions of USD and growing double digits annually; Bangalore is the single largest PG market. StayEg\'s serviceable market = listing subscriptions + value-added services across India\'s estimated 100K+ independent PG operators.', 'WARN')

# ============================ CH 3 ============================
H1('3. Users and Personas')
H2('3.1 Persona Overview')
B('StayEg is a four-role platform. The two commercial roles - Tenant and PG Owner - define the product; Vendor and Admin exist to keep the marketplace trustworthy and services complete. All personas share one design language and one account system, with role-scoped views.')
TBL(['Persona', 'Who they are', 'Primary goals', 'Success looks like'],
    [['Priya - Tenant (student / early professional)', '22-28, new to Bangalore, mobile-first, budget 6K-15K/month, needs ladies PG near office or college', 'Find verified PG matching gender, budget and location; compare honestly; book or express interest without brokers', 'Shortlist in under 15 minutes; visit or confirm within 48 hours'],
     ['Ramesh - PG Owner (3 properties, 60 beds)', '45-60, family operator, WhatsApp-native, limited English, zero software experience', 'Fill vacant beds faster; track rent and dues; handle complaints; run staff', 'All 60 beds visible and manageable from one dashboard; zero missed rent cycles'],
     ['Suresh - Vendor (plumber / electrician / cleaner)', 'Local service provider serving PG buildings', 'Discover PG clients; receive assigned jobs; track earnings', 'Steady job flow from platform with clear payment terms'],
     ['StayEg Ops - Admin', 'Platform trust and content team', 'Verify owners and listings; approve claims; moderate complaints and reviews; monitor health', 'Queue cleared daily; fraud kept out; marketplace KPIs green']],
    ratios=[0.16, 0.30, 0.30, 0.24], bold_first_col=True,
    caption='Table 3-1: Primary personas and their success criteria.')
H2('3.2 Jobs to be Done')
LI('<b>Tenant:</b> "When I move to a new city, I want to find a safe PG that matches my gender, budget and commute, so that I can settle in without being cheated or paying brokerage."')
LI('<b>Owner:</b> "When I run my PG month to month, I want rent, tenants, complaints and staff in one place, so that I stop losing money to manual errors and vacant beds."')
LI('<b>Platform:</b> "When a new owner claims a listing, I want identity verified before granting control, so that tenants are never misled by fake claims."')

# ============================ CH 4 ============================
H1('4. Product Scope and Release Plan')
H2('4.1 Scope Boundary')
B('StayEg is tenant-first: the discovery experience is open, free and requires no login to browse. Owner tooling is the monetised surface. The platform does not own or manage beds - it is a pure software and marketplace layer, which keeps capital requirements low and city expansion fast.')
TBL(['Capability area', 'In scope (v1)', 'Out of scope (v1)'],
    [['Discovery', 'Directory of 2,400+ Bangalore PGs, gender/price search, PG detail pages, reviews, interest capture (leads)', 'End-to-end online agreement signing; full booking payments for unclaimed PGs'],
     ['Tenant account', 'Email OTP signup, password login, password reset, profile, saved interest, bookings, payments, complaints', 'Wallet; multi-city saved searches (planned)'],
     ['Owner SaaS', 'Claim or create PG listing, rooms and beds, tenants, rent records, complaints, workers, vendors, QR onboarding, analytics, export', 'Accounting/GST filing; staff payroll (planned)'],
     ['Payments', 'Razorpay integration for tenant payments; webhook verification; coupons', 'Owner-side subscription auto-debit (planned upgrade)'],
     ['Trust', 'Owner KYC upload and admin verification, verification badges, report/moderation, safe-use policy', 'Third-party background-check API integration (planned)'],
     ['Support', 'In-app AI assistant, guides, feedback, feature polls, contact', 'Voice/phone support (later)']],
    ratios=[0.16, 0.50, 0.34], bold_first_col=True,
    caption='Table 4-1: v1 scope boundary.')
H2('4.2 Release Strategy')
TBL(['Release', 'Theme', 'Highlights'],
    [['R1 - Foundation (shipped)', 'Discovery + trust rails', '2,400+ listings live, directory search with server-side gender filtering, detail pages, email OTP auth, guest leads, SEO/sitemap, PWA manifest'],
     ['R2 - Owner SaaS (in progress)', 'Owner operations dashboard', 'Profile setup, PG setup wizard, rooms/beds, tenants, rent, complaints, workers, vendors, QR onboarding, analytics, claim flow with admin verification'],
     ['R3 - Monetisation (next)', 'Owner subscriptions live', 'Subscription plans with Razorpay, verified badge issuance, featured listings, invoice trail'],
     ['R4 - Scale (planned)', 'Mobile app + city expansion', 'React Native tenant app with push notifications, second city (Hyderabad/Pune), vendor marketplace expansion']],
    ratios=[0.22, 0.24, 0.54], bold_first_col=True,
    caption='Table 4-2: Release plan. R1-R2 status reflects the live platform at documentation date.')

# ============================ CH 5 ============================
H1('5. Functional Requirements - Tenant Experience')
LEAD('Requirement IDs use FR-T-xx (tenant). Priority: M = must-have (v1), S = should-have, C = could-have. All tenant discovery is usable without login; actions require an account.')
H2('5.1 Discovery and Search')
TBL(['ID', 'Requirement', 'Priority'],
    [['FR-T-01', 'Directory view of all PG listings with card grid: photo, name, area, price band, gender badge, rating', 'M'],
     ['FR-T-02', 'Free-text search across PG name, area and locality', 'M'],
     ['FR-T-03', 'Gender policy filter (Male / Female / Unisex) executed server-side against listing names and categories with client-side precision re-check', 'M'],
     ['FR-T-04', 'Price ceiling filter with server-side pagination and automatic top-up fetching so results never dead-end', 'M'],
     ['FR-T-05', 'Detail page: image gallery, amenities, room types, pricing, rules, location map, reviews, similar PGs', 'M'],
     ['FR-T-06', 'Guest lead capture: non-logged-in users can express interest; lead stored against the PG and surfaced to owner/admin', 'M'],
     ['FR-T-07', 'Featured listing strip on home and directory for monetised placements', 'S'],
     ['FR-T-08', 'Recently viewed and saved preferences persisted across sessions', 'S']],
    ratios=[0.10, 0.74, 0.16], caption='Table 5-1: Discovery requirements.')
H2('5.2 Account and Authentication')
B('Authentication is real and production-grade: signup uses a six-digit OTP sent to the tenant\'s email; the OTP is verified server-side; the tenant then sets a userId and password; subsequent logins use identifier plus password against hashed credentials with JWT session issuance. A rate-limit fallback issues in-app codes when the email provider throttles, so signup never dead-ends. Password reset follows the same OTP proof-of-ownership path.')
TBL(['ID', 'Requirement', 'Priority'],
    [['FR-T-09', 'Email OTP signup flow with server-side verification and expiry', 'M'],
     ['FR-T-10', 'Account creation with unique userId and strong password; write-through to platform user store', 'M'],
     ['FR-T-11', 'Password login returning JWT; session persisted client-side with secure storage keys', 'M'],
     ['FR-T-12', 'Forgot password / reset via OTP verification; change password for logged-in users', 'M'],
     ['FR-T-13', 'Tenant profile: name, photo (avatar), occupation, phone; profile drives personalised home', 'M'],
     ['FR-T-14', 'Logout with token invalidation on the client', 'M']],
    ratios=[0.10, 0.74, 0.16], caption='Table 5-2: Authentication requirements.')
H2('5.3 Stay Lifecycle')
TBL(['ID', 'Requirement', 'Priority'],
    [['FR-T-15', 'Booking request against claimed PGs with move-in date and room preference; owner sees request in dashboard', 'M'],
     ['FR-T-16', 'My Bookings: status tracking (pending / confirmed / active / completed / cancelled)', 'M'],
     ['FR-T-17', 'Payments via Razorpay: rent, advance and security deposit; server-side order creation, signature verification and webhook reconciliation; coupon support', 'M'],
     ['FR-T-18', 'My Stay: current PG summary, tenure, documents placeholder', 'M'],
     ['FR-T-19', 'Complaints: raise against category (maintenance, cleanliness, noise, safety, general) with priority and status lifecycle visible to tenant and owner', 'M'],
     ['FR-T-20', 'Ratings and reviews on claimed PGs with helpfulness votes; moderation via reports', 'S'],
     ['FR-T-21', 'Nearby services around a PG: food, gym, laundry, metro, hospitals via places integration', 'S'],
     ['FR-T-22', 'Community feed for tenant cohorts; feature polls so users vote on roadmap', 'C'],
     ['FR-T-23', 'AI assistant: in-app chat answering stay, payment and platform questions from backend context', 'S'],
     ['FR-T-24', 'Feedback page plus app-feedback API pipeline for product research', 'S']],
    ratios=[0.10, 0.74, 0.16], caption='Table 5-3: Stay lifecycle requirements.')

# ============================ CH 6 ============================
H1('6. Functional Requirements - PG Owner Dashboard')
LEAD('The owner dashboard is the monetised core of StayEg: a complete, mobile-friendly SaaS that turns a paper-register PG business into a professional operation. Requirement IDs use FR-O-xx.')
H2('6.1 Onboarding, Profile and Claiming')
B('Because 2,400+ listings already exist in the directory, owners do not start from zero: they claim their building. Claiming is identity-gated - the owner submits business details and KYC documents, an admin verifies the claim, and only then is the listing linked to the owner account. New owners without an existing listing go through a guided setup wizard. Owner profile setup (name, photo, contact, PG brand name, WhatsApp number) is a first-class onboarding step; the dashboard will not feel complete until the profile is finished.')
TBL(['ID', 'Requirement', 'Priority'],
    [['FR-O-01', 'Owner signup and login (same OTP + password rails as tenants, role = OWNER)', 'M'],
     ['FR-O-02', 'Owner profile setup wizard: personal details, photo, contact, PG brand, WhatsApp; profile completeness indicator', 'M'],
     ['FR-O-03', 'Claim an existing directory listing: search, claim with proof, admin approval queue, verified link to account', 'M'],
     ['FR-O-04', 'Create new PG listing via multi-step setup wizard: identity, location (map picker), amenities, rooms, photos, pricing, rules', 'M'],
     ['FR-O-05', 'KYC upload (identity, address, property proof) with status tracking and admin verification', 'M'],
     ['FR-O-06', 'Listing review workflow: submitted listings enter PENDING state; admin approves to APPROVED for public visibility', 'M']],
    ratios=[0.10, 0.74, 0.16], caption='Table 6-1: Onboarding and claim requirements.')
H2('6.2 Operations Modules')
TBL(['ID', 'Requirement', 'Priority'],
    [['FR-O-07', 'PG management: edit listing, photos (upload pipeline), amenities, pricing, publish status, customisation (branding, WhatsApp settings)', 'M'],
     ['FR-O-08', 'Rooms and beds: define rooms (single / double / triple / dormitory), beds with per-bed status (available / occupied / maintenance); bed-level availability feeds public listing', 'M'],
     ['FR-O-09', 'Tenant management: tenant roster per PG, tenant detail, status, join via QR code self-onboarding', 'M'],
     ['FR-O-10', 'Rent management: monthly rent records per tenant, due tracking, payment marking, rent history export', 'M'],
     ['FR-O-11', 'Complaint management: incoming tenant complaints with category/priority, status workflow (open, in progress, resolved, closed)', 'M'],
     ['FR-O-12', 'Worker management: staff roles (security, cleaner, cook, manager, maintenance) with shifts and contact', 'S'],
     ['FR-O-13', 'Vendor management: service vendor directory usage (plumber, electrician, cleaner, painter, carpenter, WiFi, general) and assignment', 'S'],
     ['FR-O-14', 'QR onboarding: printable QR per PG; scanning opens tenant join page bound to that PG', 'M'],
     ['FR-O-15', 'Analytics dashboard: occupancy, revenue view, bed availability, tenant counts, recent activity', 'M'],
     ['FR-O-16', 'Global search across tenants, rooms, complaints and settings from the dashboard header', 'S'],
     ['FR-O-17', 'Notifications centre with preferences; activity log of dashboard actions', 'S'],
     ['FR-O-18', 'Data export (CSV) of tenants and rent records for accountants', 'S'],
     ['FR-O-19', 'AI assistant for owners: how-do-I guidance and operational summaries', 'C'],
     ['FR-O-20', 'Subscription management: FREE_TRIAL, YEARLY, BIYEARLY, TRIYEARLY plans with Razorpay checkout (R3)', 'M (R3)']],
    ratios=[0.10, 0.74, 0.16], caption='Table 6-2: Owner operations requirements.')
CALLOUT('<b>Design principle:</b> every owner module is usable one-handed on a 6-inch phone, because PG owners live on mobile. Desktop is a power view, not a requirement.', 'GREEN')

# ============================ CH 7 ============================
H1('7. Functional Requirements - Vendor and Admin')
H2('7.1 Vendor Experience')
B('Vendors are the service arm of the marketplace. v1 ships a directory-backed vendor module for owners to record and assign vendors; the next release exposes a vendor-facing dashboard where vendors see assigned jobs and earnings.')
TBL(['ID', 'Requirement', 'Priority'],
    [['FR-V-01', 'Vendor registration with service type (plumber, electrician, cleaner, painter, carpenter, WiFi, general)', 'S'],
     ['FR-V-02', 'Vendor dashboard: assigned services, status updates, earnings view', 'S'],
     ['FR-V-03', 'Owner-vendor assignment: complaint or job routed to vendor with tracking', 'S']],
    ratios=[0.10, 0.74, 0.16], caption='Table 7-1: Vendor requirements.')
H2('7.2 Admin and Trust Operations')
B('Admin is the trust engine. Every claim, listing and KYC document passes through admin verification before public trust badges are granted; complaints and reviews are moderated; and platform health is observable through analytics and activity logs.')
TBL(['ID', 'Requirement', 'Priority'],
    [['FR-A-01', 'Admin dashboard: platform-wide KPIs, users, listings, health', 'M'],
     ['FR-A-02', 'Owner approval queue for listing claims with approve / reject actions and audit trail', 'M'],
     ['FR-A-03', 'Listing verification queue: PENDING listings reviewed and approved for public visibility', 'M'],
     ['FR-A-04', 'KYC admin review: document inspection, verification status changes, badges', 'M'],
     ['FR-A-05', 'User management across roles; activity log of sensitive actions', 'M'],
     ['FR-A-06', 'Moderation: reports on listings/reviews/complaints; feature polls and app feedback dashboards for research', 'S']],
    ratios=[0.10, 0.74, 0.16], caption='Table 7-2: Admin requirements.')

# ============================ CH 8 ============================
H1('8. Page-by-Page Specification')
LEAD('StayEg ships as a single application with role-scoped views. The complete view inventory below matches the shipped codebase; the UI/UX Design File specifies each screen\'s layout in design detail.')
H2('8.1 Public and Auth Views')
TBL(['View', 'Screen', 'Purpose'],
    [['LANDING', 'Hero landing', 'Brand entry: value proposition, featured PGs, entry to directory and pricing'],
     ['PG_LISTING', 'PG directory', 'Searchable, filterable catalogue of all verified and unverified listings with gender and price filters'],
     ['PG_DETAIL', 'PG detail (internal)', 'Full detail for platform-native PG records with booking CTA'],
     ['PG_DIRECTORY_DETAIL', 'Directory detail', 'Rich detail page for directory listings: gallery, amenities, map, reviews, interest CTA, similar PGs'],
     ['PRICING', 'Pricing', 'Owner subscription plans and platform value explanation'],
     ['OWNER_CLAIM', 'Claim listing', 'Owner claims an existing directory listing with verification proof'],
     ['LOGIN / SIGNUP / FORGOT_PASSWORD', 'Auth suite', 'Email OTP signup, password login, password reset - shared by tenants and owners']],
    ratios=[0.24, 0.18, 0.58], bold_first_col=True, caption='Table 8-1: Public and auth views.')
H2('8.2 Tenant Views')
TBL(['View', 'Screen', 'Purpose'],
    [['TENANT_HOME', 'Tenant home', 'Mobile-first personalised home: greeting, featured PGs, quick actions, recent activity'],
     ['TENANT_EXPLORE', 'Explore', 'Full search and filter experience over the directory with persistent filter state'],
     ['TENANT_MY_STAY', 'My stay', 'Current accommodation summary and tenure for active tenants'],
     ['TENANT_SUPPORT', 'Support', 'AI assistant chat plus help resources'],
     ['TENANT_GUIDE', 'User guide', 'Onboarding walkthrough, tooltips and FAQ'],
     ['TENANT_PROFILE', 'Tenant profile', 'Personal details, avatar, preferences'],
     ['MY_BOOKINGS', 'Bookings', 'Booking history and status tracking'],
     ['PAYMENTS', 'Payments', 'Payment history, dues, Razorpay checkout entry'],
     ['COMPLAINTS', 'Complaints', 'Raise and track complaints'],
     ['NEARBY', 'Nearby services', 'Map-driven services around the tenant\'s PG'],
     ['COMMUNITY', 'Community', 'Tenant community feed and coming-soon modules'],
     ['FEEDBACK / POLLS', 'Voice', 'Product feedback submission and roadmap polls']],
    ratios=[0.24, 0.18, 0.58], bold_first_col=True, caption='Table 8-2: Tenant views.')
H2('8.3 Owner Dashboard Views')
TBL(['View', 'Screen', 'Purpose'],
    [['OWNER_DASHBOARD', 'Dashboard home', 'KPI cards (occupancy, revenue, tenants, complaints), recent activity, alerts'],
     ['OWNER_PGS', 'PG management', 'List of owned PGs; entry to setup wizard, edit, customise, image upload'],
     ['OWNER_ROOMS', 'Rooms and beds', 'Room definitions and per-bed status board'],
     ['OWNER_TENANTS', 'Tenants', 'Tenant roster, details, QR join management'],
     ['OWNER_RENT', 'Rent', 'Monthly rent ledger with due tracking and export'],
     ['OWNER_VENDORS', 'Vendors', 'Vendor directory and assignments'],
     ['OWNER_WORKERS', 'Workers', 'Staff roster with roles and shifts'],
     ['OWNER_COMPLAINTS', 'Complaints', 'Complaint queue with status workflow'],
     ['OWNER_QR', 'QR onboarding', 'QR generator per PG for tenant self-join'],
     ['OWNER_SUPPORT', 'Support', 'Contact channels, guides, AI assistant'],
     ['OWNER_PROFILE', 'Owner profile', 'Profile settings, WhatsApp settings, customisation']],
    ratios=[0.24, 0.18, 0.58], bold_first_col=True, caption='Table 8-3: Owner dashboard views.')
H2('8.4 Vendor, Admin and Policy Views')
TBL(['View', 'Screen', 'Purpose'],
    [['VENDOR_DASHBOARD / SERVICES / EARNINGS', 'Vendor suite', 'Vendor job board and earnings tracking'],
     ['ADMIN_DASHBOARD / ADMIN_USERS', 'Admin suite', 'Platform KPIs and user management'],
     ['ADMIN_VERIFICATION', 'Verification', 'Owner approval, listing review and KYC queues'],
     ['TERMS / PRIVACY / REFUND_POLICY', 'Legal', 'Terms of use, privacy policy, refund policy'],
     ['ABOUT / CONTACT / HELP / HOW_IT_WORKS / SAFE_USE', 'Informational', 'Company, contact, help centre, how-it-works, safe-use guidance'],
     ['join/[pgId]', 'QR tenant join', 'Public route opened by owner QR codes; binds tenant onboarding to a specific PG']],
    ratios=[0.30, 0.16, 0.54], bold_first_col=True, caption='Table 8-4: Vendor, admin and policy views.')

# ============================ CH 9 ============================
H1('9. Business Model and Monetisation')
H2('9.1 Revenue Architecture')
B('StayEg monetises the supply side and the service layer while keeping the tenant side free to maximise demand liquidity. The model is a classic SaaS-plus-marketplace hybrid: recurring owner subscriptions create predictable revenue; verification and promotion create high-margin add-ons; the vendor layer opens a services take-rate as the marketplace densifies.')
TBL(['Stream', 'Description', 'Phase', 'Indicative pricing (INR)'],
    [['Owner subscriptions', 'Full dashboard access: trial, then yearly / 2-yearly / 3-yearly plans billed via Razorpay', 'R3', 'Free 30-day trial; 2,499-7,999 per year tiered by property count'],
     ['Verified badge', 'Identity + KYC verification with public trust badge; annual renewal', 'R3', '499-1,999 per listing per year'],
     ['Featured listings', 'Boosted placement on home, directory top and explore results', 'R3', '999-2,999 per listing per month'],
     ['Vendor marketplace', 'Commission or lead fee on paid service jobs routed to vendors', 'R4', '8-15% of job value'],
     ['Booking facilitation', 'Advance/deposit collection rails for claimed PGs (optional, owner-funded convenience)', 'R4', '1-2% of transaction'],
     ['Tenant side', 'Free forever - demand engine, not a revenue line', 'All', 'Free']],
    ratios=[0.20, 0.40, 0.10, 0.30], bold_first_col=True,
    caption='Table 9-1: Revenue streams. Pricing is indicative and will be validated with owner cohorts during R3.')
H2('9.2 Unit Economics Logic')
B('The economics are attractive because the platform\'s marginal cost per PG is near zero: one onboarded owner consumes software that costs the platform a fraction of a percent of the subscription price in cloud costs. Acquisition strategy is city-dense: seed the directory with listings (already done for Bangalore - 2,400+), convert owners to claimed, verified accounts, then convert claims to subscriptions. Trust infrastructure (KYC, verification) doubles as a paid product and a moat - directories without verification cannot match the badge.')
H2('9.3 Expansion Levers')
LI('<b>City playbook:</b> the Bangalore stack (directory seeding, owner outreach, QR onboarding kits) is repeatable per city with modest incremental cost.')
LI('<b>Bed-depth revenue:</b> per-bed services - insurance, tenant verification reports, smart-lock partnerships - ride on the operations data layer.')
LI('<b>Data products:</b> anonymised locality-level rent benchmarks for owners and developers (privacy-safe aggregates) in later releases.')

# ============================ CH 10 ============================
H1('10. Backend Architecture and API Catalog')
H2('10.1 Architecture Overview')
B('StayEg is a full-stack Next.js 16 application (App Router) with API routes as the backend tier - one deployable, zero microservice sprawl at this stage. Supabase (PostgreSQL) is the system of record; JWT-based authentication protects role-scoped routes; Razorpay handles payments with server-side signature verification and webhooks; Google Maps powers geocoding, map pickers and nearby search. Static assets and listing images are served through the platform\'s image optimisation pipeline (automatic WebP, responsive sizes, long cache TTL), which cut listing image payloads by roughly an order of magnitude in production measurements.')
TBL(['Layer', 'Technology', 'Notes'],
    [['Frontend', 'Next.js 16 App Router, TypeScript, Tailwind CSS 4, shadcn/ui, Framer Motion', 'Mobile-first, role-scoped views, PWA manifest'],
     ['API tier', 'Next.js API routes (85+ endpoints)', 'Thin controllers over data layer; consistent JSON errors'],
     ['Database', 'Supabase PostgreSQL', 'Directory, users, operations; server-side filtering for scale'],
     ['Auth', 'JWT sessions, email OTP, hashed passwords', 'Role-based access: TENANT / OWNER / VENDOR / ADMIN'],
     ['Payments', 'Razorpay orders + signature verification + webhooks', 'Coupons; refund policy hooks'],
     ['Maps and places', 'Google Maps (geocode, pickers, nearby)', 'Used by listings, tenant nearby, owner setup'],
     ['AI', 'Server-side LLM assistant endpoint', 'Tenant support and owner guidance'],
     ['Platform ops', 'Health endpoint, telemetry, SEO sitemap, env guard', 'Uptime checks and configuration safety']],
    ratios=[0.16, 0.42, 0.42], bold_first_col=True, caption='Table 10-1: Architecture layers.')
H2('10.2 API Catalog (Live Endpoints)')
B('The catalog below summarises the shipped API surface by domain; counts match the codebase at documentation date. All endpoints are versionable behind the /api prefix and return consistent JSON envelopes.')
TBL(['Domain', 'Representative endpoints', 'Count'],
    [['Authentication', 'email-otp (send/verify), tenant-signup, login, logout, forgot-password, reset-password, change-password, send-otp, phone-otp, verify-otp, verify-email, check-username, credential', '13'],
     ['Directory', 'pg-directory (list/detail), pg-directory reviews, interest, claim, claim/admin', '6'],
     ['PG operations', 'pgs, pgs/[id], pg-setup, pg-setup/review, pg-owner-profile, rooms, beds, owner/access', '8'],
     ['Stay operations', 'bookings, tenants, tenants/[id], rent-records, complaints, reviews, reviews/[id]/helpful', '7'],
     ['Payments', 'payments, create-order, razorpay, verify, webhook, coupons', '6'],
     ['People and services', 'vendors, workers, messages, messages/send, community, notifications, notifications/preferences', '7'],
     ['Trust and admin', 'kyc, kyc/admin, kyc/verification, verification-requests, admin/approve-owner, admin/approve-owner/action, reports, activity-log, analytics', '9'],
     ['Location', 'nearby-services, places, geocode', '3'],
     ['Engagement', 'app-feedback, feature-polls, leads/guest, contact, ai-chat', '5'],
     ['Platform', 'health, telemetry, seo, qr/[pgId], plus setup/db maintenance suite', '5+']],
    ratios=[0.22, 0.66, 0.12], bold_first_col=True, caption='Table 10-2: API surface by domain (85+ endpoints shipped).')
H2('10.3 Authentication and Authorisation Model')
LI('<b>Session:</b> server-issued JWT after OTP-verified signup or password login; client persists token and user object under namespaced storage keys.')
LI('<b>Roles:</b> TENANT, OWNER, VENDOR, ADMIN; owner endpoints require owner-role claims; admin endpoints require admin secrets and are audited via activity-log.')
LI('<b>Verification gates:</b> claim approval, listing approval and KYC verification are separate state machines; public trust badges render only from verified state.')
LI('<b>Resilience:</b> email-provider rate limits (HTTP 429) fall back to in-app OTP delivery so onboarding completes even under throttling.')

# ============================ CH 11 ============================
H1('11. Data Model')
B('The data model separates public marketplace data (directory, reviews) from operations data (beds, tenants, rent) linked through ownership and verification state. Enumerations below are canonical from the shipped type system.')
TBL(['Entity', 'Purpose', 'Key fields / states'],
    [['users', 'All roles\' identity records', 'userId, email, role, hashed credentials, profile fields'],
     ['pg_directory', 'Marketplace listings (2,400+ live)', 'pg name, category, gender policy (derived), price band, locality, images, verification state'],
     ['pg (platform PG)', 'Owner-managed property records', 'owner link, status (PENDING/APPROVED/REJECTED), amenities, rules, geo'],
     ['rooms / beds', 'Physical inventory', 'room type (SINGLE/DOUBLE/TRIPLE/DORMITORY); bed status AVAILABLE/OCCUPIED/MAINTENANCE'],
     ['tenants', 'Owner-side tenant roster', 'PG link, personal details, tenure, status'],
     ['bookings', 'Tenant booking requests', 'status PENDING/CONFIRMED/ACTIVE/COMPLETED/CANCELLED, move-in date, room preference'],
     ['payments', 'Razorpay-backed transactions', 'type RENT/ADVANCE/SECURITY_DEPOSIT, status, method (UPI/cards/net-banking), coupon'],
     ['rent_records', 'Owner rent ledger', 'tenant, month, amount, due/paid state'],
     ['complaints', 'Issue lifecycle', 'category MAINTENANCE/CLEANLINESS/NOISE/SAFETY/GENERAL, priority, status OPEN to CLOSED'],
     ['reviews / reports', 'UGC and moderation', 'rating, text, helpful votes; report targets'],
     ['kyc / verification_requests', 'Trust pipeline', 'status NOT_STARTED/PENDING/VERIFIED/REJECTED, documents'],
     ['vendors / workers', 'Service layer', 'vendor types; worker roles SECURITY/CLEANER/COOK/MANAGER/MAINTENANCE, shifts'],
     ['notifications / messages', 'Communications', 'per-user preferences; owner-tenant messaging'],
     ['leads / interest', 'Guest demand capture', 'guest contact against listing, owner visibility'],
     ['app_feedback / feature_polls', 'Product research', 'feedback entries; poll options and votes'],
     ['activity_log', 'Audit trail', 'actor, action, target, timestamp']],
    ratios=[0.20, 0.26, 0.54], bold_first_col=True, caption='Table 11-1: Core entities. Relations follow role-scoped ownership (owner -> pgs -> rooms -> beds -> tenants -> rent_records).')

# ============================ CH 12 ============================
H1('12. Infrastructure and DevOps')
H2('12.1 Environment and Operations')
B('The production posture is intentionally boring and cheap to run: one Node server, one managed Postgres, one CDN. Environment configuration is guarded by a canonical-file recovery mechanism that restores critical env vars if corrupted - a small but battle-tested reliability detail. Health and telemetry endpoints support uptime checks; the sitemap and SEO routes keep the directory indexable, which is the top of the demand funnel.')
TBL(['Concern', 'Approach'],
    [['Hosting', 'Node (Next.js) behind a gateway; single-origin API routing with port transforms for auxiliary services'],
     ['Database', 'Supabase Postgres with daily logical backups; schema migrations via push pipeline'],
     ['Secrets', 'Env guard: canonical env snapshot with automated restore and startup verification (ENV_OK gate)'],
     ['Observability', '/api/health for liveness; client telemetry pipeline for usage analytics'],
     ['Image delivery', 'next/image optimisation: WebP, responsive widths, 24h+ cache TTL; remote pattern allowlist'],
     ['SEO', 'Programmatic sitemap, per-listing detail pages, structured metadata'],
     ['PWA', 'Web app manifest enabling install-to-homescreen on Android and iOS'],
     ['CI path', 'Lint gates on every change; planned GitHub Actions for typecheck, build and preview deploys']],
    ratios=[0.20, 0.80], bold_first_col=True, caption='Table 12-1: Infrastructure posture.')

# ============================ CH 13 ============================
H1('13. Mobile Application Strategy')
H2('13.1 Today: Mobile-First Web and PWA')
B('The tenant experience is designed mobile-first and ships as an installable PWA: every core flow - search, filters, detail, interest, bookings, payments, complaints - is complete on a 360px viewport. Owner modules are equally usable on phones, matching how owners actually work.')
H2('13.2 Native App Plan (R4)')
TBL(['Element', 'Decision'],
    [['Framework', 'React Native (Expo) sharing API tier and design tokens with web'],
     ['Phase 1 scope', 'Tenant app: discovery, saved searches, push notifications for booking/complaint status, one-tap interest'],
     ['Phase 2 scope', 'Owner app: dashboard KPIs, rent reminders, complaint alerts, camera-based KYC and photo upload'],
     ['Store strategy', 'Single codebase per role via role-scoped navigation; Play Store first, App Store follow'],
     ['Offline posture', 'Read-cache of shortlisted PGs and dashboard summaries; write actions require connectivity'],
     ['Push rails', 'Server-driven notifications with per-user preferences already in the data model']],
    ratios=[0.22, 0.78], bold_first_col=True, caption='Table 13-1: Native app decisions.')

# ============================ CH 14 ============================
H1('14. Security and India Compliance')
H2('14.1 Application Security')
LI('<b>Credentials:</b> passwords stored hashed; OTPs expire and are single-purpose; login rate limiting with in-app fallback codes under provider throttling.')
LI('<b>Sessions:</b> JWT with role claims; client-side storage namespaced; logout invalidation.')
LI('<b>Payments:</b> Razorpay order creation server-side; signature verification before fulfilment; webhook reconciliation; no card data touches platform storage.')
LI('<b>Input safety:</b> parameterised data access via the Supabase client; server-side validation on auth and payment routes; moderation and report pipelines for UGC.')
H2('14.2 India Regulatory Mapping')
TBL(['Regulation', 'Relevance', 'StayEg posture'],
    [['DPDP Act 2023', 'Personal data of tenants and owners (identity, contact, KYC)', 'Consent-based collection, purpose limitation, deletion on request path, encrypted transport, access control by role'],
     ['IT Act and rules', 'Intermediary obligations for UGC (reviews, community)', 'Report/moderation flows, safe-use policy, grievance contact page'],
     ['KYC norms (voluntary best practice)', 'Owner verification credibility', 'Document upload, admin review, status machine, badge only on VERIFIED'],
     ['RERA awareness', 'PGs are generally outside RERA, but claims must stay honest', 'Listing content rules; verification statements describe checks actually performed'],
     ['Consumer protection', 'Refund and advertising claims', 'Published refund policy; pricing transparency; no misleading badge claims'],
     ['Data localisation trend', 'Fintech-adjacent caution', 'Supabase region pinned to India-adjacent data residency; payment data stays with PSP']],
    ratios=[0.22, 0.32, 0.46], bold_first_col=True, caption='Table 14-1: Compliance posture summary (operational detail in legal pages shipped on the platform).')
H2('14.3 Trust Product as Moat')
B('Verification is both a compliance answer and a commercial feature: badges require document review, which is costly to fake and valuable to display. This aligns incentives - tenants trust verified listings, owners pay for the badge, and the platform accumulates a verified-inventory moat competitors must rebuild city by city.')

# ============================ CH 15 ============================
H1('15. KPIs and Success Metrics')
H2('15.1 Metric Framework')
B('The north star is <b>monthly verified tenant-connections</b>: count of tenant interest expressions and bookings that connect a real tenant to a real, verified PG in the month. It couples demand (tenants acting) with supply quality (verified PGs) and is directly monetisable as the owner base converts to subscriptions.')
TBL(['Layer', 'Metric', 'Definition', '12-month target'],
    [['Supply', 'Listings indexed', 'PGs in directory with usable data', '10,000+ across 2 cities'],
     ['Supply', 'Claimed listings', 'Listings linked to a verified owner account', '25% of indexed'],
     ['Supply', 'Verified badges live', 'KYC-verified listings with badge', '1,000+'],
     ['Demand', 'Monthly active tenants', 'Users exploring directory or app', '50,000+'],
     ['Demand', 'Interest conversion', 'Guest leads + logged interest per 100 detail views', '8+'],
     ['Revenue', 'Paying owners', 'Active subscriptions', '800+'],
     ['Trust', 'Complaint resolution', 'Owner complaints resolved within SLA', '80% within 72h'],
     ['Product', 'Owner dashboard retention', 'Owners active weekly / claimed', '60%+']],
    ratios=[0.12, 0.24, 0.38, 0.26], bold_first_col=True, caption='Table 15-1: KPI targets (management estimates to be re-based at fundraising).')

# ============================ CH 16 ============================
H1('16. Roadmap')
H2('16.1 Themes by Horizon')
TBL(['Horizon', 'Theme', 'Key deliverables'],
    [['Now (0-3 months)', 'Finish owner SaaS + monetise', 'Owner profile setup completion flow; claim-to-verification pipeline at scale; subscriptions (Razorpay) live; verified badge issuance; featured listings'],
     ['Next (3-6 months)', 'Trust density + tenant depth', '1,000 verified badges; reviews at scale; saved searches and alerts; native tenant app beta (Android); vendor marketplace v1 in Bangalore'],
     ['Later (6-12 months)', 'City two + operations depth', 'Second city launch (Hyderabad or Pune) using the Bangalore playbook; owner mobile app; rent automation (reminders, auto-receipts); API partnerships with broker networks'],
     ['Exploring', 'Fintech rails', 'Owner rent-collection advances; tenant deposit escrow; insurance distribution on verified beds']],
    ratios=[0.18, 0.24, 0.58], bold_first_col=True, caption='Table 16-1: Roadmap horizons.')
H2('16.2 Funding Readiness')
B('StayEg is structured to accept Indian funding tracks cleanly: DPIIT startup recognition path, Startup India Seed Fund Scheme eligibility (DPIIT-recognised, <10 years, innovation-led software), state startup (Karnataka Elevate) programmes, and standard VC seed instruments (SAFE/CCPS). The PRD, design file and pitch deck in this package plus the live platform (stayeg.in) constitute the diligence-ready product showcase. Use of funds at seed: product engineering (owner SaaS + apps), verification operations team, city-two playbook execution, and 18-month runway.')

# Footer
def on_page(canvas, doc):
    canvas.saveState()
    canvas.setFont('FreeSerif', 8)
    canvas.setFillColor(TEXT_MUTED)
    canvas.drawString(MARGIN, 0.45 * inch, 'StayEg - Product Requirements Document v1.0')
    canvas.drawRightString(A4[0] - MARGIN, 0.45 * inch, f'Page {doc.page}')
    canvas.setStrokeColor(BORDER)
    canvas.setLineWidth(0.5)
    canvas.line(MARGIN, 0.55 * inch, A4[0] - MARGIN, 0.55 * inch)
    canvas.restoreState()

doc = TocDocTemplate(OUT, pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN,
                     topMargin=0.8 * inch, bottomMargin=0.85 * inch,
                     title='StayEg Product Requirements Document v1.0',
                     author='StayEg Product Team')
doc.multiBuild(story, onFirstPage=on_page, onLaterPages=on_page)
print('PRD body OK:', OUT)
