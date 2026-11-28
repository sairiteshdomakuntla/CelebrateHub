import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Text, RefreshControl, Alert } from "react-native";
import { useRouter } from "expo-router";
import {
  Screen,
  ScreenHeader,
  ScreenScroll,
  EmptyState,
  LoadingState,
  Segmented,
  Notice,
} from "@/components/ui/layout";
import { Button } from "@/components/ui/Button";
import { EventCard } from "@/components/events/EventCard";
import { eventsApi, type Event, EVENT_TYPE_META } from "@/lib/events.api";
import { getErrorMessage } from "@/lib/errors";

type Filter = "upcoming" | "past";

export default function EventsScreen() {
  const router = useRouter();
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("upcoming");

  const load = useCallback(async () => {
    try {
      const data = await eventsApi.list();
      setEvents(data);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't load your events."));
    }
  }, []);

  useEffect(() => {
    eventsApi
      .list()
      .then((data) => {
        setEvents(data);
        setError(null);
      })
      .catch((err) => setError(getErrorMessage(err, "Couldn't load your events.")))
      .finally(() => setLoading(false));
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const { upcoming, past } = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const up: Event[] = [];
    const pa: Event[] = [];
    for (const e of events) {
      const isPast =
        new Date(e.eventDate) < startOfToday || e.status === "COMPLETED" || e.status === "CANCELLED";
      (isPast ? pa : up).push(e);
    }
    up.sort((a, b) => +new Date(a.eventDate) - +new Date(b.eventDate));
    pa.sort((a, b) => +new Date(b.eventDate) - +new Date(a.eventDate));
    return { upcoming: up, past: pa };
  }, [events]);

  const shown = filter === "upcoming" ? upcoming : past;

  function openActions(event: Event) {
    const name = event.title || EVENT_TYPE_META[event.type].label;
    Alert.alert(name, undefined, [
      { text: "Open", onPress: () => router.push(`/events/${event.id}` as any) },
      { text: "Gift registry", onPress: () => router.push(`/events/gift-circle?eventId=${event.id}` as any) },
      {
        text: "Delete event",
        style: "destructive",
        onPress: () =>
          Alert.alert("Delete this event?", `"${name}" and its guest list will be permanently removed.`, [
            { text: "Cancel", style: "cancel" },
            {
              text: "Delete",
              style: "destructive",
              onPress: async () => {
                try {
                  await eventsApi.delete(event.id);
                  setEvents((prev) => prev.filter((e) => e.id !== event.id));
                } catch (err) {
                  Alert.alert("Couldn't delete event", getErrorMessage(err));
                }
              },
            },
          ]),
      },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  return (
    <Screen>
      <ScreenHeader
        large
        title="My events"
        right={
          events.length > 0 ? (
            <Button label="New event" icon="plus" size="sm" onPress={() => router.push("/events/create" as any)} />
          ) : undefined
        }
      />

      {loading ? (
        <LoadingState />
      ) : (
        <ScreenScroll
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#D23A5F" />}
        >
          {error ? <Notice tone="error" body={error} style={{ marginBottom: 16 }} /> : null}

          {events.length === 0 && !error ? (
            <EmptyState
              icon="calendar"
              title="No events yet"
              body="Tell us what you're celebrating and we'll connect you with vendors who can make it happen."
              actionLabel="Plan an event"
              onAction={() => router.push("/events/create" as any)}
            />
          ) : events.length > 0 ? (
            <>
              <Segmented
                value={filter}
                onChange={setFilter}
                options={[
                  { value: "upcoming", label: "Upcoming", count: upcoming.length },
                  { value: "past", label: "Past", count: past.length },
                ]}
                style={{ marginBottom: 16 }}
              />
              {shown.length === 0 ? (
                <Text style={{ textAlign: "center", color: "#8E8B95", fontSize: 14, paddingVertical: 32 }}>
                  {filter === "upcoming" ? "No upcoming events." : "No past events yet."}
                </Text>
              ) : (
                shown.map((event) => (
                  <EventCard
                    key={event.id}
                    event={event}
                    onPress={() => router.push(`/events/${event.id}` as any)}
                    onMore={() => openActions(event)}
                  />
                ))
              )}
            </>
          ) : null}
        </ScreenScroll>
      )}
    </Screen>
  );
}
