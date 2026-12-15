import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { toast } from '@/lib/toast';
import { saveAuthToken, clearAuthToken } from '@/lib/api-client';
import type { 
  AppView, User, PG, Room, Bed, Booking, Payment, 
  Complaint, Vendor, Worker, AnalyticsData, SearchFilters,
  UserRole, CommunityPost, CommunityGroup, KYCStatus
} from '@/lib/types';

/**
 * Views that depend on in-memory selection state (selectedPG / selectedDirectoryId /
 * selectedBooking). These are never restored after a refresh — the merge step maps
 * them to a safe landing view instead of showing "No listing selected".
 */
const TRANSIENT_VIEWS: ReadonlySet<string> = new Set([
  // PG_DIRECTORY_DETAIL is NOT transient anymore: its selection
  // (selectedDirectoryId) is persisted, so the view survives a refresh and the
  // tenant no longer gets bounced back to Explore on reload.
  'PG_DETAIL', 'BOOKING', 'NEW_MESSAGE', 'AI_CHAT',
]);
/** Build a shareable/refreshable URL for a view. */
function viewUrl(view: AppView): string {
  if (typeof window === 'undefined') return '/';
  const base = window.location.pathname || '/';
  return `${base}?view=${encodeURIComponent(view)}`;
}

/** Scroll the page back to the top on view changes (SPA has no route change). */
function scrollToTop(): void {
  if (typeof window === 'undefined') return;
  try { window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); } catch { window.scrollTo(0, 0); }
}

interface ExploreUiState {
  query: string;
  area: string;
  category: string;
  gender: 'ALL' | 'MALE' | 'FEMALE' | 'UNISEX';
  maxPrice: number;
  verifiedOnly: boolean;
  minRating: number;
  sortBy: string;
}

const DEFAULT_EXPLORE: ExploreUiState = {
  query: '', area: '', category: '', gender: 'ALL',
  maxPrice: 20000, verifiedOnly: false, minRating: 0, sortBy: 'rating',
};

interface AppState {
  // Auth state
  isLoggedIn: boolean;
  isGuest: boolean;
  currentUser: User | null;
  currentRole: UserRole;
  selectedRole: UserRole;
  setSelectedRole: (role: UserRole) => void;
  setIsLoggedIn: (val: boolean) => void;
  setIsGuest: (val: boolean) => void;
  setCurrentUser: (user: User | null) => void;
  login: (user: User, token?: string) => void;
  logout: () => void;
  switchRole: (role: UserRole) => void;
  
  // Navigation
  currentView: AppView;
  setCurrentView: (view: AppView) => void;
  viewHistory: AppView[];
  goBack: () => void;
  /** Apply a browser popstate (hardware/browser back) without pushing new entries. */
  popToView: (view: AppView) => void;
  /** Replace current view in place (no history entry) — auth transitions. */
  replaceView: (view: AppView) => void;
  clearHistory: () => void;
  /** Persisted Explore filter state so back-nav / refresh restores the user's search. */
  exploreState: ExploreUiState;
  setExploreState: (patch: Partial<ExploreUiState>) => void;
  resetExploreState: () => void;
  newMessageContext: Record<string, unknown> | null;
  setNewMessageContext: (ctx: Record<string, unknown> | null) => void;
  selectedTenantId: string | null;
  setSelectedTenantId: (id: string | null) => void;
  
  // Selected PG for detail view
  selectedPG: PG | null;
  setSelectedPG: (pg: PG | null) => void;
  // Selected directory listing (unverified 2400+ directory) for detail view
  selectedDirectoryId: string | null;
  setSelectedDirectoryId: (id: string | null) => void;
  // Selected blog post slug for the blog reader view
  selectedBlogSlug: string | null;
  setSelectedBlogSlug: (slug: string | null) => void;
  selectedRoom: Room | null;
  setSelectedRoom: (room: Room | null) => void;
  selectedBed: Bed | null;
  setSelectedBed: (bed: Bed | null) => void;
  selectedBooking: Booking | null;
  setSelectedBooking: (booking: Booking | null) => void;
  
