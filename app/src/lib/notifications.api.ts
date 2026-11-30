import api from "./api";

// ─── Types ────────────────────────────────────────────────────────────────────

export type NotificationType =
  | "LEAD"
  | "BOOKING"
  | "EVENT"
  | "SUBSCRIPTION"
  | "REVIEW"
  | "SYSTEM";

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: NotificationType;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResponse {
  notifications: AppNotification[];
  unreadCount: number;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

// ─── Icon/colour metadata per notification type ───────────────────────────────

export const NOTIF_META: Record<
  NotificationType,
  { icon: string; color: string; bg: string }
> = {
  LEAD:         { icon: "inbox",          color: "#2D5BBF", bg: "#EAF0FC" },
  BOOKING:      { icon: "calendar",       color: "#1E7F55", bg: "#E6F4EC" },
  EVENT:        { icon: "sparkles",       color: "#8F5D00", bg: "#FDF3DE" },
  SUBSCRIPTION: { icon: "shield",         color: "#D23A5F", bg: "#FBE9EE" },
  REVIEW:       { icon: "message-circle", color: "#C0354F", bg: "#FCEBEE" },
  SYSTEM:       { icon: "bell",           color: "#5F5C66", bg: "#F1EFEB" },
};

// ─── API ──────────────────────────────────────────────────────────────────────

export const notificationsApi = {
  /** Full paginated inbox */
  list: async (params?: {
    unreadOnly?: boolean;
    page?: number;
    pageSize?: number;
  }): Promise<NotificationListResponse> => {
    const { data } = await api.get("/api/notifications", { params });
    return data.data;
  },

  /** Lightweight badge count only */
  getUnreadCount: async (): Promise<number> => {
    const { data } = await api.get("/api/notifications/unread-count");
    return data.data.count as number;
  },

  /** Mark a single notification as read */
  markAsRead: async (id: string): Promise<AppNotification> => {
    const { data } = await api.patch(`/api/notifications/${id}/read`);
    return data.data;
  },

  /** Mark every unread notification as read */
  markAllAsRead: async (): Promise<{ updated: number }> => {
    const { data } = await api.patch("/api/notifications/read-all");
    return data.data;
  },

  /** Delete a single notification */
  delete: async (id: string): Promise<void> => {
    await api.delete(`/api/notifications/${id}`);
  },

  /** Delete all already-read notifications */
  clearRead: async (): Promise<{ deleted: number }> => {
    const { data } = await api.delete("/api/notifications/clear-read");
    return data.data;
  },
};
