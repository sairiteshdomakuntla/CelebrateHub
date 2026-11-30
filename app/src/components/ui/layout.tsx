/**
 * Layout primitives shared by every screen: page shell, header, sections,
 * cards, list rows and empty states. Screens compose these instead of
 * re-styling the same boxes by hand.
 */
import React from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { AppIcon, IconTile, type IconTone } from "./pro-icon";
import { Button } from "./Button";
import { Tappable } from "./Tappable";

export { Tappable };

// ─── Page shell ──────────────────────────────────────────────────────────────

export function Screen({
  children,
  edges = ["top"],
  background = "#F6F5F2",
}: {
  children: React.ReactNode;
  edges?: Edge[];
  background?: string;
}) {
  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      <StatusBar style="dark" />
      <SafeAreaView style={{ flex: 1 }} edges={edges}>
        {children}
      </SafeAreaView>
    </View>
  );
}

/** Scrollable page body with consistent gutters and keyboard handling. */
export function ScreenScroll({
  children,
  contentStyle,
  keyboard = false,
  ...rest
}: ScrollViewProps & { contentStyle?: StyleProp<ViewStyle>; keyboard?: boolean }) {
  const body = (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[{ paddingHorizontal: 20, paddingBottom: 40 }, contentStyle]}
      {...rest}
    >
      {children}
    </ScrollView>
  );
  if (!keyboard) return body;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {body}
    </KeyboardAvoidingView>
  );
}

// ─── Header ──────────────────────────────────────────────────────────────────

export function IconButton({
  icon,
  onPress,
  label,
  badge,
  variant = "plain",
}: {
  icon: string;
  onPress: () => void;
  label: string;
  badge?: number;
  variant?: "plain" | "outlined";
}) {
  return (
    <Tappable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: variant === "outlined" ? "#FFFFFF" : "transparent",
        borderWidth: variant === "outlined" ? 1 : 0,
        borderColor: "#E6E3DD",
      }}
      pressedStyle={{ backgroundColor: "#ECEAE6" }}
    >
      <AppIcon name={icon} size={20} color="#18171C" />
      {badge && badge > 0 ? (
        <View
          style={{
            position: "absolute",
            top: 4,
            right: 4,
            minWidth: 16,
            height: 16,
            borderRadius: 8,
            paddingHorizontal: 4,
            backgroundColor: "#D23A5F",
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 2,
            borderColor: "#F6F5F2",
          }}
        >
          <Text style={{ color: "#FFFFFF", fontSize: 9, fontWeight: "700" }}>
            {badge > 99 ? "99+" : badge}
          </Text>
        </View>
      ) : null}
    </Tappable>
  );
}

/**
 * Standard top bar: back button, title (optionally with a subtitle) and
 * an optional right-side slot.
 */
export function ScreenHeader({
  title,
  subtitle,
  onBack,
  showBack = true,
  right,
  large = false,
}: {
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  showBack?: boolean;
  right?: React.ReactNode;
  /** Large titles sit below the back row, iOS-style */
  large?: boolean;
}) {
  const router = useRouter();
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/(app)" as any)));

  if (large) {
    return (
      <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44, marginLeft: -10 }}>
          {showBack ? <IconButton icon="arrow-left" label="Back" onPress={back} /> : <View />}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>{right}</View>
        </View>
        {title ? (
          <Text style={{ fontSize: 28, fontWeight: "700", color: "#18171C", letterSpacing: -0.6, marginTop: 6 }}>
            {title}
          </Text>
        ) : null}
        {subtitle ? (
          <Text style={{ fontSize: 15, color: "#5F5C66", marginTop: 4, lineHeight: 21 }}>{subtitle}</Text>
        ) : null}
      </View>
    );
  }

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 10,
        minHeight: 56,
        gap: 4,
      }}
    >
      {showBack ? <IconButton icon="arrow-left" label="Back" onPress={back} /> : <View style={{ width: 10 }} />}
      <View style={{ flex: 1 }}>
        {title ? (
          <Text numberOfLines={1} style={{ fontSize: 17, fontWeight: "600", color: "#18171C", letterSpacing: -0.2 }}>
            {title}
          </Text>
        ) : null}
        {subtitle ? (
          <Text numberOfLines={1} style={{ fontSize: 13, color: "#8E8B95", marginTop: 1 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingRight: 6 }}>{right}</View>
    </View>
  );
}

