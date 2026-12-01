import React, { useEffect, useState, useCallback, useMemo } from "react";
import { View, Text, Pressable, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import {
  Screen,
  ScreenScroll,
  IconButton,
  Avatar,
  StatTile,
  SectionHeader,
  Card,
  ListRow,
  Notice,
  LoadingState,
  Tappable,
} from "@/components/ui/layout";
import { Button } from "@/components/ui/Button";
import { AppIcon } from "@/components/ui/pro-icon";
import { EventCard } from "@/components/events/EventCard";
import { useAuthStore } from "@/store/auth.store";
import { authApi, adminApi, type AuthUser, type AdminDashboardStats } from "@/lib/auth.api";
import { leadsApi } from "@/lib/leads.api";
import { eventsApi, type Event } from "@/lib/events.api";
import { notificationsApi } from "@/lib/notifications.api";

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function formatCount(n: number | null | undefined) {
  if (n == null) return "–";
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

// ─── Customer ────────────────────────────────────────────────────────────────

function CustomerHome({ events, loading }: { events: Event[] | null; loading: boolean }) {
  const router = useRouter();

  const upcoming = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return (events ?? [])
      .filter((e) => new Date(e.eventDate) >= today && e.status !== "CANCELLED" && e.status !== "COMPLETED")
      .sort((a, b) => +new Date(a.eventDate) - +new Date(b.eventDate));
  }, [events]);

  const bookings = (events ?? []).reduce((n, e) => n + e.services.filter((s) => s.lead?.booking).length, 0);
  const guests = (events ?? []).reduce((n, e) => n + (e._count?.guests ?? 0), 0);

  return (
    <>
      {/* Primary action */}
      <View style={{ backgroundColor: "#18171C", borderRadius: 20, padding: 20, marginBottom: 20 }}>
        <Text style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "700", letterSpacing: -0.4 }}>
          What are you celebrating?
        </Text>
        <Text style={{ color: "#C9C6CF", fontSize: 14, lineHeight: 20, marginTop: 6, marginBottom: 16 }}>
          Share a few details and get quotes from caterers, decorators, photographers and more near you.
        </Text>
        <Button
          label="Plan an event"
          icon="plus"
          onPress={() => router.push("/events/create" as any)}
          style={{ alignSelf: "flex-start" }}
        />
      </View>

      <View style={{ flexDirection: "row", gap: 10, marginBottom: 8 }}>
        <StatTile label="Events" value={formatCount(events?.length)} loading={loading && !events} />
        <StatTile label="Booked" value={formatCount(events ? bookings : null)} loading={loading && !events} />
        <StatTile label="Guests" value={formatCount(events ? guests : null)} loading={loading && !events} />
      </View>

      <SectionHeader
        title="Upcoming"
        action={events && events.length > 0 ? "See all" : undefined}
        onAction={() => router.push("/events" as any)}
        style={{ marginTop: 20 }}
      />
      {loading && !events ? (
        <LoadingState />
      ) : upcoming.length === 0 ? (
        <Card>
          <Text style={{ fontSize: 15, fontWeight: "600", color: "#18171C" }}>Nothing planned yet</Text>
          <Text style={{ fontSize: 14, color: "#5F5C66", marginTop: 4, lineHeight: 20 }}>
            Your upcoming events will show here with vendor and guest updates.
          </Text>
        </Card>
      ) : (
        upcoming.slice(0, 3).map((e) => (
          <EventCard key={e.id} event={e} onPress={() => router.push(`/events/${e.id}` as any)} />
        ))
      )}

      <SectionHeader title="Explore" style={{ marginTop: 20 }} />
      <Card padded={false}>
        <ListRow
          icon="gift"
          tone="brand"
          title="Gift registry"
          subtitle="Wishlists and group gifts for your event"
          onPress={() => router.push("/events" as any)}
        />
        <ListRow
          icon="send"
          tone="info"
          title="Invite guests"
          subtitle="Send invitations on WhatsApp, SMS or email"
          onPress={() => router.push("/events" as any)}
        />
        <ListRow
          icon="award"
          tone="accent"
          title="Celebrate Club"
          subtitle="Membership with priority support and more"
          onPress={() => router.push("/subscriptions" as any)}
        />
        <ListRow
          icon="briefcase"
          tone="neutral"
          title="List your business"
          subtitle="Offer your services to customers on CelebrateHub"
          onPress={() => router.push("/onboarding?start=provider" as any)}
          last
        />
      </Card>
    </>
  );
}

// ─── Provider ────────────────────────────────────────────────────────────────

