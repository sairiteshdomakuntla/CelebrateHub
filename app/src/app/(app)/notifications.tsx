import React, { useEffect, useState, useCallback } from "react";
import { View, Text, RefreshControl, Alert, ActivityIndicator } from "react-native";
import {
  Screen,
  ScreenHeader,
  ScreenScroll,
  Segmented,
  EmptyState,
  LoadingState,
  Notice,
  Tappable,
} from "@/components/ui/layout";
import { Button } from "@/components/ui/Button";
import { AppIcon } from "@/components/ui/pro-icon";
import {
  notificationsApi,
  type AppNotification,
  type NotificationType,
  NOTIF_META,
} from "@/lib/notifications.api";
import { getErrorMessage } from "@/lib/errors";
import { useRouter } from "expo-router";
import { useAuthStore } from "@/store/auth.store";

function formatRelative(dateString: string): string {
  const mins = Math.floor((Date.now() - new Date(dateString).getTime()) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(dateString).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function NotificationRow({
  item,
  last,
  onPress,
  onLongPress,
}: {
  item: AppNotification;
  last: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const meta = NOTIF_META[item.type as NotificationType] ?? NOTIF_META.SYSTEM;
  return (
    <Tappable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={{
        flexDirection: "row",
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: item.isRead ? "#FFFFFF" : "#FFF9FA",
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: "#EFEDE8",
      }}
      pressedStyle={{ backgroundColor: "#FAF9F7" }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          backgroundColor: meta.bg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <AppIcon name={meta.icon} size={18} color={meta.color} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <Text
            style={{ flex: 1, fontSize: 15, lineHeight: 20, color: "#18171C", fontWeight: item.isRead ? "500" : "700" }}
            numberOfLines={2}
          >
            {item.title}
          </Text>
          <Text style={{ fontSize: 12, color: "#8E8B95", marginTop: 2 }}>{formatRelative(item.createdAt)}</Text>
        </View>
        <Text style={{ fontSize: 14, color: "#5F5C66", lineHeight: 20, marginTop: 2 }} numberOfLines={3}>
          {item.body}
        </Text>
      </View>
      {!item.isRead ? (
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#D23A5F", marginTop: 6 }} />
      ) : null}
    </Tappable>
  );
}

type Filter = "ALL" | "UNREAD";

export default function NotificationsScreen() {
  const router = useRouter();
  const role = useAuthStore((s) => s.user?.role);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filter, setFilter] = useState<Filter>("ALL");

  const fetchPage = useCallback(async (f: Filter, pageNum: number, append = false) => {
    try {
      const result = await notificationsApi.list({ unreadOnly: f === "UNREAD", page: pageNum, pageSize: 20 });
      setNotifications((prev) => (append ? [...prev, ...result.notifications] : result.notifications));
      setUnreadCount(result.unreadCount);
      setTotalPages(result.pagination.totalPages);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't load notifications."));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    notificationsApi
      .list({ unreadOnly: filter === "UNREAD", page: 1, pageSize: 20 })
      .then((result) => {
        if (cancelled) return;
        setNotifications(result.notifications);
        setUnreadCount(result.unreadCount);
        setTotalPages(result.pagination.totalPages);
        setError(null);
      })
      .catch((err) => !cancelled && setError(getErrorMessage(err, "Couldn't load notifications.")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [filter]);

  function changeFilter(f: Filter) {
    if (f === filter) return;
    setLoading(true);
    setPage(1);
    setFilter(f);
  }

  async function onRefresh() {
    setRefreshing(true);
    setPage(1);
    await fetchPage(filter, 1);
    setRefreshing(false);
  }

  async function loadMore() {
    if (page >= totalPages || loadingMore) return;
    setLoadingMore(true);
    const next = page + 1;
    setPage(next);
    await fetchPage(filter, next, true);
    setLoadingMore(false);
  }

  async function markRead(item: AppNotification) {
    if (item.isRead) return;
    try {
      const updated = await notificationsApi.markAsRead(item.id);
      setNotifications((prev) => prev.map((n) => (n.id === item.id ? updated : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // non-critical
    }
  }

  // Mark as read and take the user to the screen the notification is about
  function openNotification(item: AppNotification) {
    void markRead(item);
    const isVendor = role === "PROVIDER";
    switch (item.type) {
      case "SUBSCRIPTION":
        router.push("/subscriptions" as any);
        break;
      case "LEAD":
        if (isVendor) router.push("/leads" as any);
        break;
      case "BOOKING":
        router.push((isVendor ? "/leads?tab=accepted" : "/events") as any);
        break;
      case "REVIEW":
        if (isVendor) router.push("/provider-profile" as any);
        break;
      case "EVENT":
        if (!isVendor) router.push("/events" as any);
        break;
      default:
        break;
    }
  }

  function itemActions(item: AppNotification) {
    Alert.alert(item.title, undefined, [
      ...(!item.isRead ? [{ text: "Mark as read", onPress: () => markRead(item) }] : []),
      {
        text: "Delete",
        style: "destructive" as const,
        onPress: async () => {
          try {
            await notificationsApi.delete(item.id);
            setNotifications((prev) => prev.filter((n) => n.id !== item.id));
            if (!item.isRead) setUnreadCount((c) => Math.max(0, c - 1));
          } catch (err) {
            Alert.alert("Couldn't delete", getErrorMessage(err));
          }
        },
      },
      { text: "Cancel", style: "cancel" as const },
    ]);
  }

  async function markAllRead() {
    try {
      await notificationsApi.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, readAt: new Date().toISOString() })));
      setUnreadCount(0);
    } catch (err) {
      Alert.alert("Couldn't update", getErrorMessage(err));
    }
  }

  function clearRead() {
    Alert.alert("Clear read notifications?", "This permanently removes notifications you've already read.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear",
        style: "destructive",
        onPress: async () => {
          try {
            await notificationsApi.clearRead();
            setNotifications((prev) => prev.filter((n) => !n.isRead));
          } catch (err) {
            Alert.alert("Couldn't clear", getErrorMessage(err));
          }
        },
      },
    ]);
  }

  const hasRead = notifications.some((n) => n.isRead);

  return (
    <Screen>
      <ScreenHeader
        title="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} unread` : undefined}
        right={
          unreadCount > 0 ? (
            <Button label="Mark all read" variant="ghost" size="sm" onPress={markAllRead} />
          ) : hasRead ? (
            <Button label="Clear read" variant="ghost" size="sm" onPress={clearRead} />
          ) : undefined
        }
      />
      <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
        <Segmented
          value={filter}
          onChange={changeFilter}
          options={[
            { value: "ALL", label: "All" },
            { value: "UNREAD", label: "Unread", count: unreadCount || undefined },
          ]}
        />
      </View>

      {loading ? (
        <LoadingState />
      ) : (
        <ScreenScroll
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#D23A5F" />}
          onScroll={({ nativeEvent: e }) => {
            if (e.layoutMeasurement.height + e.contentOffset.y >= e.contentSize.height - 200) loadMore();
          }}
          scrollEventThrottle={250}
        >
          {error ? <Notice tone="error" body={error} style={{ marginBottom: 12 }} /> : null}
          {notifications.length === 0 && !error ? (
            <EmptyState
              icon="bell"
              title={filter === "UNREAD" ? "You're all caught up" : "No notifications yet"}
              body="Updates about your events, enquiries and bookings will appear here."
            />
          ) : notifications.length > 0 ? (
            <View
              style={{
                backgroundColor: "#FFFFFF",
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "#E6E3DD",
                overflow: "hidden",
              }}
            >
              {notifications.map((n, i) => (
                <NotificationRow
                  key={n.id}
                  item={n}
                  last={i === notifications.length - 1}
                  onPress={() => openNotification(n)}
                  onLongPress={() => itemActions(n)}
                />
              ))}
            </View>
          ) : null}
          {loadingMore ? <ActivityIndicator color="#D23A5F" style={{ marginTop: 16 }} /> : null}
          {notifications.length > 0 ? (
            <Text style={{ textAlign: "center", color: "#A4A1A9", fontSize: 12, marginTop: 16 }}>
              Press and hold a notification for more options
            </Text>
          ) : null}
        </ScreenScroll>
      )}
    </Screen>
  );
}
