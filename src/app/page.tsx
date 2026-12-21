'use client';

import { useEffect, useState, ComponentType } from 'react';
import dynamic from 'next/dynamic';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Home, Search, CalendarDays, MessageSquare, BookOpen,
  User, Menu, Building2, LayoutDashboard, BedDouble,
  Users, Wallet, Wrench, HardHat, AlertTriangle, LogIn, LogOut,
  UsersRound, ChevronRight, ChevronDown, IndianRupee, QrCode, UserCog,
  UtensilsCrossed, Package, Megaphone, NotebookPen, Settings2, MessageCircle, Bell, MapPin,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useAppStore } from '@/store/use-app-store';
import type { AppView } from '@/lib/types';
import { trackActivity } from '@/lib/telemetry-client';

// Tenant app shell for mobile-first experience
const TenantAppShell = dynamic(() => import('@/components/tenant-app/app-shell'), { ssr: false, loading: () => null });

// Eagerly load ONLY the default landing page view
import HeroSection from '@/components/stayease/tenant/hero';

// Loading placeholder
function ViewLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="size-10 rounded-xl bg-gradient-to-br from-brand-deep to-brand-teal animate-pulse" />
        <div className="h-3 w-32 rounded-full bg-muted animate-pulse" />
      </div>
    </div>
  );
}

// Safe dynamic import helper - prevents chunk load errors from crashing the whole app
const safeDynamic = (importFn: () => Promise<any>) => importFn().catch(() => () => <ViewLoader />);