function ProviderHome({
  user,
  leadStats,
}: {
  user: AuthUser | null;
  leadStats: { availableCount: number; acceptedCount: number; hasLocation?: boolean } | null;
}) {
  const router = useRouter();
  const p = user?.provider;
  const status = p?.verificationStatus;
  const newLeads = leadStats?.availableCount ?? 0;

  return (
    <>
      {status === "PENDING" ? (
        <Notice
          tone="warning"
          title="Your business is in review"
          body="You'll start receiving enquiries once we verify your business, usually within 1–2 working days. Complete your profile to get approved faster."
          style={{ marginBottom: 16 }}
        />
      ) : status === "REJECTED" || status === "SUSPENDED" ? (
        <Notice
          tone="error"
          title={status === "REJECTED" ? "Verification unsuccessful" : "Account suspended"}
          body="You won't receive new enquiries right now. Update your business profile or contact support."
          style={{ marginBottom: 16 }}
        />
      ) : null}

      {leadStats?.hasLocation === false ? (
        <Tappable onPress={() => router.push("/provider-profile" as any)} style={{ marginBottom: 16 }}>
          <Notice
            tone="warning"
            title="Pin your business location"
            body="We match you with events inside your travel radius. Open your business profile and set your location on the map to receive enquiries."
          />
        </Tappable>
      ) : null}

      <Tappable
        onPress={() => router.push("/leads" as any)}
        style={{
          backgroundColor: "#18171C",
          borderRadius: 20,
          padding: 20,
          marginBottom: 20,
        }}
        pressedStyle={{ backgroundColor: "#000000" }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ color: "#C9C6CF", fontSize: 14, fontWeight: "500" }}>New enquiries</Text>
          <AppIcon name="arrow-right" size={18} color="#FFFFFF" />
        </View>
        <Text style={{ color: "#FFFFFF", fontSize: 40, fontWeight: "700", letterSpacing: -1, marginTop: 4 }}>
          {leadStats ? newLeads : "–"}
        </Text>
        <Text style={{ color: "#C9C6CF", fontSize: 14, marginTop: 2 }}>
          {newLeads > 0
            ? "Respond quickly. Customers usually book the first vendors who reply."
            : "We'll notify you as soon as a customer near you needs your services."}
        </Text>
      </Tappable>

      <View style={{ flexDirection: "row", gap: 10 }}>
        <StatTile label="Bookings" value={leadStats ? leadStats.acceptedCount : "–"} />
        <StatTile
          label={p?.ratingCount ? `Rating (${p.ratingCount})` : "Rating"}
          value={p?.ratingCount ? Number(p.ratingAvg).toFixed(1) : "–"}
          icon="star"
        />
      </View>

      <SectionHeader title="Manage" style={{ marginTop: 24 }} />
      <Card padded={false}>
        <ListRow
          icon="inbox"
          tone="brand"
          title="Enquiries"
          subtitle="New requests from customers"
          badge={newLeads > 0 ? String(newLeads) : undefined}
          onPress={() => router.push("/leads" as any)}
        />
        <ListRow
          icon="calendar"
          tone="success"
          title="Bookings"
          subtitle="Confirmed jobs and customer contacts"
          onPress={() => router.push("/leads?tab=accepted" as any)}
        />
        <ListRow
          icon="briefcase"
          tone="neutral"
          title="Business profile"
          subtitle="Services, pricing, photos and service area"
          onPress={() => router.push("/provider-profile" as any)}
        />
        <ListRow
          icon="credit-card"
          tone="accent"
          title="Plan & billing"
          subtitle="Upgrade for more enquiries and a verified badge"
          onPress={() => router.push("/subscriptions" as any)}
          last
        />
      </Card>
    </>
  );
}

// ─── Admin ───────────────────────────────────────────────────────────────────

