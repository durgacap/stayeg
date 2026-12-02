#!/usr/bin/env python3
"""StayEg UI/UX Design File - body PDF generator (ReportLab)."""
import hashlib
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import inch
from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_JUSTIFY
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
                                PageBreak, CondPageBreak)
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily

OUT = "/home/z/my-project/deliverables/build_uiux_body.pdf"
FONT_DIR = "/usr/share/fonts"

pdfmetrics.registerFont(TTFont("FreeSerif", f"{FONT_DIR}/truetype/freefont/FreeSerif.ttf"))
pdfmetrics.registerFont(TTFont("FreeSerif-Bold", f"{FONT_DIR}/truetype/freefont/FreeSerifBold.ttf"))
pdfmetrics.registerFont(TTFont("FreeSerif-Italic", f"{FONT_DIR}/truetype/freefont/FreeSerifItalic.ttf"))
registerFontFamily("FreeSerif", normal="FreeSerif", bold="FreeSerif-Bold", italic="FreeSerif-Italic")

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
S['mono'] = ParagraphStyle('Mono', fontName='FreeSerif', fontSize=9, leading=13,
                           textColor=TEXT_PRIMARY, alignment=TA_LEFT)

story = []

def h(text, level=0, style=None):
    st = style or (S['h1'] if level == 0 else S['h2'] if level == 1 else S['h3'])
    key = 'h_' + hashlib.md5(text.encode()).hexdigest()[:8]
    p = Paragraph(f'<a name="{key}"/>{text}', st)
    p.bookmark_name = key; p.bookmark_level = level; p.bookmark_text = text; p.bookmark_key = key
    return p

def H1(t): story.append(CondPageBreak(H1_ORPHAN)); story.append(h(t, 0))
def H2(t): story.append(CondPageBreak(60)); story.append(h(t, 1))
def H3(t): story.append(h(t, 2))
def B(t): story.append(Paragraph(t, S['body']))
def LEAD(t): story.append(Paragraph(t, S['lead']))
def LI(t): story.append(Paragraph(t, S['li'], bulletText='-'))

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

class TocDocTemplate(SimpleDocTemplate):
    def afterFlowable(self, flowable):
        if hasattr(flowable, 'bookmark_name'):
            self.notify('TOCEntry', (getattr(flowable, 'bookmark_level', 0),
                                     getattr(flowable, 'bookmark_text', ''),
                                     self.page, getattr(flowable, 'bookmark_key', '')))

toc = TableOfContents()
toc.levelStyles = [
    ParagraphStyle('TOC0', fontName='FreeSerif-Bold', fontSize=11.5, leading=18, leftIndent=6, textColor=TEXT_PRIMARY),
    ParagraphStyle('TOC1', fontName='FreeSerif', fontSize=10, leading=15, leftIndent=24, textColor=TEXT_PRIMARY),
]
story.append(Paragraph('Table of Contents', S['toc_t']))
story.append(toc)
story.append(PageBreak())

# ============================ CH 1 ============================
H1('1. Design Vision and Brand Foundations')
H2('1.1 Design Philosophy')
B('StayEg\'s design language answers one question on every screen: "can I trust this?" Tenants are making one of the biggest financial decisions of their young lives; owners are handing their business data to software for the first time. The interface therefore pairs a calm, premium surface (white space, crisp cards, restrained colour) with high-signal trust elements (verification badges, transparent pricing, real photography) and zero visual noise. Every decorative choice must earn its place by improving comprehension.')
LEAD('Brand attributes: Trusted. Premium. Warm. Direct. The interface should feel like a well-kept PG lobby - clean, bright, honest - not a classifieds board.')
H2('1.2 Brand Colour System')
B('The product brand is built on a white canvas with a confident blue primary and golden borders and accents - "premium, trusted" as expressed in the shipped theme. Blue conveys reliability; gold signals the verified/premium tier and is deliberately reserved for trust moments (badges, highlights, gold borders on cards).')
TBL(['Token', 'Value', 'Usage'],
    [['--background', '#FFFFFF', 'Page canvas - always white for content surfaces'],
     ['--primary', '#2563EB', 'Primary actions, active nav, links, brand marks'],
     ['--primary-foreground', '#FFFFFF', 'Text/icons on primary fills'],
     ['--secondary / --accent', '#EFF6FF', 'Tinted surfaces: selected states, info panels, hover washes'],
     ['--secondary-foreground', '#111827', 'Body text on tinted and white surfaces'],
     ['Gold accent tokens', 'Gold family', 'Verified badges, premium borders, pricing highlights - never for body backgrounds']],
    ratios=[0.24, 0.20, 0.56], bold_first_col=True, caption='Table 1-1: Core brand tokens (light theme as shipped in globals.css).')