// ─── Sections & cards ────────────────────────────────────────────────────────

export function SectionHeader({
  title,
  action,
  onAction,
  style,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10, marginTop: 8 },
        style,
      ]}
    >
      <Text style={{ fontSize: 17, fontWeight: "700", color: "#18171C", letterSpacing: -0.3 }}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={{ fontSize: 14, fontWeight: "600", color: "#D23A5F" }}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Card({
  children,
  style,
  padded = true,
  onPress,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  onPress?: () => void;
}) {
  const base: ViewStyle = {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6E3DD",
    padding: padded ? 16 : 0,
    overflow: "hidden",
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Tappable
      onPress={onPress}
      style={[base, style]}
      pressedStyle={{ backgroundColor: "#FAF9F7" }}
    >
      {children}
    </Tappable>
  );
}

/** Tappable settings/navigation row. Group several inside a `Card padded={false}`. */
export function ListRow({
  icon,
  tone = "neutral",
  title,
  subtitle,
  value,
  badge,
  onPress,
  destructive,
  last,
  right,
}: {
  icon?: string;
  tone?: IconTone;
  title: string;
  subtitle?: string;
  value?: string;
  badge?: string;
  onPress?: () => void;
  destructive?: boolean;
  last?: boolean;
  right?: React.ReactNode;
}) {
  return (
    <Tappable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 14,
        backgroundColor: "transparent",
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: "#EFEDE8",
      }}
      pressedStyle={{ backgroundColor: "#FAF9F7" }}
    >
      {icon ? <IconTile name={icon} tone={destructive ? "danger" : tone} size={36} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: "600", color: destructive ? "#C0354F" : "#18171C" }}>{title}</Text>
        {subtitle ? (
          <Text style={{ fontSize: 13, color: "#5F5C66", marginTop: 2, lineHeight: 18 }}>{subtitle}</Text>
        ) : null}
      </View>
      {badge ? (
        <View style={{ backgroundColor: "#D23A5F", borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 }}>
          <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "700" }}>{badge}</Text>
        </View>
      ) : null}
      {value ? <Text style={{ fontSize: 14, color: "#8E8B95" }}>{value}</Text> : null}
      {right}
      {onPress && !destructive ? <AppIcon name="chevron-right" size={18} color="#B4B1B9" /> : null}
    </Tappable>
  );
}

export function StatTile({
  label,
  value,
  icon,
  loading,
  style,
}: {
  label: string;
  value: string | number;
  icon?: string;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        { flex: 1, backgroundColor: "#FFFFFF", borderRadius: 14, borderWidth: 1, borderColor: "#E6E3DD", padding: 14 },
        style,
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {icon ? <AppIcon name={icon} size={14} color="#8E8B95" /> : null}
        <Text style={{ fontSize: 13, color: "#5F5C66" }} numberOfLines={1}>
          {label}
        </Text>
      </View>
      {loading ? (
        <View style={{ height: 30, justifyContent: "center", alignItems: "flex-start", marginTop: 6 }}>
          <View style={{ width: 36, height: 14, borderRadius: 4, backgroundColor: "#F1EFEB" }} />
        </View>
      ) : (
        <Text style={{ fontSize: 24, fontWeight: "700", color: "#18171C", marginTop: 6, letterSpacing: -0.5 }}>
          {value}
        </Text>
      )}
    </View>
  );
}

