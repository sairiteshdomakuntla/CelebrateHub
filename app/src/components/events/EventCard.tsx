import React from "react";
import { View, Text, Pressable } from "react-native";
import { Tappable } from "@/components/ui/Tappable";
import { AppIcon } from "@/components/ui/pro-icon";
import { StatusTag, type StatusType } from "@/components/ui/StatusTag";
import { eventThemes } from "@/theme";
import { EVENT_TYPE_META, type Event, type EventStatus } from "@/lib/events.api";

export const EVENT_STATUS_TAG: Record<EventStatus, { label: string; status: StatusType }> = {
  DRAFT: { label: "Draft", status: "neutral" },
  PUBLISHED: { label: "Finding vendors", status: "info" },
  IN_PROGRESS: { label: "In progress", status: "warning" },
  COMPLETED: { label: "Completed", status: "success" },
  CANCELLED: { label: "Cancelled", status: "error" },
};

export function formatEventDate(iso: string, opts?: { weekday?: boolean }) {
  return new Date(iso).toLocaleDateString("en-IN", {
    weekday: opts?.weekday ? "short" : undefined,
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function daysUntil(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  d.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86_400_000);
}

export function relativeDay(iso: string): string | null {
  const n = daysUntil(iso);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n > 1 && n <= 30) return `In ${n} days`;
  return null;
}

/** Calendar-style date block tinted with the event type colour. */
export function DateBlock({ iso, type, size = 52 }: { iso: string; type: Event["type"]; size?: number }) {
  const theme = eventThemes[type] ?? eventThemes.OTHER;
  const d = new Date(iso);
  return (
    <View
      style={{
        width: size,
        height: size + 4,
        borderRadius: 12,
        backgroundColor: theme.soft,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ fontSize: 11, fontWeight: "700", color: theme.accent, textTransform: "uppercase", letterSpacing: 0.4 }}>
        {d.toLocaleDateString("en-IN", { month: "short" })}
      </Text>
      <Text style={{ fontSize: size * 0.4, fontWeight: "700", color: "#18171C", marginTop: -1, letterSpacing: -0.5 }}>
        {d.getDate()}
      </Text>
    </View>
  );
}

export function EventCard({
  event,
  onPress,
  onMore,
}: {
  event: Event;
  onPress: () => void;
  onMore?: () => void;
}) {
  const meta = EVENT_TYPE_META[event.type] ?? EVENT_TYPE_META.OTHER;
  const tag = EVENT_STATUS_TAG[event.status] ?? EVENT_STATUS_TAG.DRAFT;
  const when = relativeDay(event.eventDate);
  const booked = event.services.filter((s) => s.lead?.booking).length;

  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      style={{
        backgroundColor: "#FFFFFF",
        borderRadius: 16,
        borderWidth: 1,
        borderColor: "#E6E3DD",
        padding: 14,
        marginBottom: 12,
      }}
      pressedStyle={{ backgroundColor: "#FAF9F7" }}
    >
      <View style={{ flexDirection: "row", gap: 14 }}>
        <DateBlock iso={event.eventDate} type={event.type} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
            <Text style={{ flex: 1, fontSize: 16, fontWeight: "600", color: "#18171C" }} numberOfLines={1}>
              {event.title || `${meta.label} celebration`}
            </Text>
            {onMore ? (
              <Pressable onPress={onMore} hitSlop={10} accessibilityLabel="More options">
                <AppIcon name="more-horizontal" size={18} color="#8E8B95" />
              </Pressable>
            ) : null}
          </View>
          <Text style={{ fontSize: 13, color: "#5F5C66", marginTop: 2 }} numberOfLines={1}>
            {meta.label}
            {event.startTime ? ` · ${event.startTime}` : ""}
            {when ? ` · ${when}` : ""}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}>
            <AppIcon name="map-pin" size={12} color="#8E8B95" />
            <Text style={{ fontSize: 13, color: "#8E8B95", flex: 1 }} numberOfLines={1}>
              {event.location}
            </Text>
          </View>
        </View>
      </View>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 14,
          marginTop: 12,
          paddingTop: 12,
          borderTopWidth: 1,
          borderTopColor: "#EFEDE8",
        }}
      >
        <StatusTag label={tag.label} status={tag.status} />
        <View style={{ flex: 1 }} />
        {event.services.length > 0 ? (
          <Text style={{ fontSize: 13, color: "#5F5C66" }}>
            {booked}/{event.services.length} booked
          </Text>
        ) : null}
        {event._count?.guests ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <AppIcon name="users" size={13} color="#5F5C66" />
            <Text style={{ fontSize: 13, color: "#5F5C66" }}>{event._count.guests}</Text>
          </View>
        ) : null}
      </View>
    </Tappable>
  );
}