H2('1.3 Voice and Tone')
LI('<b>Direct and plain:</b> "Find your PG" not "Discover your dream dwelling".')
LI('<b>Honest:</b> prices, rules and policies stated upfront; no asterisks, no surprises.')
LI('<b>Respectful of both sides:</b> tenants are never treated as leads; owners are never treated as inventory.')
LI('<b>Bilingual-ready:</b> copy is short so future Kannada/Hindi localisation fits the same components.')

# ============================ CH 2 ============================
H1('2. Design Tokens')
H2('2.1 Typography Scale')
B('The web product uses the shadcn/ui typographic scale on a mobile-first grid. Numeric and tabular content (prices, occupancy) render with tabular-nums to keep columns stable.')
TBL(['Role', 'Desktop', 'Mobile', 'Weight', 'Notes'],
    [['Display (hero)', 'text-5xl/6xl (48-60px)', 'text-4xl (36px)', 'Bold / Black', 'Landing hero and cover moments only'],
     ['Page title (H1)', 'text-3xl (30px)', 'text-2xl (24px)', 'Bold', 'One per screen'],
     ['Section (H2)', 'text-xl/2xl (20-24px)', 'text-lg (18px)', 'Semibold', 'Section rhythm'],
     ['Card title', 'text-base (16px)', 'text-base', 'Semibold', 'Directory cards, list rows'],
     ['Body', 'text-sm/base (14-16px)', 'text-sm (14px)', 'Regular', 'Leading 1.5-1.6'],
     ['Meta / caption', 'text-xs (12px)', 'text-xs', 'Regular, muted', 'Timestamps, helper text'],
     ['Stat number', 'text-2xl/3xl', 'text-xl/2xl', 'Bold, tabular', 'Dashboard KPI cards']],
    ratios=[0.20, 0.22, 0.20, 0.14, 0.24], bold_first_col=True, caption='Table 2-1: Type scale (Tailwind naming as implemented).')
H2('2.2 Spacing, Radius and Elevation')
TBL(['Token group', 'Scale', 'Application rules'],
    [['Spacing', '4px base grid: 4 / 8 / 12 / 16 / 24 / 32 / 48', 'Card padding p-4 (mobile) / p-6 (desktop); section gaps gap-4/gap-6; page gutter 16px mobile, 24px+ desktop'],
     ['Radius', 'rounded-lg (cards, buttons, inputs), rounded-full (pills, avatars, badges)', 'One soft radius language; no mixed sharp corners inside cards'],
     ['Elevation', 'shadow-sm rest, shadow-md hover, shadow-lg overlays', 'Cards rest at shadow-sm; interactive cards lift on hover; dialogs and sheets use overlay + shadow-lg'],
     ['Borders', '1px neutral line; 2px gold for premium/verified cards', 'Gold border is a trust signal - reserve for verified/premium surfaces'],
     ['Touch targets', 'min 44x44px', 'All buttons, filter pills, rows and icons must be touch-safe on mobile']],
    ratios=[0.16, 0.34, 0.50], bold_first_col=True, caption='Table 2-2: Spatial tokens.')
H2('2.3 Iconography and Imagery')
LI('<b>Icons:</b> Lucide set throughout, 20px in lists/buttons, 24px in nav; consistent stroke width; never mix icon families.')
LI('<b>Photography:</b> real PG photos preferred over stock; gallery images 4:3 in cards, 16:9 hero in detail pages; served through next/image optimisation (WebP, responsive sizes).')
LI('<b>Illustration:</b> minimal; used only for empty states and onboarding moments, in brand tints.')
LI('<b>Avatars:</b> initial-based fallbacks with deterministic colour; user photos allowed (DiceBear-compatible pipeline for placeholders).')
H2('2.4 Breakpoints and Grid')
TBL(['Breakpoint', 'Width', 'Layout behaviour'],
    [['Base (mobile)', '360-639px', 'Single column; bottom-of-screen primary CTAs; sheets instead of dialogs'],
     ['sm', '640px+', '2-column card grids begin; filter bar horizontal scroll'],
     ['md', '768px+', 'Tablet: 2-3 column grids; sidebar navigation appears for owner'],
     ['lg', '1024px+', 'Full directory grid (3-4 columns); owner dashboard 2-pane'],
     ['xl', '1280px+', 'Max-width container (approx. 1280px) centred; 4-column directory']],
    ratios=[0.18, 0.14, 0.68], bold_first_col=True, caption='Table 2-3: Responsive grid.')