// Lazy load all other views on-demand (ssr: false to prevent compilation OOM)
const LoginPage = dynamic(() => import('@/components/stayease/auth/login-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const SignupPage = dynamic(() => import('@/components/stayease/auth/signup-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const ForgotPasswordPage = dynamic(() => import('@/components/stayease/auth/forgot-password-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const SiteFooter = dynamic(() => import('@/components/stayease/site-footer').catch(() => () => null), { ssr: false });
const PGListing = dynamic(() => import('@/components/stayease/tenant/pg-listing').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const PGDetail = dynamic(() => import('@/components/stayease/tenant/pg-detail').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const BookingModal = dynamic(() => import('@/components/stayease/tenant/booking-modal').catch(() => () => null), { ssr: false, loading: () => <ViewLoader /> });
const MyBookings = dynamic(() => import('@/components/stayease/tenant/my-bookings').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const TenantMyStay = dynamic(() => import('@/components/stayease/tenant/tenant-my-stay').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const PaymentSection = dynamic(() => import('@/components/stayease/tenant/payment-section').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const ComplaintSection = dynamic(() => import('@/components/stayease/tenant/complaint-section').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const NearbyServices = dynamic(() => import('@/components/stayease/tenant/nearby-services').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const OwnerDashboard = dynamic(() => import('@/components/stayease/owner/dashboard-analytics').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const PGManagement = dynamic(() => import('@/components/stayease/owner/pg-management').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const RoomManagement = dynamic(() => import('@/components/stayease/owner/room-management').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const TenantManagement = dynamic(() => import('@/components/stayease/owner/tenant-management').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const TenantDetail = dynamic(() => import('@/components/stayease/owner/tenant-detail').then(m => m.TenantDetail).catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const RentManagement = dynamic(() => import('@/components/stayease/owner/rent-management').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const VendorManagement = dynamic(() => import('@/components/stayease/owner/vendor-management').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const WorkerManagement = dynamic(() => import('@/components/stayease/owner/worker-management').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const ComplaintManagement = dynamic(() => import('@/components/stayease/owner/complaint-management').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const AIAssistant = dynamic(() => import('@/components/stayease/owner/ai-assistant').catch(() => () => null), { ssr: false });
const QROnboarding = dynamic(() => import('@/components/stayease/owner/qr-onboarding').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const ChatBoard = dynamic(() => import('@/components/stayease/owner/chat-board').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const OwnerContactSupport = dynamic(() => import('@/components/stayease/owner/contact-support').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const OwnerProfile = dynamic(() => import('@/components/stayease/owner/owner-profile').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const MenuManagement = dynamic(() => import('@/components/stayease/owner/menu-management').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const InventoryManagement = dynamic(() => import('@/components/stayease/owner/inventory-management').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const ExpenseDiary = dynamic(() => import('@/components/stayease/owner/expense-diary').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const Announcements = dynamic(() => import('@/components/stayease/owner/announcements').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const NotificationCenter = dynamic(() => import('@/components/stayease/owner/notification-center').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const OpsSettings = dynamic(() => import('@/components/stayease/owner/ops-settings').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const WhatsAppSettings = dynamic(() => import('@/components/stayease/owner/whatsapp-settings').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const AdminDashboard = dynamic(() => import('@/components/stayease/admin/admin-dashboard').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
// Dedicated admin entrance — ID + password only (no OTP)
const AdminLoginView = dynamic(() => import('@/components/stayease/admin/admin-login').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
// BizMeals Company OS — internal staff console (role STAFF gets it full-screen)
const HQConsole = dynamic(() => import('@/components/stayease/hq/console').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const ProfilePage = dynamic(() => import('@/components/stayease/profile/profile-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const TenantProfile = dynamic(() => import('@/components/stayease/tenant/tenant-profile').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const CommunityPage = dynamic(() => import('@/components/stayease/community/community-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const PricingPage = dynamic(() => import('@/components/stayease/pricing/pricing-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const TermsPage = dynamic(() => import('@/components/stayease/policy/terms-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const PrivacyPage = dynamic(() => import('@/components/stayease/policy/privacy-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const SafeUsePage = dynamic(() => import('@/components/stayease/policy/safe-use-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const AboutPage = dynamic(() => import('@/components/stayease/policy/about-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const HelpPage = dynamic(() => import('@/components/stayease/policy/help-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const HowItWorksPage = dynamic(() => import('@/components/stayease/policy/how-it-works-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const ContactPage = dynamic(() => import('@/components/stayease/policy/contact-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const RefundPolicyPage = dynamic(() => import('@/components/stayease/policy/refund-policy-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const OwnerClaimPage = dynamic(() => import('@/components/stayease/owner/owner-claim-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const OwnerGuide = dynamic(() => import('@/components/stayease/owner/owner-guide').catch(() => () => null), { ssr: false });
const NotificationsPanel = dynamic(() => import('@/components/stayease/notifications-panel').catch(() => () => null), { ssr: false });
const TenantOnboarding = dynamic(() => import('@/components/stayease/guidance/tenant-onboarding').catch(() => () => null), { ssr: false });
const TenantAIAssistant = dynamic(() => import('@/components/stayease/guidance/tenant-ai-assistant').catch(() => () => null), { ssr: false });
// Public visitor assistant (self-hides; renders only on public views, never for ADMIN)
const PublicChatWidget = dynamic(() => import('@/components/stayease/public/public-chat-widget').catch(() => () => null), { ssr: false });
const OwnerSetupWizard = dynamic(() => import('@/components/stayease/owner/setup-wizard').catch(() => () => null), { ssr: false });
const TenantHome = dynamic(() => import('@/components/stayease/tenant/tenant-home').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const TenantExplore = dynamic(() => import('@/components/stayease/tenant/tenant-explore').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const TenantSupport = dynamic(() => import('@/components/stayease/tenant/tenant-support').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const PGDirectoryDetail = dynamic(() => import('@/components/stayease/tenant/pg-directory-detail').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const FeedbackPage = dynamic(() => import('@/components/stayease/tenant/feedback-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const BlogListPage = dynamic(() => import('@/components/stayease/blog/blog-list').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const BlogPostPage = dynamic(() => import('@/components/stayease/blog/blog-post').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const ClaimOfferPage = dynamic(() => import('@/components/stayease/claim/claim-offer-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const PollsPage = dynamic(() => import('@/components/stayease/tenant/polls-page').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const TenantUserGuide = dynamic(() => import('@/components/stayease/guidance/tenant-user-guide').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const QRScanner = dynamic(() => import('@/components/stayease/tenant/qr-scanner').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });
const DatabaseSetupV2 = dynamic(() => import('@/components/stayease/setup/database-setup-v2').catch(() => () => <ViewLoader />), { ssr: false, loading: () => <ViewLoader /> });

// Navigation
const PUBLIC_NAV = [
  { view: 'LANDING' as const, label: 'Home', icon: Home },
  { view: 'PG_LISTING' as const, label: 'Explore PGs', icon: Search },
  { view: 'PRICING' as const, label: 'Pricing', icon: IndianRupee },
  { view: 'BLOG_LIST' as const, label: 'Blog', icon: BookOpen },
  { view: 'COMMUNITY' as const, label: 'Community', icon: UsersRound },
];
const TENANT_NAV = [
  { view: 'TENANT_HOME' as const, label: 'Home', icon: Home },
  { view: 'TENANT_EXPLORE' as const, label: 'Explore', icon: Search },
  { view: 'TENANT_MY_STAY' as const, label: 'My Stay', icon: Building2 },
  { view: 'TENANT_SUPPORT' as const, label: 'Support', icon: MessageSquare },
  { view: 'TENANT_PROFILE' as const, label: 'Profile', icon: User },
];
const TENANT_MOBILE_NAV = [
  { view: 'TENANT_HOME' as const, label: 'Home', icon: Home },
  { view: 'TENANT_EXPLORE' as const, label: 'Explore', icon: Search },
  { view: 'TENANT_MY_STAY' as const, label: 'My Stay', icon: Building2 },
  { view: 'TENANT_SUPPORT' as const, label: 'Support', icon: MessageSquare },
  { view: 'TENANT_PROFILE' as const, label: 'Profile', icon: User },
];
/**
 * Owner nav — professional two-level split.
 *  - OWNER_MAIN_NAV   : the 4 core destinations, ALWAYS in the bar at every
 *                       desktop width (measured: fits comfortably from 768px
 *                       up — no viewport-based tiering, so nothing can ever
 *                       overflow or get cut off).
 *  - OWNER_MORE_GROUPS: every other destination, organised in a labelled
 *                       "More" dropdown (sub-navigation).
 */
type OwnerNavItem = { view: AppView; label: string; icon: ComponentType<{ className?: string }> };
const OWNER_MAIN_NAV: OwnerNavItem[] = [
  { view: 'OWNER_DASHBOARD', label: 'Dashboard', icon: LayoutDashboard },
  { view: 'OWNER_PGS', label: 'My PGs', icon: Building2 },
  { view: 'OWNER_TENANTS', label: 'Tenants', icon: Users },
  { view: 'OWNER_RENT', label: 'Rent', icon: Wallet },
];
const OWNER_MORE_GROUPS: { title: string; items: OwnerNavItem[] }[] = [
  {
    title: 'Operations',
    items: [
      { view: 'OWNER_ROOMS', label: 'Rooms & Beds', icon: BedDouble },
      { view: 'OWNER_COMPLAINTS', label: 'Complaints', icon: AlertTriangle },
      { view: 'OWNER_MENU', label: 'Menu Plans', icon: UtensilsCrossed },
      { view: 'OWNER_INVENTORY', label: 'Inventory', icon: Package },
      { view: 'OWNER_WORKERS', label: 'Staff', icon: HardHat },
      { view: 'OWNER_VENDORS', label: 'Vendors', icon: Wrench },
    ],
  },
  {
    title: 'Grow & Manage',
    items: [
      { view: 'OWNER_ANNOUNCEMENTS', label: 'Announcements', icon: Megaphone },
      { view: 'OWNER_MESSAGES', label: 'Messages', icon: MessageCircle },
      { view: 'OWNER_WHATSAPP', label: 'WhatsApp', icon: MessageCircle },
      { view: 'OWNER_NOTIFICATIONS', label: 'Notifications', icon: Bell },
      { view: 'OWNER_EXPENSES', label: 'Expense Diary', icon: NotebookPen },
      { view: 'OWNER_PG_SETTINGS', label: 'PG Settings', icon: Settings2 },
      { view: 'OWNER_QR', label: 'QR Check-in', icon: QrCode },
      { view: 'OWNER_SUPPORT', label: 'Support', icon: MessageSquare },
      { view: 'OWNER_PROFILE', label: 'Owner Profile', icon: UserCog },
    ],
  },
];
const OWNER_MORE_ALL: OwnerNavItem[] = OWNER_MORE_GROUPS.flatMap((g) => g.items);

/**
 * Tenant "Discover" destinations — surfaces that exist and render for
 * logged-in tenants but have no bottom-nav slot. Exposed in the sheet menu
 * so they never become orphaned after login.
 */
const TENANT_DISCOVER_NAV: OwnerNavItem[] = [
  { view: 'COMMUNITY', label: 'Community', icon: UsersRound },
  { view: 'BLOG_LIST', label: 'Blog & Guides', icon: BookOpen },
  { view: 'NEARBY', label: 'Nearby Services', icon: MapPin },
  { view: 'PRICING', label: 'Pricing', icon: IndianRupee },
];
const OWNER_MOBILE_NAV = [
  { view: 'OWNER_DASHBOARD' as const, label: 'Dashboard', icon: LayoutDashboard },
  { view: 'OWNER_PGS' as const, label: 'PGs', icon: Building2 },
  { view: 'OWNER_RENT' as const, label: 'Rent', icon: Wallet },
  { view: 'OWNER_COMPLAINTS' as const, label: 'Alerts', icon: AlertTriangle },
];

// ADMIN_DASHBOARD renders its own complete Company OS shell (brand block,
// command bar, notifications, account menu) — the public marketing header on
// top of it was a confusing duplicate with a second Login/Logout row.
const HIDE_HEADER_VIEWS = new Set(['LOGIN', 'SIGNUP', 'FORGOT_PASSWORD', 'ADMIN_DASHBOARD', 'ADMIN_LOGIN']);

/**
 * Deep-link intent captured ONCE at module load — BEFORE the bootstrap effect
 * rehydrates the persisted store and rewrites the URL query (fixes: opening
 * /?view=TENANT_HOME while a stale session exists landed on the old view
 * because the deep-link effect re-read the already-overwritten URL).
 */
const INITIAL_VIEW_PARAM: string | null =
  typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('view')
    : null;

/** Blog post slug from the ORIGINAL URL — captured before any history rewrite. */
const INITIAL_POST_PARAM: string | null =
  typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('post')
    : null;

const DEEPLINK_VIEWS = new Set([
  'LANDING', 'PG_LISTING', 'PRICING', 'OWNER_CLAIM', 'COMMUNITY',
  'TERMS', 'PRIVACY', 'SAFE_USE', 'ABOUT', 'HELP', 'HOW_IT_WORKS', 'CONTACT', 'REFUND_POLICY',
  'TENANT_HOME', 'TENANT_EXPLORE', 'TENANT_MY_STAY', 'TENANT_SUPPORT', 'TENANT_PROFILE',
  'FEEDBACK', 'POLLS', 'LOGIN', 'SIGNUP', 'PROFILE',
  'BLOG_LIST', 'BLOG_POST', 'CLAIM_OFFER',
  // Dedicated admin login + the Company OS dashboard (auth enforced inside)
  'ADMIN_LOGIN', 'ADMIN_DASHBOARD',
  // Detail views with persisted selection — a refresh (or shared link) on a
  // directory PG page restores the SAME listing instead of bouncing to Explore.
  'PG_DIRECTORY_DETAIL',
  // Owner dashboard deep-links — auth is enforced by the PROTECTED render guard
  'OWNER_DASHBOARD', 'OWNER_PGS', 'OWNER_ROOMS', 'OWNER_TENANTS', 'OWNER_RENT',
  'OWNER_VENDORS', 'OWNER_WORKERS', 'OWNER_COMPLAINTS', 'OWNER_QR', 'OWNER_MESSAGES', 'OWNER_SUPPORT', 'OWNER_PROFILE',
  'OWNER_MENU', 'OWNER_INVENTORY', 'OWNER_EXPENSES', 'OWNER_ANNOUNCEMENTS', 'OWNER_PG_SETTINGS',
  'OWNER_WHATSAPP',
  'OWNER_TENANT_DETAIL',
  'OWNER_NOTIFICATIONS',
  // Tenant QR scanner — reachable from the Home quick action AND shareable links
  'QR_SCAN',
] as AppView[]);
// NOTE: TENANT_PROFILE removed — Profile is a bottom-nav tab in the tenant mobile app, nav must stay visible
const HIDE_MOBILE_NAV_VIEWS = new Set(['LOGIN', 'SIGNUP', 'FORGOT_PASSWORD', 'ADMIN_LOGIN', 'PRICING', 'OWNER_CLAIM', 'TERMS', 'PRIVACY', 'SAFE_USE', 'ABOUT', 'HELP', 'PROFILE', 'DATABASE_SETUP_V2', 'HOW_IT_WORKS', 'CONTACT', 'REFUND_POLICY', 'PG_DETAIL', 'PG_DIRECTORY_DETAIL', 'FEEDBACK', 'POLLS', 'BOOKING', 'BLOG_POST', 'CLAIM_OFFER', 'OWNER_TENANT_DETAIL']);
const FOOTER_VIEWS = new Set(['LANDING', 'PG_LISTING', 'PRICING', 'COMMUNITY', 'OWNER_CLAIM', 'TERMS', 'PRIVACY', 'SAFE_USE', 'ABOUT', 'HELP', 'HOW_IT_WORKS', 'CONTACT', 'REFUND_POLICY', 'BLOG_LIST', 'BLOG_POST', 'CLAIM_OFFER']);

function MobileNav({ items }: { items: typeof TENANT_MOBILE_NAV | typeof OWNER_MOBILE_NAV }) {
  const { currentView, setCurrentView } = useAppStore();
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-background/98 backdrop-blur-xl border-t border-border/30 md:hidden shadow-[0_-1px_12px_rgba(0,0,0,0.06)]">
      <div className="flex items-center justify-around py-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-w-lg mx-auto">
        {items.map((item) => {
          const isActive = currentView === item.view;
          return (
            <motion.button
              key={item.view}
              onClick={() => setCurrentView(item.view)}
              whileTap={{ scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              className="relative flex flex-col items-center gap-0.5 min-w-[64px] py-1.5 transition-all duration-200"
            >
              {/* MD3 Active indicator pill with animation */}
              <motion.div
                layout
                className="flex items-center justify-center rounded-2xl transition-colors duration-300"
                animate={{
                  width: isActive ? 64 : 48,
                  height: 32,
                  backgroundColor: isActive ? 'rgba(14, 116, 144, 0.12)' : 'rgba(0, 0, 0, 0)',
                }}
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              >
                <motion.div
                  animate={{ scale: isActive ? 1.1 : 1 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 20 }}
                >
                  <item.icon className={`size-[22px] transition-colors duration-200 ${
                    isActive ? 'text-brand-teal' : 'text-muted-foreground'
                  }`} strokeWidth={isActive ? 2.2 : 1.8} />
                </motion.div>
              </motion.div>
              <motion.span
                animate={{ opacity: isActive ? 1 : 0.6 }}
                className={`text-[10px] font-medium transition-colors duration-200 ${
                  isActive ? 'text-brand-teal' : 'text-muted-foreground'
                }`}
              >
                {item.label}
              </motion.span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
}

function TopHeader() {
  const { currentView, setCurrentView, currentUser, isMobileMenuOpen, setMobileMenuOpen, currentRole, isLoggedIn, logout } = useAppStore();
  const isOwner = isLoggedIn && currentRole === 'OWNER';
  const navItems = !isLoggedIn ? PUBLIC_NAV : isOwner ? OWNER_MAIN_NAV : currentRole === 'ADMIN' || currentRole === 'STAFF' ? [] : TENANT_NAV;
  /* Active state for the More dropdown (a sub-page is open). */
  const moreActive = isOwner && OWNER_MORE_ALL.some((i) => i.view === currentView);

  if (HIDE_HEADER_VIEWS.has(currentView)) return null;

  const navBtn = (item: { view: AppView; label: string; icon: ComponentType<{ className?: string }> }) => (
    <button key={item.view} onClick={() => setCurrentView(item.view)} aria-current={currentView === item.view ? 'page' : undefined}
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-2 rounded-lg text-sm font-medium transition-colors ${currentView === item.view ? 'bg-brand-teal/10 text-brand-teal' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}>
      <item.icon className="size-4" />{item.label}
    </button>
  );

  return (
    <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-md border-b border-gold/20 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <div className="h-14 max-w-7xl mx-auto px-4 flex items-center justify-between gap-2 min-w-0">
        <button onClick={() => setCurrentView('LANDING')} aria-label="StayEg home" className="flex shrink-0 items-center gap-2 group">
          <div className="size-8 bg-gradient-to-br from-brand-deep to-brand-teal rounded-lg flex items-center justify-center shadow-sm">
            <Building2 className="size-4 text-white" />
          </div>
          <span className="font-bold text-lg text-foreground hidden sm:block">Stay<span className="text-brand-teal">Eg</span></span>
        </button>

        {isOwner ? (
          <nav aria-label="Owner navigation" className="hidden md:flex items-center gap-1 min-w-0">
            {OWNER_MAIN_NAV.map(navBtn)}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button aria-label="More owner pages"
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-3 py-2 rounded-lg text-sm font-medium transition-colors ${moreActive ? 'bg-brand-teal/10 text-brand-teal' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}>
                  More<ChevronDown className="size-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" sideOffset={8} className="w-60 p-1.5 max-h-[70vh] overflow-y-auto">
                {OWNER_MORE_GROUPS.map((group, gi) => (
                  <div key={group.title}>
                    <div className="px-2.5 pt-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">{group.title}</div>
                    {group.items.map((item) => (
                      <DropdownMenuItem key={item.view} onClick={() => setCurrentView(item.view)}
                        className={`gap-2.5 rounded-lg py-2.5 ${currentView === item.view ? 'bg-brand-teal/10 text-brand-teal' : ''}`}>
                        <item.icon className="size-4 shrink-0" />{item.label}
                      </DropdownMenuItem>
                    ))}
                    {gi < OWNER_MORE_GROUPS.length - 1 && <DropdownMenuSeparator className="my-1.5" />}
                  </div>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>
        ) : (
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1 min-w-0 overflow-hidden">
            {navItems.map(navBtn)}
          </nav>
        )}

        <div className="flex shrink-0 items-center gap-1">
          {isLoggedIn ? (
            <>
              <NotificationsPanel />
              <button onClick={() => setCurrentView('PROFILE')} aria-label="Open profile">
                <Avatar className="size-8 cursor-pointer ring-2 ring-transparent hover:ring-brand-teal/40 transition-all">
                  <AvatarImage src={currentUser?.avatar} alt={currentUser?.name || 'Profile avatar'} />
                  <AvatarFallback className="bg-brand-teal/10 text-brand-teal text-xs font-semibold">{currentUser?.name?.charAt(0).toUpperCase() || 'U'}</AvatarFallback>
                </Avatar>
              </button>
              <Button variant="ghost" size="icon" aria-label="Log out" className="hidden sm:flex" onClick={logout}><LogOut className="size-4 text-muted-foreground" /></Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setCurrentView('LOGIN')} className="text-foreground hover:text-brand-teal hidden sm:flex"><LogIn className="size-4 mr-1.5" />Login</Button>
              <Button onClick={() => setCurrentView('SIGNUP')} className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white shadow-sm">Sign Up<ChevronRight className="size-3.5 ml-1" /></Button>
            </>
          )}
          <Sheet open={isMobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild><Button variant="ghost" size="icon" className="md:hidden"><Menu className="size-5" /></Button></SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
              <div className="mt-6 space-y-2">
                {isLoggedIn && (
                  <>
                    <div className="flex items-center gap-3 mb-6 px-2">
                      <Avatar className="size-10"><AvatarFallback className="bg-brand-teal/10 text-brand-teal font-semibold">{currentUser?.name?.charAt(0).toUpperCase() || 'U'}</AvatarFallback></Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm truncate text-foreground">{currentUser?.name || 'Guest'}</div>
                        <div className="text-xs text-muted-foreground truncate">{currentUser?.email || ''}</div>
                      </div>
                    </div>
                    <button onClick={() => { setCurrentView('PROFILE'); setMobileMenuOpen(false); }} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors bg-brand-teal/10 text-brand-teal"><User className="size-5" />My Profile</button>
                    <Separator className="my-2" />
                  </>
                )}
                {!isLoggedIn && (
                  <div className="mb-4 space-y-2">
                    <Button onClick={() => { setCurrentView('LOGIN'); setMobileMenuOpen(false); }} className="w-full bg-gradient-to-r from-brand-deep to-brand-teal text-white"><LogIn className="size-4 mr-2" />Login / Sign Up</Button>
                    <Separator className="my-2" />
                  </div>
                )}
                {isOwner ? (
                  <>
                    {OWNER_MAIN_NAV.map((item) => (
                      <button key={item.view} onClick={() => { setCurrentView(item.view); setMobileMenuOpen(false); }} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${currentView === item.view ? 'bg-brand-teal/10 text-brand-teal' : 'text-muted-foreground hover:bg-muted'}`}>
                        <item.icon className="size-5" />{item.label}
                      </button>
                    ))}
                    <div className="px-3 pt-4 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">More tools</div>
                    {OWNER_MORE_ALL.map((item) => (
                      <button key={item.view} onClick={() => { setCurrentView(item.view); setMobileMenuOpen(false); }} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${currentView === item.view ? 'bg-brand-teal/10 text-brand-teal' : 'text-muted-foreground hover:bg-muted'}`}>
                        <item.icon className="size-5" />{item.label}
                      </button>
                    ))}
                  </>
                ) : (
                  <>
                    {navItems.map((item) => (
                      <button key={item.view} onClick={() => { setCurrentView(item.view); setMobileMenuOpen(false); }} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${currentView === item.view ? 'bg-brand-teal/10 text-brand-teal' : 'text-muted-foreground hover:bg-muted'}`}>
                        <item.icon className="size-5" />{item.label}
                      </button>
                    ))}
                    {/* Logged-in tenants: keep the broader StayEg surfaces
                        reachable. Without these the Community feed, blog and
                        nearby-services views become orphaned after login. */}
                    {isLoggedIn && (
                      <>
                        <Separator className="my-2" />
                        <div className="px-3 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">Discover</div>
                        {TENANT_DISCOVER_NAV.map((item) => (
                          <button key={item.view} onClick={() => { setCurrentView(item.view); setMobileMenuOpen(false); }} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${currentView === item.view ? 'bg-brand-teal/10 text-brand-teal' : 'text-muted-foreground hover:bg-muted'}`}>
                            <item.icon className="size-5" />{item.label}
                          </button>
                        ))}
                      </>
                    )}
                  </>
                )}
                {isLoggedIn && (<><Separator className="my-2" /><button onClick={() => { logout(); setMobileMenuOpen(false); }} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-destructive hover:bg-destructive/10"><LogOut className="size-5" />Logout</button></>)}
                <Separator className="my-2" />
                <div className="px-3 space-y-1">
                  {[['ABOUT','About StayEg'],['HOW_IT_WORKS','How It Works'],['CONTACT','Contact Us'],['HELP','Help & Support'],['TERMS','Terms of Service'],['PRIVACY','Privacy Policy'],['SAFE_USE','Safe Use Guidelines'],['REFUND_POLICY','Refund Policy']].map(([v,l]) => (
                    <button key={v} onClick={() => { setCurrentView(v as AppView); setMobileMenuOpen(false); }} className="block text-xs text-muted-foreground hover:text-foreground">{l}</button>
                  ))}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

function MainContent() {
  const { currentView, currentRole, setCurrentView, isLoggedIn } = useAppStore();
  const bookingModalOpen = currentView === 'BOOKING';

  const renderView = () => {
    if (currentView === 'LOGIN') return <LoginPage />;
    if (currentView === 'SIGNUP') return <SignupPage />;
    if (currentView === 'FORGOT_PASSWORD') return <ForgotPasswordPage />;
    if (currentView === 'ADMIN_LOGIN') return <AdminLoginView />;
    if (currentView === 'DATABASE_SETUP_V2') return <DatabaseSetupV2 />;

    if (currentRole === 'TENANT' || currentRole === 'VENDOR') {
      switch (currentView) {
        case 'TENANT_HOME': return <TenantHome />;
        case 'TENANT_EXPLORE': return <TenantExplore />;
        case 'TENANT_MY_STAY': return <TenantMyStay />;
        case 'TENANT_SUPPORT': return <TenantSupport />;
        case 'TENANT_GUIDE': return <TenantUserGuide />;
        case 'TENANT_PROFILE': return <TenantProfile />;
        case 'QR_SCAN': return <QRScanner />;
        case 'PG_DETAIL': return <PGDetail />;
        case 'PG_DIRECTORY_DETAIL': return <PGDirectoryDetail />;
        case 'FEEDBACK': return <FeedbackPage />;
        case 'POLLS': return <PollsPage />;
        case 'BOOKING': return null;
        case 'COMMUNITY': return <CommunityPage />;
        // Tenants manage rent receipts / payment history here too
        case 'MY_BOOKINGS': return <MyBookings />;
        case 'PAYMENTS': return <PaymentSection />;
        case 'NEARBY': return <NearbyServices />;
      }
    }

    if (currentView === 'PRICING') return <PricingPage />;
    if (currentView === 'OWNER_CLAIM') return <OwnerClaimPage />;
    if (currentView === 'BLOG_LIST') return <BlogListPage />;
    if (currentView === 'BLOG_POST') return <BlogPostPage />;
    if (currentView === 'CLAIM_OFFER') return <ClaimOfferPage />;
    if (currentView === 'TERMS') return <TermsPage />;
    if (currentView === 'PRIVACY') return <PrivacyPage />;
    if (currentView === 'SAFE_USE') return <SafeUsePage />;
    if (currentView === 'ABOUT') return <AboutPage />;
    if (currentView === 'HELP') return <HelpPage />;
    if (currentView === 'HOW_IT_WORKS') return <HowItWorksPage />;
    if (currentView === 'CONTACT') return <ContactPage />;
    if (currentView === 'REFUND_POLICY') return <RefundPolicyPage />;

    const PROTECTED = new Set(['BOOKING','MY_BOOKINGS','PAYMENTS','COMPLAINTS','NEARBY','PROFILE','QR_SCAN','OWNER_DASHBOARD','OWNER_PGS','OWNER_ROOMS','OWNER_TENANTS','OWNER_TENANT_DETAIL','OWNER_RENT','OWNER_VENDORS','OWNER_WORKERS','OWNER_COMPLAINTS','OWNER_QR','OWNER_MESSAGES','OWNER_SUPPORT','OWNER_PROFILE','OWNER_MENU','OWNER_INVENTORY','OWNER_EXPENSES','OWNER_ANNOUNCEMENTS','OWNER_PG_SETTINGS','OWNER_WHATSAPP','ADMIN_DASHBOARD','TENANT_HOME','TENANT_EXPLORE','TENANT_MY_STAY','TENANT_SUPPORT','TENANT_PROFILE','MY_STAY']);

    if (!isLoggedIn && PROTECTED.has(currentView)) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
          <div className="size-16 rounded-full bg-brand-teal/10 flex items-center justify-center mb-4"><LogIn className="size-8 text-brand-teal" /></div>
          <h2 className="text-xl font-bold text-foreground mb-2">Login Required</h2>
          <p className="text-sm text-muted-foreground max-w-md mb-6">Please sign in to access this feature.</p>
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setCurrentView('LANDING')}>Back to Home</Button>
            <Button onClick={() => setCurrentView('LOGIN')} className="bg-gradient-to-r from-brand-deep to-brand-teal text-white">Sign In</Button>
          </div>
        </div>
      );
    }

    if (currentRole === 'OWNER') {
      switch (currentView) {
        case 'OWNER_DASHBOARD': return <OwnerDashboard />;
        case 'OWNER_PGS': return <PGManagement />;
        case 'OWNER_ROOMS': return <RoomManagement />;
        case 'OWNER_TENANTS': return <TenantManagement />;
        case 'OWNER_TENANT_DETAIL': return <TenantDetail />;
        case 'OWNER_RENT': return <RentManagement />;
        case 'OWNER_VENDORS': return <VendorManagement />;
        case 'OWNER_WORKERS': return <WorkerManagement />;
        case 'OWNER_COMPLAINTS': return <ComplaintManagement />;
        case 'OWNER_QR': return <QROnboarding />;
        case 'OWNER_MESSAGES': return <ChatBoard />;
        case 'OWNER_SUPPORT': return <OwnerContactSupport />;
        case 'OWNER_NOTIFICATIONS': return <NotificationCenter />;
        case 'OWNER_PROFILE': return <OwnerProfile />;
        case 'OWNER_MENU': return <MenuManagement />;
        case 'OWNER_INVENTORY': return <InventoryManagement />;
        case 'OWNER_EXPENSES': return <ExpenseDiary />;
        case 'OWNER_ANNOUNCEMENTS': return <Announcements />;
        case 'OWNER_PG_SETTINGS': return <OpsSettings />;
        case 'OWNER_WHATSAPP': return <WhatsAppSettings />;
        case 'PROFILE': return <ProfilePage />;
        // Owners can browse the public surfaces too (footer links, discovery)
        case 'LANDING': return <HeroSection />;
        case 'PG_LISTING': return <PGListing />;
        case 'PG_DETAIL': return <PGDetail />;
        case 'PG_DIRECTORY_DETAIL': return <PGDirectoryDetail />;
        case 'COMMUNITY': return <CommunityPage />;
        case 'FEEDBACK': return <FeedbackPage />;
        case 'POLLS': return <PollsPage />;
        default: return <OwnerDashboard />;
      }
    }
    if (currentRole === 'ADMIN') return <AdminDashboard />;

    // Company staff — the BizMeals Company OS is their whole app
    if (currentRole === 'STAFF') return <HQConsole />;

    if (currentRole === 'VENDOR') {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
          <div className="size-16 rounded-full bg-brand-sage/15 flex items-center justify-center mb-4"><Wrench className="size-8 text-brand-sage" /></div>
          <h2 className="text-xl font-bold text-foreground mb-2">Vendor Portal Coming Soon</h2>
          <p className="text-sm text-muted-foreground max-w-md mb-6">The vendor dashboard is under construction.</p>
          <button onClick={() => setCurrentView('LANDING')} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-brand-deep to-brand-teal text-white text-sm font-medium">Back to Home</button>
        </div>
      );
    }

    switch (currentView) {
      case 'LANDING': return <HeroSection />;
      case 'PG_LISTING': return <PGListing />;
      case 'PG_DETAIL': return <PGDetail />;
      case 'PG_DIRECTORY_DETAIL': return <PGDirectoryDetail />;
      case 'FEEDBACK': return <FeedbackPage />;
      case 'POLLS': return <PollsPage />;
      case 'MY_STAY': return <TenantMyStay />;
      case 'MY_BOOKINGS': return <MyBookings />;
      case 'PAYMENTS': return <PaymentSection />;
      case 'COMPLAINTS': return <ComplaintSection />;
      case 'NEARBY': return <NearbyServices />;
      case 'COMMUNITY': return <CommunityPage />;
      case 'PROFILE': return currentRole === 'TENANT' ? <TenantProfile /> : <ProfilePage />;
      default: return <HeroSection />;
    }
  };

  return (
    <>
      {renderView()}
      <BookingModal open={bookingModalOpen} onOpenChange={() => { useAppStore.getState().setCurrentView('PG_DETAIL'); }} />
      {currentRole === 'OWNER' && <AIAssistant />}
      {currentRole === 'TENANT' && <TenantAIAssistant />}
      <PublicChatWidget />
    </>
  );
}

export default function StayeGApp() {
  const { currentView, currentRole, isLoggedIn, logout, setCurrentView, replaceView } = useAppStore();
  const [showOwnerGuide, setShowOwnerGuide] = useState(false);
  const [showSetupWizard, setShowSetupWizard] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  // Determine if we should use the mobile tenant app shell
  const isTenantApp = isLoggedIn && currentRole === 'TENANT';

  // Bootstrap: rehydrate the persisted store AFTER mount (skipHydration) so the
  // first client render matches SSR, then sync the browser history marker.
  // setHydrated runs in a timeout callback (external-system subscription style).
  useEffect(() => {
    try { useAppStore.persist.rehydrate(); } catch { /* noop */ }
    try {
      const v = useAppStore.getState().currentView;
      // Preserve ?tab= (admin dashboard module deep link) across the rewrite
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      const tabSuffix = tabParam ? `&tab=${encodeURIComponent(tabParam)}` : '';
      window.history.replaceState(
        { stayegView: v },
        '',
        `${window.location.pathname}?view=${encodeURIComponent(v)}${tabSuffix}`
      );
    } catch { /* noop */ }
    const t = setTimeout(() => setHydrated(true), 0);
    return () => clearTimeout(t);
  }, []);

  // Browser/Android back button support: the SPA pushes a history entry for every
  // view change (see store.setCurrentView). On popstate we apply the previous view
  // WITHOUT pushing a new entry so the browser stack and the in-app stack stay in sync.
  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      const view = (e.state?.stayegView as AppView | undefined) || 'LANDING';
      useAppStore.getState().popToView(view);
      if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Journey telemetry: every view change lands in user_activity_telemetry
  // (guests are tracked with a stable visitor id; users are resolved from JWT).
  useEffect(() => {
    if (!hydrated) return;
    try {
      trackActivity({
        actionType: currentView === 'TENANT_EXPLORE' ? 'SEARCH_PGS' : 'PAGE_VIEW',
        screenName: String(currentView),
      });
    } catch { /* never block navigation */ }
  }, [currentView, hydrated]);

  // Auto-logout on JWT token expiry (401 responses from API)
  useEffect(() => {
    const handleAuthExpired = () => {
      logout();
    };
    window.addEventListener('stayeg:auth-expired', handleAuthExpired);
    return () => window.removeEventListener('stayeg:auth-expired', handleAuthExpired);
  }, [logout]);

  // Idle pre-warming: the #1 cause of "very slow loading" was on-demand
  // chunk compilation — the first tap on Explore / My Stay / Support / Login
  // compiled that view's chunk (multi-second stall in dev, noticeable on
  // cold production deploys too). After the landing view renders we warm
  // the most-visited chunks + key API handlers so every later tap is instant.
  useEffect(() => {
    const warm = () => {
      import('@/components/stayease/tenant/tenant-explore');
      import('@/components/stayease/tenant/tenant-my-stay');
      import('@/components/stayease/tenant/tenant-support');
      import('@/components/stayease/tenant/tenant-profile');
      import('@/components/stayease/tenant/tenant-home');
      import('@/components/stayease/tenant/pg-directory-detail');
      import('@/components/stayease/tenant/directory-card');
      import('@/components/stayease/auth/login-page');
      import('@/components/stayease/auth/signup-page');
      // Warm API handlers too (API routes compile on first request in dev)
      fetch('/api/pgs?city=Bangalore&limit=12').catch(() => {});
      fetch('/api/pg-directory?limit=12').catch(() => {});
    };
    if (typeof window === 'undefined') return;
    const w = window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
    if (typeof w.requestIdleCallback === 'function') {
      w.requestIdleCallback(warm, { timeout: 4000 });
    } else {
      const t = setTimeout(warm, 2500);
      return () => clearTimeout(t);
    }
  }, []);

  // Deep-link support: /?view=TENANT_EXPLORE (used by PWA shortcuts & shared links)
  // Reads the INITIAL param captured at module load — not the live URL, which the
  // bootstrap effect rewrites after rehydration (race fixed).
  // Blog posts additionally accept /?view=BLOG_POST&post=<slug>; the slug is
  // captured at module load and applied AFTER hydration so it beats the
  // persisted-state restore.
  useEffect(() => {
    if (!hydrated) return;
    if (typeof window === 'undefined') return;
    const requested = INITIAL_VIEW_PARAM;
    if (!requested || !DEEPLINK_VIEWS.has(requested as AppView)) return;

    // Blog post deep-link: the module-load slug wins over any persisted value
    if (requested === 'BLOG_POST' && INITIAL_POST_PARAM) {
      try { sessionStorage.setItem('stayeg-blog-slug', INITIAL_POST_PARAM); } catch { /* storage unavailable */ }
      useAppStore.getState().setSelectedBlogSlug(INITIAL_POST_PARAM);
    }

    const current = useAppStore.getState().currentView;
    if (current !== requested) {
      // Replace (not push) so a deep-link open doesn't create a junk back entry
      replaceView(requested as AppView);
    }
    // Clean the URL so refresh/back behaviour stays predictable (keep ?post for shareable links)
    const postSuffix = requested === 'BLOG_POST' && INITIAL_POST_PARAM ? `&post=${encodeURIComponent(INITIAL_POST_PARAM)}` : '';
    window.history.replaceState(
      { stayegView: requested },
      '',
      `${window.location.pathname}?view=${encodeURIComponent(requested)}${postSuffix}`
    );
  }, [replaceView, hydrated]);

  // Check token validity on mount — if token missing/expired, logout immediately
  useEffect(() => {
    if (isLoggedIn && typeof window !== 'undefined') {
      // Legacy demo-mode flag: clear it and require a real session
      localStorage.removeItem('stayeg-demo-mode');
      const token = localStorage.getItem('stayeg-jwt-token');
      if (!token) {
        // No token — stale session, logout
        logout();
        return;
      }
      // Check if token is expired (client-safe base64 decode)
      try {
        const parts = token.split('.');
        if (parts.length === 3) {
          const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
          const payload = JSON.parse(atob(b64));
          if (payload.exp && Date.now() / 1000 > payload.exp) {
            // Token expired — clear and logout
            localStorage.removeItem('stayeg-jwt-token');
            logout();
          }
        }
      } catch {
        // Token parse error — logout to be safe
        localStorage.removeItem('stayeg-jwt-token');
        logout();
      }
    }
  }, [isLoggedIn, logout]);

  useEffect(() => {
    // Owner guide shows only AFTER the setup wizard has been completed or
    // dismissed — otherwise both dialogs stack on top of each other on first login.
    if (
      isLoggedIn && currentRole === 'OWNER' && currentView === 'OWNER_DASHBOARD' &&
      !showSetupWizard &&
      localStorage.getItem('stayeg_owner_setup_done') &&
      !localStorage.getItem('stayeg_owner_guide_seen')
    ) {
      localStorage.setItem('stayeg_owner_guide_seen', '1');
      const t = setTimeout(() => setShowOwnerGuide(true), 100);
      return () => clearTimeout(t);
    }
  }, [isLoggedIn, currentRole, currentView, showSetupWizard]);

  // Owner dashboard "User Guide" quick action re-opens the animated guide on
  // demand (the dashboard dispatches a custom event).
  useEffect(() => {
    const handler = () => setShowOwnerGuide(true);
    window.addEventListener('stayeg:show-owner-guide', handler);
    return () => window.removeEventListener('stayeg:show-owner-guide', handler);
  }, []);

  useEffect(() => {
    if (isLoggedIn && currentRole === 'OWNER' && currentView === 'OWNER_DASHBOARD' && !localStorage.getItem('stayeg_owner_setup_done')) {
      // Only nag owners who actually have NO PG yet — claim-verified owners
      // already have their listing in the dashboard, and the wizard must not
      // ask them to "list your first PG" again.
      const token = localStorage.getItem('stayeg-jwt-token') || '';
      const ownerId = (JSON.parse(localStorage.getItem('stayeg-auth-storage') || '{}')?.state?.currentUser?.id) || '';
      if (!ownerId) return;
      fetch(`/api/pgs?ownerId=${ownerId}`, { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => (r.ok ? r.json() : null))
        .then((list) => {
          if (Array.isArray(list) && list.length === 0) {
            const t = setTimeout(() => setShowSetupWizard(true), 500);
            return () => clearTimeout(t);
          }
          // Owner already has PGs — never show the wizard again, and open the
          // animated owner guide now. (Setting the flag here cannot re-trigger
          // the guide effect above — its dependencies do not change — so the
          // guide must be opened from this side, sequenced after the fetch.)
          try {
            localStorage.setItem('stayeg_owner_setup_done', '1');
            if (!localStorage.getItem('stayeg_owner_guide_seen')) {
              localStorage.setItem('stayeg_owner_guide_seen', '1');
              setTimeout(() => setShowOwnerGuide(true), 600);
            }
          } catch { /* noop */ }
          return undefined;
        })
        .catch(() => null);
    }
  }, [isLoggedIn, currentRole, currentView]);

  const mobileNav = !isLoggedIn ? [] : currentRole === 'OWNER' ? OWNER_MOBILE_NAV : currentRole === 'STAFF' || currentRole === 'ADMIN' ? [] : TENANT_MOBILE_NAV;

  // Pre-hydration gate: server and first client render produce the SAME shell
  // (store rehydrates only after mount), guaranteeing zero hydration mismatch.
  // Branded splash — a bare blue square read as "broken page", so this now
  // looks intentional: logo + wordmark + spinner.
  if (!hydrated) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-background" aria-busy="true" aria-label="StayEg is loading">
        <div className="flex flex-col items-center gap-4">
          <div className="size-14 rounded-2xl bg-gradient-to-br from-brand-deep to-brand-teal flex items-center justify-center shadow-lg shadow-brand-deep/20">
            <Building2 className="size-7 text-white" />
          </div>
          <div className="text-center">
            <p className="text-lg font-bold text-foreground">Stay<span className="text-brand-teal">Eg</span></p>
            <p className="text-xs text-muted-foreground mt-0.5">Loading your workspace…</p>
          </div>
          <div className="size-5 rounded-full border-2 border-muted-foreground/20 border-t-brand-teal animate-spin" />
        </div>
      </div>
    );
  }

  // ── Tenant Mobile App Shell (Android-like) ──
  if (isTenantApp && !HIDE_HEADER_VIEWS.has(currentView)) {
    return (
      <div className="min-h-[100dvh] flex flex-col bg-background pb-safe">
        <TenantAppShell viewKey={currentView}>
          <TopHeader />
          <main className="flex-1 pb-20 md:pb-0">
            <MainContent />
          </main>
        </TenantAppShell>
        {isLoggedIn && !HIDE_MOBILE_NAV_VIEWS.has(currentView) && <MobileNav items={mobileNav} />}
        {/* Tenant onboarding walkthrough — only for signed-in tenants, never guests.
            Remounts on auth change so it shows right after the first login. */}
        <TenantOnboarding key={`onb-shell-${isLoggedIn}-${currentRole}`} />
      </div>
    );
  }

  // ── Default Layout (Owner, Vendor, Admin, Public) ──
  return (
    <div className="min-h-screen flex flex-col bg-background pb-safe">
      <TopHeader />
      <main className="flex-1 pb-20 md:pb-0">
        <MainContent />
      </main>
      {FOOTER_VIEWS.has(currentView) && <SiteFooter />}
      {isLoggedIn && !HIDE_MOBILE_NAV_VIEWS.has(currentView) && <MobileNav items={mobileNav} />}
      <OwnerGuide open={showOwnerGuide} onClose={() => setShowOwnerGuide(false)} />
      {/* Onboarding shows for signed-in tenants on the default layout too */}
      {isTenantApp && <TenantOnboarding key={`onb-default-${isLoggedIn}-${currentRole}`} />}
      <OwnerSetupWizard
        open={showSetupWizard}
        onClose={() => {
          // Mark as done so the wizard doesn't re-open on every dashboard visit
          // and the owner guide can show next (sequenced, not stacked).
          try { localStorage.setItem('stayeg_owner_setup_done', '1'); } catch { /* noop */ }
          setShowSetupWizard(false);
        }}
      />
    </div>
  );
}