  // Data
  pgs: PG[];
  setPGs: (pgs: PG[]) => void;
  bookings: Booking[];
  setBookings: (bookings: Booking[]) => void;
  payments: Payment[];
  setPayments: (payments: Payment[]) => void;
  complaints: Complaint[];
  setComplaints: (complaints: Complaint[]) => void;
  vendors: Vendor[];
  setVendors: (vendors: Vendor[]) => void;
  workers: Worker[];
  setWorkers: (workers: Worker[]) => void;
  analytics: AnalyticsData | null;
  setAnalytics: (analytics: AnalyticsData) => void;
  communityPosts: CommunityPost[];
  setCommunityPosts: (posts: CommunityPost[]) => void;
  communityGroups: CommunityGroup[];
  setCommunityGroups: (groups: CommunityGroup[]) => void;
  
  // Search filters
  searchFilters: SearchFilters;
  setSearchFilters: (filters: Partial<SearchFilters>) => void;
  resetFilters: () => void;
  
  // UI state
  isMobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  isAIChatOpen: boolean;
  setAIChatOpen: (open: boolean) => void;
  isLoading: boolean;
  setLoading: (loading: boolean) => void;
  toastMessage: string | null;
  showToast: (message: string) => void;
  appliedCoupon: string | null;
  setAppliedCoupon: (code: string | null) => void;
}