# ============================ CH 3 ============================
H1('3. Component Library')
H2('3.1 Foundation Components (shadcn/ui - New York)')
B('The product standardises on shadcn/ui components styled by the brand tokens. These are the atoms every screen composes from; the Figma library should mirror them one-to-one so engineering and design never drift.')
TBL(['Component', 'Variants shipped', 'Usage rules'],
    [['Button', 'default, outline, ghost, destructive, link; sizes sm/default/lg/icon', 'One primary per view; gold/reserved accent not used on buttons'],
     ['Card', 'with header/content/footer; interactive hover variant', 'Directory cards, KPI cards, module cards; p-4 mobile / p-6 desktop'],
     ['Dialog / Sheet', 'Dialog (desktop), Sheet (mobile-first)', 'Booking, report, filters; sheets slide from bottom on mobile'],
     ['Tabs', 'line + pills', 'Owner modules, profile sections'],
     ['Input / Select / Checkbox / Switch', 'standard states', 'Forms with clear labels above, helper text below'],
     ['Badge', 'default, secondary, outline, destructive', 'Status pills: gender policy, booking status, verification state'],
     ['Avatar', 'image + fallback initials', 'Users, owners, reviews'],
     ['Toast', 'success / error / info', 'Action feedback; auto-dismiss 4s'],
     ['Skeleton', 'card, text, image', 'All loading states - never spinners for content'],
     ['Separator / Tooltip / DropdownMenu', 'standard', 'List dividers; icon help; overflow menus']],
    ratios=[0.22, 0.36, 0.42], bold_first_col=True, caption='Table 3-1: Foundation component inventory.')
H2('3.2 Product Components (StayEg-specific)')
TBL(['Component', 'Anatomy', 'Behaviour'],
    [['DirectoryCard', 'Photo (4:3, WebP) / name / area / price band / gender badge / rating / verification badge', 'Whole card tappable; hover lift; skeleton while loading; image via optimised pipeline'],
     ['VerificationBadge', 'Shield icon + label (Verified / Pending)', 'Gold when verified; never shown for unverified listings'],
     ['GenderPill', 'Male / Female / Unisex with icon', 'Filter input and card badge - same component both places'],
     ['PGDetailGallery', 'Hero image + thumbnail strip + counter', 'Swipe on mobile, arrows on desktop; priority-load first image'],
     ['BookingModal', 'PG summary / move-in date / room preference / CTA', 'Requires auth; success routes to bookings'],
     ['ReportDialog', 'Reason picker / note / submit', 'Available on listings, reviews and community posts'],
     ['NotificationBell + Panel', 'Bell with unread dot / dropdown panel with list + mark-read', 'Role-aware content; preferences link'],
     ['WhatsAppButton', 'Brand-consistent floating/inline button', 'Deep link to owner WhatsApp when enabled'],
     ['MapPicker / MiniMap / NearbyMap', 'Google Maps wrapper with pins', 'Owner setup (drop pin), detail (location), tenant nearby (services)'],
     ['QROnboardingCard', 'QR image + PG name + instructions', 'Printable aspect; regenerate control for owner'],
     ['KPIStatCard', 'Label / big number / delta / icon', 'Owner dashboard and admin analytics'],
     ['RatingStars', '5-star display + count', 'Read-only in cards; interactive in review composer'],
     ['AIAssistantChat', 'Message list / input / quick prompts', 'Both tenant support and owner guidance share the shell'],
     ['EmptyState', 'Illustration / title / description / action', 'Every list view ships an empty state - no blank screens']],
    ratios=[0.24, 0.40, 0.36], bold_first_col=True, caption='Table 3-2: Product components to build as Figma library entries.')

# ============================ CH 4 ============================
H1('4. Information Architecture and Navigation Model')
H2('4.1 View Architecture')
B('StayEg routes through a role-scoped view registry (AppView): public views are open; tenant, owner, vendor and admin views render inside their role\'s shell. The registry gives a stable Figma page structure: every screen maps 1:1 to an AppView key, which is also the engineering route contract.')
TBL(['Shell', 'Contained views', 'Primary navigation'],
    [['Public shell', 'LANDING, PG_LISTING, PG_DETAIL, PG_DIRECTORY_DETAIL, PRICING, OWNER_CLAIM, policy pages', 'Top bar: logo, search, pricing, login/signup; footer with policy links'],
     ['Tenant shell', 'TENANT_HOME, TENANT_EXPLORE, TENANT_MY_STAY, TENANT_SUPPORT, TENANT_GUIDE, TENANT_PROFILE, MY_BOOKINGS, PAYMENTS, COMPLAINTS, NEARBY, COMMUNITY, FEEDBACK, POLLS', 'Mobile: bottom-tab pattern (Home / Explore / My Stay / Support / Profile); desktop: left rail'],
     ['Owner shell', 'OWNER_DASHBOARD + 10 module views + settings surfaces', 'Left sidebar (collapsible); global search; notification bell; module switcher'],
     ['Admin shell', 'ADMIN_DASHBOARD, ADMIN_VERIFICATION, ADMIN_USERS', 'Sidebar with queue badges (claims, KYC, listings)'],
     ['Vendor shell', 'VENDOR_DASHBOARD, VENDOR_SERVICES, VENDOR_EARNINGS', 'Simple top tabs (Jobs / Earnings)']],
    ratios=[0.16, 0.52, 0.32], bold_first_col=True, caption='Table 4-1: Shells and navigation.')
