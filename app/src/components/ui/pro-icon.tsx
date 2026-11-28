import React from "react";
import { View, Text, ViewStyle, StyleProp } from "react-native";
import { Feather } from "@expo/vector-icons";

export type AppIconName = React.ComponentProps<typeof Feather>["name"];

const ICON_FALLBACKS: Record<string, AppIconName> = {
  car: "truck",
  utensils: "coffee",
  sparkles: "star",
  brush: "edit-3",
  cake: "gift",
  "indian-rupee": "dollar-sign",
  rupee: "dollar-sign",
  currency: "dollar-sign",
  party: "gift",
  celebration: "gift",
  ring: "heart",
  wallet: "credit-card",
  laptop: "monitor",
};

export function resolveIconName(name: string): AppIconName {
  if (!name) return "circle";
  const lower = name.toLowerCase().trim();
  if (ICON_FALLBACKS[lower]) {
    return ICON_FALLBACKS[lower];
  }
  return (name as AppIconName) || "circle";
}

/**
 * App-wide icon component backed by bundled vector fonts.
 * Renders identically on Android, iOS and web — no native symbol
 * dependencies, no emojis.
 */
export function AppIcon({
  name,
  size = 18,
  color = "#18171C",
  style,
}: {
  name: string;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const iconName = resolveIconName(name);
  return (
    <View
      style={[
        {
          width: size + 4,
          height: size + 4,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <Feather name={iconName} size={size} color={color} />
    </View>
  );
}

export type IconTone =
  | "neutral"
  | "dark"
  | "brand"
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "info";

const TILE_TONES: Record<IconTone, { bg: string; icon: string }> = {
  neutral: { bg: "#F1EFEB", icon: "#5F5C66" },
  dark: { bg: "#18171C", icon: "#FFFFFF" },
  brand: { bg: "#FBE9EE", icon: "#D23A5F" },
  accent: { bg: "#FDF3DE", icon: "#A86E00" },
  success: { bg: "#E6F4EC", icon: "#1E7F55" },
  warning: { bg: "#FDF3DE", icon: "#8F5D00" },
  danger: { bg: "#FCEBEE", icon: "#C0354F" },
  info: { bg: "#EAF0FC", icon: "#2D5BBF" },
};

/** Small rounded tile used behind icons in list rows and cards. */
export function IconTile({
  name,
  tone = "neutral",
  size = 40,
}: {
  name: string;
  tone?: IconTone;
  size?: number;
}) {
  const t = TILE_TONES[tone] ?? TILE_TONES.neutral;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        backgroundColor: t.bg,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Feather name={resolveIconName(name)} size={Math.round(size * 0.45)} color={t.icon} />
    </View>
  );
}

/**
 * Brand mark, drawn in code so it stays crisp at any size:
 * an open "C" ring with a marigold confetti dot in the opening.
 */
export function BrandMark({ size = 48 }: { size?: number }) {
  const ring = size * 0.48;
  const stroke = Math.max(2, ring * 0.22);
  const dot = stroke * 1.2;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        backgroundColor: "#D23A5F",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View style={{ width: ring, height: ring, marginLeft: -size * 0.04 }}>
        <View
          style={{
            width: ring,
            height: ring,
            borderRadius: ring / 2,
            borderWidth: stroke,
            borderColor: "#FFFFFF",
            borderRightColor: "transparent",
          }}
        />
        <View
          style={{
            position: "absolute",
            right: -dot * 0.2,
            top: ring / 2 - dot / 2,
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: "#E9A23B",
          }}
        />
      </View>
    </View>
  );
}

/** Brand mark + wordmark lockup. */
export function BrandLockup({ size = 32 }: { size?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <BrandMark size={size} />
      <Text
        style={{
          fontSize: Math.round(size * 0.56),
          fontWeight: "800",
          color: "#18171C",
          letterSpacing: -0.4,
        }}
      >
        CelebrateHub
      </Text>
    </View>
  );
}
