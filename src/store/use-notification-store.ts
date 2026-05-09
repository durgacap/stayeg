import { create } from 'zustand';

export interface NotificationItem {
  id: string;
  userId?: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  actionUrl?: string | null;
  createdAt: string;
  updatedAt?: string;
}

interface NotificationState {
  // Shared notification state
  unreadCount: number;
  setUnreadCount: (count: number) => void;
  incrementUnread: () => void;
  decrementUnread: () => void;
  resetUnread: () => void;

  // Cache for notification bell / panel
  notifications: NotificationItem[];
  setNotifications: (items: NotificationItem[]) => void;

  // Refresh trigger — bump to signal components to re-fetch
  refreshKey: number;
  triggerRefresh: () => void;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  unreadCount: 0,
  setUnreadCount: (count) => set({ unreadCount: count }),
  incrementUnread: () => set((s) => ({ unreadCount: s.unreadCount + 1 })),
  decrementUnread: () => set((s) => ({ unreadCount: Math.max(0, s.unreadCount - 1) })),
  resetUnread: () => set({ unreadCount: 0 }),

  notifications: [],
  setNotifications: (items) => {
    const unread = items.filter((n) => !n.read).length;
    set({ notifications: items, unreadCount: unread });
  },

  refreshKey: 0,
  triggerRefresh: () => set((s) => ({ refreshKey: s.refreshKey + 1 })),
}));