H2('4.2 Session and Deep Links')
LI('<b>Session keys:</b> tenant token and profile persist under namespaced client keys; role determines shell on load.')
LI('<b>QR deep link:</b> /join/[pgId] opens a public tenant-join page bound to a PG - the landing surface for printed owner QRs.')
LI('<b>State persistence:</b> explore filters (e.g., gender) persist across sessions so returning tenants resume where they left.')
LI('<b>Errors:</b> global error boundary and 404 page follow the brand shell; API errors surface as toasts with retry where actionable.')

# ============================ CH 5 ============================
H1('5. Screen Inventory')
B('Complete shipped screen inventory - the Figma file should contain one frame per row, named by view key. States column lists the variants that must be designed (beyond default).')
TBL(['View key', 'Screen', 'Role', 'Required states'],
    [['LANDING', 'Hero landing', 'Public', 'Default; mobile'],
     ['PG_LISTING', 'Directory', 'Public', 'Loading skeletons; empty results; filter active'],
     ['PG_DETAIL', 'PG detail (platform)', 'Public', 'Gallery; booking auth-gate'],
     ['PG_DIRECTORY_DETAIL', 'Directory detail', 'Public', 'Gallery; no-photo fallback; interest success; report dialog'],
     ['PRICING', 'Pricing', 'Public', 'Plan comparison; mobile stack'],
     ['OWNER_CLAIM', 'Claim listing', 'Public/Owner', 'Search; claim form; submitted confirmation'],
     ['LOGIN / SIGNUP', 'Auth', 'Public', 'OTP sent; OTP verify; password set; error 429 fallback notice'],
     ['FORGOT_PASSWORD', 'Reset', 'Public', 'Request; verify; set new password'],
     ['TENANT_HOME', 'Tenant home', 'Tenant', 'New user; returning user; unclaimed-PG interest states'],
     ['TENANT_EXPLORE', 'Explore', 'Tenant', 'Filters open; loading top-up; no results'],
     ['TENANT_MY_STAY', 'My stay', 'Tenant', 'Active stay; no stay (empty)'],
     ['TENANT_SUPPORT', 'Support + AI chat', 'Tenant', 'Chat idle; responding; error'],
     ['TENANT_GUIDE', 'Guide', 'Tenant', 'Sections; first-run tooltips'],
     ['TENANT_PROFILE', 'Tenant profile', 'Tenant', 'Edit mode; saving'],
     ['MY_BOOKINGS', 'Bookings', 'Tenant', 'Statuses: pending/confirmed/active/completed/cancelled'],
     ['PAYMENTS', 'Payments', 'Tenant', 'History; due; Razorpay checkout; coupon applied'],
     ['COMPLAINTS', 'Complaints', 'Tenant', 'Composer; status timeline'],
     ['NEARBY', 'Nearby services', 'Tenant', 'Map loaded; permission denied fallback list'],
     ['COMMUNITY', 'Community', 'Tenant', 'Feed; coming-soon modules'],
     ['FEEDBACK / POLLS', 'Voice', 'Tenant', 'Form; voted state'],
     ['OWNER_DASHBOARD', 'Dashboard home', 'Owner', 'Empty (no PG yet); active; alerts present'],
     ['OWNER_PGS', 'PG management', 'Owner', 'List; setup wizard entry; edit; customise; image upload'],
     ['OWNER_ROOMS', 'Rooms and beds', 'Owner', 'Room list; bed grid with statuses'],
     ['OWNER_TENANTS', 'Tenants', 'Owner', 'Roster; tenant detail; QR join'],
     ['OWNER_RENT', 'Rent ledger', 'Owner', 'Month view; due highlighted; export'],
     ['OWNER_VENDORS', 'Vendors', 'Owner', 'Directory; assignment'],
     ['OWNER_WORKERS', 'Workers', 'Owner', 'Roster by role/shift'],
     ['OWNER_COMPLAINTS', 'Complaints', 'Owner', 'Queue; priority filter; resolution flow'],
     ['OWNER_QR', 'QR onboarding', 'Owner', 'Generate; print preview'],
     ['OWNER_SUPPORT', 'Support', 'Owner', 'Contact; guides; AI'],
     ['OWNER_PROFILE', 'Owner profile + settings', 'Owner', 'Edit; completeness meter; WhatsApp settings'],
     ['VENDOR_*', 'Vendor suite (3)', 'Vendor', 'Jobs list; earnings'],
     ['ADMIN_DASHBOARD', 'Admin home', 'Admin', 'KPIs; queue badges'],
     ['ADMIN_VERIFICATION', 'Verification queues', 'Admin', 'Claims queue; listings queue; KYC queue'],
     ['ADMIN_USERS', 'Users', 'Admin', 'Search; role view'],
     ['join/[pgId]', 'QR tenant join', 'Public', 'Valid PG; invalid/expired QR']],
    ratios=[0.22, 0.24, 0.12, 0.42], bold_first_col=True, caption='Table 5-1: Screen inventory - 36 rows covering 45 view keys.')