const defaultFilters: SearchFilters = {
  query: '',
  gender: 'ALL',
  minPrice: 0,
  maxPrice: 30000,
  amenities: [],
  sortBy: 'rating',
  city: 'Bangalore',
};

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Auth
      isLoggedIn: false,
      isGuest: true,
      currentUser: null,
      currentRole: 'TENANT',
      selectedRole: 'TENANT',
      setSelectedRole: (role) => set({ selectedRole: role }),
      setIsLoggedIn: (val) => set({ isLoggedIn: val, isGuest: !val }),
      setIsGuest: (val) => set({ isGuest: val, isLoggedIn: !val }),
      setCurrentUser: (user) => set({ currentUser: user }),
      login: (user, token) => {
        // Save JWT token to localStorage for API auth
        if (token) {
          saveAuthToken(token);
        }
        const view: AppView = user.role === 'OWNER' ? 'OWNER_DASHBOARD' : user.role === 'ADMIN' ? 'ADMIN_DASHBOARD' : user.role === 'VENDOR' ? 'VENDOR_DASHBOARD' : 'TENANT_HOME';
        set({ 
          isLoggedIn: true, 
          isGuest: false, 
          currentUser: user, 
          currentRole: user.role || 'TENANT',
          currentView: view,
          viewHistory: []
        });
        if (typeof window !== 'undefined') {
          try { window.history.replaceState({ stayegView: view }, '', viewUrl(view)); } catch { /* noop */ }
        }
      },
      logout: () => {
        // SECURITY (v2.1): fire-and-forget server logout — tell the API to
        // blacklist the JWT (token blacklist). Must run BEFORE the local
        // token is cleared below; guarded so SSR is never touched.
        if (typeof window !== 'undefined') {
          try {
            const token = localStorage.getItem('stayeg-jwt-token');
            if (token) {
              fetch('/api/auth/logout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                keepalive: true,
              }).catch(() => {});
            }
          } catch { /* ignore */ }
        }
        clearAuthToken();
        if (typeof window !== 'undefined') {
          localStorage.removeItem('stayeg-demo-mode');
        }
        set({ 
          isLoggedIn: false, 
          isGuest: true, 
          currentUser: null, 
          currentRole: 'TENANT',
          currentView: 'LANDING',
          viewHistory: []
        });
        if (typeof window !== 'undefined') {
          try { window.history.replaceState({ stayegView: 'LANDING' }, '', viewUrl('LANDING')); } catch { /* noop */ }
        }
      },
      switchRole: (role) => {
        const view: AppView = role === 'OWNER' ? 'OWNER_DASHBOARD' : role === 'ADMIN' ? 'ADMIN_DASHBOARD' : role === 'VENDOR' ? 'VENDOR_DASHBOARD' : 'LANDING';
        set({ 
          currentRole: role,
          currentView: view,
          viewHistory: []
        });
        if (typeof window !== 'undefined') {
          try { window.history.replaceState({ stayegView: view }, '', viewUrl(view)); } catch { /* noop */ }
        }
      },
      
      // Navigation
      currentView: 'LANDING',
      setCurrentView: (view) => {
        const s = get();
        if (s.currentView === view) return;
        set({ currentView: view, viewHistory: [...s.viewHistory.slice(-19), s.currentView] });
        // Keep the browser/Android back button working inside the SPA
        if (typeof window !== 'undefined') {
          try { window.history.pushState({ stayegView: view }, '', viewUrl(view)); } catch { /* noop */ }
        }
        scrollToTop();
      },
      viewHistory: [],
      goBack: () => {
        // In-app back buttons ALWAYS work from the internal stack (survives
        // refresh / transient-view remapping that can desync browser history).
        const history = get().viewHistory;
        if (history.length > 0) {
          const prev = history[history.length - 1];
          set({ currentView: prev, viewHistory: history.slice(0, -1) });
          // Keep the URL/history-state in sync without adding a new entry.
          if (typeof window !== 'undefined') {
            try { window.history.replaceState({ stayegView: prev }, '', viewUrl(prev)); } catch { /* noop */ }
          }
          scrollToTop();
          return;
        }
        // No internal history (deep-link entry, post-refresh) — NEVER rely on
        // browser back here: it can pop to the SAME view (dead click) or exit
        // the app. Land on a sensible home instead.
        const role = get().currentRole;
        const home: AppView = get().isLoggedIn
          ? (role === 'OWNER' ? 'OWNER_DASHBOARD' : role === 'ADMIN' ? 'ADMIN_DASHBOARD' : role === 'VENDOR' ? 'VENDOR_DASHBOARD' : 'TENANT_HOME')
          : 'LANDING';
        if (get().currentView === home) {
          // Already home — nothing to go back to.
          return;
        }
        set({ currentView: home, viewHistory: [] });
        if (typeof window !== 'undefined') {
          try { window.history.replaceState({ stayegView: home }, '', viewUrl(home)); } catch { /* noop */ }
        }
        scrollToTop();
      },
      popToView: (view) => {
        set((s) => {
          const idx = s.viewHistory.lastIndexOf(view);
          const newHistory = idx >= 0 ? s.viewHistory.slice(0, idx) : s.viewHistory.slice(0, -1);
          return { currentView: view, viewHistory: idx >= 0 || newHistory.length > 0 ? newHistory : [] };
        });
        scrollToTop();
      },
      replaceView: (view) => {
        set({ currentView: view, viewHistory: [] });
        if (typeof window !== 'undefined') {
          try { window.history.replaceState({ stayegView: view }, '', viewUrl(view)); } catch { /* noop */ }
        }
        scrollToTop();
      },
      clearHistory: () => set({ viewHistory: [] }),
      exploreState: DEFAULT_EXPLORE,
      setExploreState: (patch) => set((s) => ({ exploreState: { ...s.exploreState, ...patch } })),
      resetExploreState: () => set({ exploreState: DEFAULT_EXPLORE }),
      newMessageContext: null,
      setNewMessageContext: (ctx) => set({ newMessageContext: ctx }),
      selectedTenantId: null,
      setSelectedTenantId: (id) => set({ selectedTenantId: id }),
      
      // Selected items
      selectedPG: null,
      setSelectedPG: (pg) => set({ selectedPG: pg }),
      selectedDirectoryId: null,
      setSelectedDirectoryId: (id) => set({ selectedDirectoryId: id }),
      selectedBlogSlug: null,
      setSelectedBlogSlug: (slug) => set({ selectedBlogSlug: slug }),
      selectedRoom: null,
      setSelectedRoom: (room) => set({ selectedRoom: room }),
      selectedBed: null,
      setSelectedBed: (bed) => set({ selectedBed: bed }),
      selectedBooking: null,
      setSelectedBooking: (booking) => set({ selectedBooking: booking }),
      
      // Data
      pgs: [],
      setPGs: (pgs) => set({ pgs }),
      bookings: [],
      setBookings: (bookings) => set({ bookings }),
      payments: [],
      setPayments: (payments) => set({ payments }),
      complaints: [],
      setComplaints: (complaints) => set({ complaints }),
      vendors: [],
      setVendors: (vendors) => set({ vendors }),
      workers: [],
      setWorkers: (workers) => set({ workers }),
      analytics: null,
      setAnalytics: (analytics) => set({ analytics }),
      communityPosts: [],
      setCommunityPosts: (posts) => set({ communityPosts: posts }),
      communityGroups: [],
      setCommunityGroups: (groups) => set({ communityGroups: groups }),
      
      // Search
      searchFilters: defaultFilters,
      setSearchFilters: (filters) => set((state) => ({ 
        searchFilters: { ...state.searchFilters, ...filters } 
      })),
      resetFilters: () => set({ searchFilters: defaultFilters }),
      
      // UI
      isMobileMenuOpen: false,
      setMobileMenuOpen: (open) => set({ isMobileMenuOpen: open }),
      isAIChatOpen: false,
      setAIChatOpen: (open) => set({ isAIChatOpen: open }),
      isLoading: false,
      setLoading: (loading) => set({ isLoading: loading }),
      toastMessage: null,
      showToast: (message) => {
        toast.success(message);
      },
      appliedCoupon: null,
      setAppliedCoupon: (code) => set({ appliedCoupon: code }),
    }),
    {
      name: 'stayeg-auth-storage',
      // CRITICAL for Next.js SSR: rehydration is deferred (manual
      // `useAppStore.persist.rehydrate()` after mount in page.tsx) so the first
      // client render matches the server-rendered HTML — no hydration mismatch.
      skipHydration: true,
      storage: {
        getItem: (name) => {
          if (typeof window === 'undefined') return null;
          const str = localStorage.getItem(name);
          if (!str) return null;
          return JSON.parse(str);
        },
        setItem: (name, value) => {
          if (typeof window === 'undefined') return;
          localStorage.setItem(name, JSON.stringify(value));
        },
        removeItem: (name) => {
          if (typeof window === 'undefined') return;
          localStorage.removeItem(name);
        },
      },
      partialize: (state: AppState) => ({
        isLoggedIn: state.isLoggedIn,
        currentUser: state.currentUser,
        currentRole: state.currentRole,
        isGuest: state.isGuest,
        currentView: state.currentView,
        viewHistory: state.viewHistory,
        exploreState: state.exploreState,
        selectedBlogSlug: state.selectedBlogSlug,
        selectedDirectoryId: state.selectedDirectoryId,
        selectedTenantId: state.selectedTenantId,
      }) as Partial<AppState>,
      // Merge persisted state with defaults on rehydration
      merge: (persisted, current) => {
        const p = persisted as Partial<AppState>;
        // A transient detail view cannot survive a refresh (its selection state is
        // in-memory only) — fall back to the nearest safe view for this role.
        let restoredView: AppView = current.currentView;
        if (p.currentView) {
          if (TRANSIENT_VIEWS.has(p.currentView)) {
            restoredView = p.currentRole === 'OWNER'
              ? 'OWNER_DASHBOARD'
              : (p.isLoggedIn ? 'TENANT_EXPLORE' : 'PG_LISTING');
          } else {
            restoredView = p.currentView;
          }
        }
        // Sanitize restored history: after a refresh (esp. when a transient view
        // was remapped) the tail can duplicate the restored view, which made the
        // in-app back button land on the SAME view — a dead click.
        let restoredHistory = Array.isArray(p.viewHistory) ? (p.viewHistory as AppView[]) : current.viewHistory;
        while (restoredHistory.length > 0 && restoredHistory[restoredHistory.length - 1] === restoredView) {
          restoredHistory = restoredHistory.slice(0, -1);
        }
        return {
          ...current,
          // Only override auth + navigation-related fields from persisted storage
          isLoggedIn: p.isLoggedIn ?? current.isLoggedIn,
          isGuest: p.isGuest ?? current.isGuest,
          currentUser: p.currentUser ?? current.currentUser,
          currentRole: p.currentRole ?? current.currentRole,
          currentView: restoredView,
          viewHistory: restoredHistory,
          exploreState: p.exploreState ? { ...DEFAULT_EXPLORE, ...p.exploreState } : current.exploreState,
          selectedBlogSlug: p.selectedBlogSlug ?? current.selectedBlogSlug,
          selectedDirectoryId: p.selectedDirectoryId ?? current.selectedDirectoryId,
          selectedTenantId: p.selectedTenantId ?? current.selectedTenantId,
        };
      },
    }
  )
);