function AdminHome({ stats, loading }: { stats: AdminDashboardStats | null; loading: boolean }) {
  const router = useRouter();
  const pending = stats?.pendingVerifications ?? 0;

  return (
    <>
      {pending > 0 ? (
        <Tappable
          onPress={() => router.push("/admin-providers" as any)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            backgroundColor: "#FDF3DE",
            borderRadius: 14,
            padding: 14,
            marginBottom: 16,
          }}
          pressedStyle={{ backgroundColor: "#FBEFD2" }}
        >
          <AppIcon name="alert-circle" size={18} color="#8F5D00" />
          <Text style={{ flex: 1, fontSize: 14, color: "#18171C" }}>
            <Text style={{ fontWeight: "700" }}>{pending} {pending === 1 ? "business is" : "businesses are"}</Text>{" "}
            waiting for verification
          </Text>
          <AppIcon name="chevron-right" size={18} color="#8F5D00" />
        </Tappable>
      ) : null}

      <View style={{ flexDirection: "row", gap: 10, marginBottom: 10 }}>
        <StatTile label="Users" value={formatCount(stats?.totalUsers)} loading={loading && !stats} />
        <StatTile label="Vendors" value={formatCount(stats?.providersCount)} loading={loading && !stats} />
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <StatTile label="Events" value={formatCount(stats?.totalEvents)} loading={loading && !stats} />
        <StatTile label="Bookings" value={formatCount(stats?.totalBookings)} loading={loading && !stats} />
      </View>

      <SectionHeader title="Administration" style={{ marginTop: 24 }} />
      <Card padded={false}>
        <ListRow
          icon="users"
          tone="info"
          title="Users"
          subtitle="Search, create and suspend accounts"
          onPress={() => router.push("/admin-users" as any)}
        />
        <ListRow
          icon="shield"
          tone="success"
          title="Vendor verification"
          subtitle="Review and approve new businesses"
          badge={pending > 0 ? String(pending) : undefined}
          onPress={() => router.push("/admin-providers" as any)}
        />
        <ListRow
          icon="grid"
          tone="neutral"
          title="Categories"
          subtitle="Service categories and event types"
          onPress={() => router.push("/admin-categories" as any)}
        />
        <ListRow
          icon="credit-card"
          tone="accent"
          title="Plans & pricing"
          subtitle="Subscription tiers for customers and vendors"
          onPress={() => router.push("/admin-plans" as any)}
          last
        />
      </Card>
    </>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function HomeScreen() {
  const router = useRouter();
  const storeUser = useAuthStore((s) => s.user);
  const [profile, setProfile] = useState<AuthUser | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  // Without a cached profile (fresh install) we wait for /me rather than
  // flashing the wrong role's dashboard.
  const [resolving, setResolving] = useState(!storeUser);

  const [adminStats, setAdminStats] = useState<AdminDashboardStats | null>(null);
  const [leadStats, setLeadStats] = useState<{ availableCount: number; acceptedCount: number } | null>(null);
  const [events, setEvents] = useState<Event[] | null>(null);
  const [unread, setUnread] = useState(0);

  const user = profile ?? storeUser;
  const role = user?.role ?? "CUSTOMER";

  const loadData = useCallback(async () => {
    try {
      const me = await authApi.getMe();
      setProfile(me);
      useAuthStore.getState().setUser(me);

      const tasks: Promise<unknown>[] = [
        notificationsApi.getUnreadCount().then(setUnread).catch(() => {}),
      ];
      if (me.role === "ADMIN") tasks.push(adminApi.getStats().then(setAdminStats).catch(() => {}));
      if (me.role === "PROVIDER") tasks.push(leadsApi.getStats().then(setLeadStats).catch(() => {}));
      if (me.role === "CUSTOMER") tasks.push(eventsApi.list().then(setEvents).catch(() => {}));
      await Promise.all(tasks);
    } catch {
      // Offline: keep showing the cached profile.
    } finally {
      setResolving(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(loadData, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  if (resolving && !user) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }

  const subtitle =
    role === "ADMIN" ? "Admin" : role === "PROVIDER" ? user?.provider?.businessName ?? "Your business" : null;

  return (
    <Screen>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 20,
          paddingTop: 8,
          paddingBottom: 16,
          gap: 12,
        }}
      >
        <Pressable
          onPress={() => router.push("/profile" as any)}
          style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}
          accessibilityRole="button"
          accessibilityLabel="Open profile"
        >
          <Avatar name={user?.name} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, color: "#8E8B95" }} numberOfLines={1}>
              {subtitle ?? getGreeting()}
            </Text>
            <Text
              style={{ fontSize: 20, fontWeight: "700", color: "#18171C", letterSpacing: -0.4 }}
              numberOfLines={1}
            >
              {subtitle ? `${getGreeting()}, ${user?.name?.split(" ")[0] ?? ""}` : user?.name?.split(" ")[0] ?? "Welcome"}
            </Text>
          </View>
        </Pressable>
        <IconButton
          icon="bell"
          label="Notifications"
          badge={unread}
          variant="outlined"
          onPress={() => router.push("/notifications" as any)}
        />
      </View>

      <ScreenScroll
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#D23A5F" />}
      >
        {role === "ADMIN" ? (
          <AdminHome stats={adminStats} loading={loading} />
        ) : role === "PROVIDER" ? (
          <ProviderHome user={user} leadStats={leadStats} />
        ) : (
          <CustomerHome events={events} loading={loading} />
        )}

        <Card padded={false} style={{ marginTop: 12 }}>
          <ListRow
            icon="settings"
            title="Account & settings"
            subtitle={user?.email ?? user?.phone ?? undefined}
            onPress={() => router.push("/profile" as any)}
            last
          />
        </Card>
      </ScreenScroll>
    </Screen>
  );
}