# ============================ CH 6 ============================
H1('6. Screen Specifications - Public and Auth')
H2('6.1 LANDING (Hero Landing)')
B('Purpose: convert a cold visitor into an explorer within one scroll. Zones: (1) top bar with wordmark, search entry, Pricing and Login/Signup; (2) hero with display headline, subline, city context (Bangalore) and primary CTA "Explore PGs"; (3) featured PG strip using DirectoryCards; (4) value trio (verified listings / transparent pricing / direct owner connect); (5) footer with policy links. Mobile: hero collapses to headline + CTA, strip becomes horizontal scroll.')
H2('6.2 PG_LISTING (Directory)')
B('Purpose: the core search surface for 2,400+ listings. Zones: sticky filter bar (search input, GenderPill group, price control, sort) and a responsive card grid (1/2/3/4 columns by breakpoint). Filters execute server-side (gender) with client-side precision re-check; price filtering paginates server-side and top-ups automatically so the grid never dead-ends. Cards show photo, name, area, price band, gender badge, rating and VerificationBadge where verified. States: skeleton grid while loading; empty state with filter-reset CTA; count and active-filter chips row.')
H2('6.3 PG_DIRECTORY_DETAIL')
B('Purpose: the decision page. Zones: (1) hero gallery (swipe mobile, arrows desktop, counter chip); (2) title block - name, area, gender pill, price band, verification badge; (3) amenities grid with icons; (4) pricing block - transparent breakdown (rent, advance, food where applicable); (5) rules block (curfew, visitors, notice period); (6) map with pin and Nearby services entry; (7) reviews with helpful votes; (8) sticky CTA bar - "Express Interest" (guest lead capture with contact fields) and WhatsApp owner where enabled; (9) similar PGs rail. Interactions: interest success toast + confirmation state; ReportDialog entry on overflow menu.')
H2('6.4 Auth Suite (LOGIN / SIGNUP / FORGOT_PASSWORD)')
B('One visual system, three intents. Signup: email entry, six-digit OTP verification (server-verified), userId + password creation, auto-login. Login: identifier + password. Forgot: email, OTP proof, new password. Copy is plain and reassuring; OTP states show explicit "code sent to..." line; provider throttling surfaces a calm in-app code fallback notice - never the word "demo" anywhere in production UI. Errors: field-level, specific, actionable. Mobile: single-column, keyboard-safe scroll, 44px targets.')
H2('6.5 PRICING and OWNER_CLAIM')
B('PRICING: owner-plan comparison (trial / yearly / 2-year / 3-year) as cards with feature lists and gold highlight on recommended plan; tenant-side "always free" reassurance band. OWNER_CLAIM: two-step - find your PG (search within directory) then submit claim (owner details + proof note); success state explains admin verification timeline and sets expectations honestly (no instant badges).')

# ============================ CH 7 ============================
H1('7. Screen Specifications - Tenant Experience')
H2('7.1 TENANT_HOME')
B('Purpose: personalised launchpad. Zones: greeting header with avatar and notification bell; search entry card; featured PGs; quick actions (My Stay, Payments, Complaints, Nearby); recent activity. New users see onboarding cards (guide + explore) instead of empty modules. Mobile: bottom-tab navigation (Home / Explore / My Stay / Support / Profile) with 44px targets.')
H2('7.2 TENANT_EXPLORE')
B('Full-screen search over the directory reusing the filter bar and card grid from PG_LISTING, plus logged-in affordances: save interest, persistent filter state across sessions, and recent searches. Loading preserves filter chips; top-up pagination is invisible to the user - scrolling simply works.')
H2('7.3 Stay and Money Screens')
B('MY_BOOKINGS: list of booking cards with status badges (PENDING/CONFIRMED/ACTIVE/COMPLETED/CANCELLED), detail expansion with move-in info and owner contact where applicable. PAYMENTS: dues banner first (with pay CTA opening Razorpay checkout), history list with method icons (UPI/card/net-banking), coupon entry, receipt placeholders. TENANT_MY_STAY: current PG summary card, tenure, room info, quick links to complaints and payments; empty state invites exploring PGs.')
H2('7.4 COMPLAINTS, NEARBY, COMMUNITY, VOICE')
B('COMPLAINTS: composer with category chips (maintenance/cleanliness/noise/safety/general), priority selector, description; list view with status timeline (open, in progress, resolved, closed). NEARBY: map-first with service category chips (food, gym, laundry, metro, hospital); permission-denied falls back to a list. COMMUNITY: feed with posting rules surfaced; coming-soon modules clearly labelled. FEEDBACK and POLLS: short forms and vote cards that visibly tie to the roadmap ("you asked, we built").')
H2('7.5 TENANT_SUPPORT, GUIDE, PROFILE')
B('SUPPORT hosts the AI assistant chat (quick prompts, message states, graceful error copy) plus help categories. GUIDE is the reference library with how-it-works, FAQs and tooltips that also fire contextually on first-run. PROFILE: avatar, personal fields, password change entry, notification preferences; destructive actions (logout) clearly separated.')