export function Avatar({ name, size = 44, tone = "brand" }: { name?: string | null; size?: number; tone?: "brand" | "neutral" }) {
  const initials =
    (name ?? "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "U";
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: tone === "brand" ? "#FBE9EE" : "#F1EFEB",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ fontSize: size * 0.38, fontWeight: "700", color: tone === "brand" ? "#B42E4F" : "#5F5C66" }}>
        {initials}
      </Text>
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: string;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 40, paddingHorizontal: 24 }}>
      <IconTile name={icon} tone="neutral" size={56} />
      <Text style={{ fontSize: 17, fontWeight: "700", color: "#18171C", marginTop: 16, textAlign: "center" }}>
        {title}
      </Text>
      {body ? (
        <Text style={{ fontSize: 14, color: "#5F5C66", marginTop: 6, textAlign: "center", lineHeight: 20, maxWidth: 300 }}>
          {body}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} style={{ marginTop: 18 }} size="md" />
      ) : null}
    </View>
  );
}

export function LoadingState({ label }: { label?: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 48 }}>
      <ActivityIndicator color="#D23A5F" />
      {label ? <Text style={{ marginTop: 10, color: "#8E8B95", fontSize: 14 }}>{label}</Text> : null}
    </View>
  );
}

export function Divider({ label, style }: { label?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", marginVertical: 20 }, style]}>
      <View style={{ flex: 1, height: 1, backgroundColor: "#E6E3DD" }} />
      {label ? (
        <Text style={{ marginHorizontal: 12, color: "#8E8B95", fontSize: 13 }}>{label}</Text>
      ) : null}
      <View style={{ flex: 1, height: 1, backgroundColor: "#E6E3DD" }} />
    </View>
  );
}

/** Inline notice for info / warnings / errors inside a page. */
export function Notice({
  tone = "info",
  title,
  body,
  icon,
  style,
}: {
  tone?: "info" | "warning" | "success" | "error" | "neutral";
  title?: string;
  body: string;
  icon?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const t = {
    info: { bg: "#EAF0FC", fg: "#2D5BBF", icon: "info" },
    warning: { bg: "#FDF3DE", fg: "#8F5D00", icon: "alert-triangle" },
    success: { bg: "#E6F4EC", fg: "#1E7F55", icon: "check-circle" },
    error: { bg: "#FCEBEE", fg: "#C0354F", icon: "alert-circle" },
    neutral: { bg: "#F1EFEB", fg: "#5F5C66", icon: "info" },
  }[tone];
  return (
    <View style={[{ flexDirection: "row", gap: 10, backgroundColor: t.bg, borderRadius: 12, padding: 14 }, style]}>
      <AppIcon name={icon ?? t.icon} size={17} color={t.fg} />
      <View style={{ flex: 1 }}>
        {title ? <Text style={{ fontSize: 14, fontWeight: "600", color: "#18171C", marginBottom: 2 }}>{title}</Text> : null}
        <Text style={{ fontSize: 13, color: "#3F3D45", lineHeight: 19 }}>{body}</Text>
      </View>
    </View>
  );
}

/** Horizontal segmented control (tabs / filters). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        { flexDirection: "row", backgroundColor: "#ECEAE6", borderRadius: 12, padding: 3 },
        style,
      ]}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={{
              flex: 1,
              paddingVertical: 9,
              borderRadius: 10,
              alignItems: "center",
              backgroundColor: active ? "#FFFFFF" : "transparent",
              shadowColor: "#18171C",
              shadowOpacity: active ? 0.06 : 0,
              shadowRadius: 3,
              shadowOffset: { width: 0, height: 1 },
              elevation: active ? 1 : 0,
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: active ? "600" : "500", color: active ? "#18171C" : "#5F5C66" }}>
              {o.label}
              {o.count != null ? ` ${o.count}` : ""}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Pill-shaped selectable chip (filters, categories). */
export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: string;
}) {
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 14,
        height: 38,
        borderRadius: 19,
        borderWidth: 1,
        borderColor: selected ? "#18171C" : "#D6D2CA",
        backgroundColor: selected ? "#18171C" : "#FFFFFF",
      }}
      pressedStyle={!selected ? { backgroundColor: "#F1EFEB" } : undefined}
    >
      {icon ? <AppIcon name={icon} size={14} color={selected ? "#FFFFFF" : "#5F5C66"} /> : null}
      <Text style={{ fontSize: 14, fontWeight: "500", color: selected ? "#FFFFFF" : "#18171C" }}>{label}</Text>
    </Tappable>
  );
}