# ============================ CH 8 ============================
H1('8. Screen Specifications - PG Owner Dashboard')
H2('8.1 OWNER_DASHBOARD (Home)')
B('Purpose: the 10-second answer to "how is my business?". Zones: KPI row (occupancy %, beds available, active tenants, open complaints) as KPIStatCards; alerts strip (rent dues, pending complaints, unverified status); recent activity feed; module shortcuts grid. Empty state (no PG yet) routes into the setup wizard with a friendly checklist. Mobile: KPIs become a 2x2 grid, shortcuts become a list.')
H2('8.2 Onboarding: Profile Setup and Claim')
B('Profile setup is a guided card flow: personal details, photo, contact, PG brand name, WhatsApp number - with a completeness meter that nudges to 100% before the dashboard is considered "ready". The claim path starts from the public directory (Owner Claim view) and ends in the owner shell with a "claim under verification" banner until admin approval; the banner is honest and specific about timing.')
H2('8.3 OWNER_PGS - Listing Management and Setup Wizard')
B('Purpose: create and maintain listings. Zones: PG cards (photo, name, status badge PENDING/APPROVED/REJECTED, quick actions). The setup wizard is a stepped form: (1) identity - name, gender policy, category; (2) location - MapPicker pin plus address; (3) rooms and pricing; (4) photos - ImageUpload with progress and reordering; (5) amenities and rules; (6) review and submit to PENDING for admin approval. Edit and Customise reuse the wizard in-place; customisation includes branding and WhatsApp settings.')
H2('8.4 Rooms, Beds and Tenants')
B('OWNER_ROOMS: room list per PG with type (single/double/triple/dormitory) and a bed grid where each bed shows status colour (available/occupied/maintenance) and tap-to-change. OWNER_TENANTS: roster table/cards with tenant detail (contact, tenure, room/bed), QR join management, and status controls. QR flow: generate per-PG QR (OWNER_QR printable card), tenant scans, /join/[pgId] binds self-onboarding - owner sees the new tenant appear in roster.')
H2('8.5 Rent, Complaints, Staff and Vendors')
B('OWNER_RENT: month selector, per-tenant rows with amount, due badge, mark-paid action, and CSV export for accountants. OWNER_COMPLAINTS: queue with priority and category filters, status workflow buttons, tenant context. OWNER_WORKERS: staff cards by role (security/cleaner/cook/manager/maintenance) with shift tags and contact. OWNER_VENDORS: vendor directory by trade with assignment to complaints/jobs and history.')
H2('8.6 Settings Surfaces')
B('OWNER_PROFILE consolidates profile settings, WhatsApp settings, customisation and subscription entry (R3). Notification centre and preferences live behind the bell; global search (header) spans tenants, rooms, complaints and settings; data export and activity log are power-user surfaces accessible from a footer-level tools menu. AI assistant follows the shared chat shell with owner-specific prompts (occupancy summary, rent status, how-to guidance).')

# ============================ CH 9 ============================
H1('9. Screen Specifications - Vendor and Admin')
H2('9.1 Vendor Suite')
B('VENDOR_DASHBOARD: today\'s jobs and ratings snapshot. VENDOR_SERVICES: job list with status controls (accepted, in progress, done). VENDOR_EARNINGS: period earnings with job breakdown. Visual language matches owner shell but simplified - vendors get three tabs, nothing else.')
H2('9.2 Admin Suite')
B('ADMIN_DASHBOARD: platform KPIs (listings, claims pending, tenants, revenue events) with queue badges. ADMIN_VERIFICATION is the trust workbench - three queues (owner claims, listing approvals, KYC documents) with side-by-side detail review, approve/reject with reason, and audit logging. ADMIN_USERS: search and role-scoped user views with moderation actions. Admin uses the same atoms but with denser tables and explicit confirmation dialogs for state changes.')

# ============================ CH 10 ============================
H1('10. User Flows')
H2('10.1 Flow Tables')
B('The six golden flows below define success paths; each is expressed as ordered steps with the surface used at every step (Figma flows should connect these frames with arrows).')
TBL(['Flow', 'Steps'],
    [['Tenant discovery to interest', '1. LANDING - tap Explore. 2. PG_LISTING - filter gender/price. 3. Open PG_DIRECTORY_DETAIL. 4. Review gallery, pricing, rules, map. 5. Tap Express Interest - guest contact form (or login shortcut). 6. Confirmation + owner receives lead.'],
     ['Tenant signup to login', '1. SIGNUP - enter email. 2. Receive 6-digit OTP by email. 3. Verify OTP. 4. Set userId + password. 5. Auto-login to TENANT_HOME. 6. Later: LOGIN with userId + password.'],
     ['Owner claim', '1. OWNER_CLAIM - search directory for own PG. 2. Submit claim with owner details and proof. 3. Admin reviews in ADMIN_VERIFICATION. 4. Approval links listing to owner account. 5. Owner logs in - dashboard shows claimed PG with verified banner.'],
     ['Owner listing setup', '1. OWNER_PGS - Create new PG. 2. Wizard step 1 identity. 3. Step 2 location pin. 4. Step 3 rooms/pricing. 5. Step 4 photos. 6. Step 5 amenities/rules. 7. Review, submit - PENDING. 8. Admin approves - listing public with badge.'],
     ['Rent cycle', '1. OWNER_RENT - open current month. 2. Review dues. 3. Tenant sees due in PAYMENTS - pays via Razorpay (or marks offline paid). 4. Record updates; receipt state shown. 5. Month export to CSV.'],
     ['Complaint lifecycle', '1. Tenant raises complaint (category + priority). 2. Owner sees in OWNER_COMPLAINTS queue. 3. Owner sets IN_PROGRESS, optionally assigns vendor. 4. Resolution marked - tenant notified. 5. Both sides see timeline; closed state locks editing.']],
    ratios=[0.22, 0.78], bold_first_col=True, caption='Table 10-1: Golden flows. Error paths: OTP failure (resend + fallback), payment failure (retry with coupon retained), claim rejection (reason shown, resubmit allowed).')

# ============================ CH 11 ============================
H1('11. Mobile App Design Adaptation')
H2('11.1 Tenant App Pattern')
B('The native tenant app (R4) inherits web tokens and components with three structural changes: (1) persistent bottom tab bar (Home / Explore / My Stay / Support / Profile); (2) full-bleed cards and edge-to-edge imagery; (3) sheets replace dialogs for all actions. Safe-area insets respected top and bottom; thumb-zone placement for primary CTAs.')
TBL(['Web pattern', 'Mobile app pattern', 'Rationale'],
    [['Top filter bar', 'Bottom sheet with chips summary', 'Thumb reach and larger touch area'],
     ['Dialog booking', 'Full-height sheet with sticky CTA', 'Keyboard-safe, familiar'],
     ['Hover lift cards', 'Press state (scale 0.98) + highlight', 'Touch affordance'],
     ['Left rail (owner)', 'Hamburger + module list; KPI-first dashboard', 'Small screen priority'],
     ['Toast feedback', 'Top snackbar, auto-dismiss', 'Below safe area, no thumb collision']],
    ratios=[0.30, 0.42, 0.28], bold_first_col=True, caption='Table 11-1: Web-to-mobile translation rules.')
H2('11.2 Owner App Pattern (Phase 2)')
B('Owner mobile is a glance-and-act surface: KPI dashboard first, alert-driven navigation (due rent, new complaint), quick actions (mark rent paid, accept complaint), camera-first KYC and photo capture. Anything heavier redirects to web with a deep link - the phone dashboard is not the full studio, it is the control room.')

# ============================ CH 12 ============================
H1('12. Accessibility and Quality Standards')
H2('12.1 Standards')
LI('<b>WCAG 2.1 AA:</b> contrast at least 4.5:1 for text; brand blue on white passes for large text and UI, body copy uses dark foreground tokens.')
LI('<b>Keyboard and screen reader:</b> semantic HTML (nav, main, header), ARIA labels on icon-only controls, focus rings visible on all interactives, sheet/dialog focus trapping.')
LI('<b>Forms:</b> labels above inputs, helper text below, field-level errors tied to inputs, error summaries on submit failure.')
LI('<b>Motion:</b> subtle Framer Motion transitions (150-250ms); reduced-motion honoured; no parallax dependence.')
LI('<b>Responsive QA:</b> every screen verified at 360, 768 and 1280 widths; no horizontal scroll; sticky footer rule - footer sticks to viewport bottom on short pages and is pushed naturally on long pages.')
H2('12.2 State Matrix (Ship Checklist)')
TBL(['State', 'Requirement'],
    [['Loading', 'Skeletons matching final layout; never full-screen spinners for content'],
     ['Empty', 'Illustration + one-line explanation + primary action (e.g., "No PGs match - reset filters")'],
     ['Error', 'Inline for fields; toast for actions; retry where the action is retryable; honest error copy (no codes exposed)'],
     ['Success', 'Toast + state change (badge flips, status timeline advances)'],
     ['Offline/degraded', 'Images lazy-fall back to placeholders; actions queue errors clearly'],
     ['Auth-gated', 'Locked features open auth with return-path preserved (never dead-end)']],
    ratios=[0.18, 0.82], bold_first_col=True, caption='Table 12-1: Every screen ships all six states or documents why not.')

# ============================ CH 13 ============================
H1('13. Design Handoff - Recreating This as a Figma Project File')
H2('13.1 Recommended Figma File Structure')
TBL(['Figma page', 'Contents', 'Source section in this file'],
    [['00 Cover', 'Project cover, version, links to PRD and deck', 'Chapter 1'],
     ['01 Foundations', 'Colour styles (light theme tokens, gold accents), text styles (type scale), effect styles (elevation), grid styles (breakpoints)', 'Chapter 2'],
     ['02 Components', 'Foundation atoms (shadcn mirror) + product components with variants and auto-layout', 'Chapter 3'],
     ['03 Web - Public', 'LANDING, PG_LISTING, PG_DETAIL, PG_DIRECTORY_DETAIL, PRICING, OWNER_CLAIM frames + states', 'Chapters 5, 6'],
     ['04 Web - Auth', 'LOGIN, SIGNUP, FORGOT_PASSWORD frames + OTP states', 'Chapter 6'],
     ['05 Web - Tenant', 'All TENANT_* and tenant module frames + states', 'Chapter 7'],
     ['06 Web - Owner', 'Owner dashboard shell + all OWNER_* module frames + wizard steps', 'Chapter 8'],
     ['07 Web - Vendor/Admin', 'Vendor and admin suites', 'Chapter 9'],
     ['08 Mobile App', 'Tenant app screens with bottom tabs; owner control-room screens', 'Chapter 11'],
     ['09 Flows', 'Golden flows as connector diagrams over screen thumbnails', 'Chapter 10'],
     ['10 Handoff', 'Annotations, engineering notes, state matrix checklist', 'Chapter 12']],
    ratios=[0.22, 0.52, 0.26], bold_first_col=True, caption='Table 13-1: Figma file structure mapping.')
H2('13.2 Working Standards')
LI('<b>Naming:</b> frames named by AppView key (e.g., 06-OWNER-RENT); states suffixed (/loading, /empty, /error, /mobile).')
LI('<b>Auto-layout:</b> every card and list row uses auto-layout with the spacing scale; grids as components with variant per breakpoint.')
LI('<b>Variables:</b> bind colours and radii to Figma variables mirroring token names so dark mode can be added later without re-styling.')
LI('<b>Components:</b> DirectoryCard, VerificationBadge, GenderPill, KPIStatCard as first-class components with properties (state, gender, verified).')
LI('<b>Versioning:</b> version badges on cover page; changelog page for investor-facing reviews.')
CALLOUT('<b>Package note:</b> this design file, the PRD (product + backend + compliance) and the investor deck together form the complete StayEg showcase. The live product (stayeg.in) demonstrates the same design system running in production.', 'GOLD')

def on_page(canvas, doc):
    canvas.saveState()
    canvas.setFont('FreeSerif', 8)
    canvas.setFillColor(TEXT_MUTED)
    canvas.drawString(MARGIN, 0.45 * inch, 'StayEg - UI/UX Design File v1.0')
    canvas.drawRightString(A4[0] - MARGIN, 0.45 * inch, f'Page {doc.page}')
    canvas.setStrokeColor(BORDER)
    canvas.setLineWidth(0.5)
    canvas.line(MARGIN, 0.55 * inch, A4[0] - MARGIN, 0.55 * inch)
    canvas.restoreState()

doc = TocDocTemplate(OUT, pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN,
                     topMargin=0.8 * inch, bottomMargin=0.85 * inch,
                     title='StayEg UI/UX Design File v1.0',
                     author='StayEg Design Team')
doc.multiBuild(story, onFirstPage=on_page, onLaterPages=on_page)
print('UIUX body OK:', OUT)
