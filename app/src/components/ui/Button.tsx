import React from "react";
import { Text, ActivityIndicator, View, StyleProp, ViewStyle } from "react-native";
import { AppIcon } from "./pro-icon";
import { Tappable } from "./Tappable";

export type ButtonVariant = "primary" | "secondary" | "ink" | "soft" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: Size;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  /** Feather icon name, or a custom node */
  icon?: React.ReactNode | string;
  iconRight?: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

const V: Record<ButtonVariant, { bg: string; pressed: string; fg: string; border?: string }> = {
  primary: { bg: "#D23A5F", pressed: "#B42E4F", fg: "#FFFFFF" },
  ink: { bg: "#18171C", pressed: "#000000", fg: "#FFFFFF" },
  secondary: { bg: "#FFFFFF", pressed: "#F1EFEB", fg: "#18171C", border: "#D6D2CA" },
  soft: { bg: "#FBE9EE", pressed: "#F6D9E1", fg: "#B42E4F" },
  ghost: { bg: "transparent", pressed: "#F1EFEB", fg: "#18171C" },
  danger: { bg: "#FFFFFF", pressed: "#FCEBEE", fg: "#C0354F", border: "#F5C6D0" },
};

const S: Record<Size, { h: number; px: number; font: number; icon: number; radius: number }> = {
  sm: { h: 38, px: 14, font: 14, icon: 15, radius: 10 },
  md: { h: 48, px: 18, font: 15, icon: 17, radius: 12 },
  lg: { h: 54, px: 20, font: 16, icon: 18, radius: 14 },
};

export function Button({
  label,
  onPress,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  fullWidth = false,
  icon,
  iconRight,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const v = V[variant];
  const s = S[size];
  const isDisabled = disabled || loading;
  const solid = variant === "primary" || variant === "ink";
  const fg = isDisabled && solid ? "#A4A1A9" : v.fg;

  return (
    <Tappable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        {
          height: s.h,
          paddingHorizontal: s.px,
          borderRadius: s.radius,
          backgroundColor: isDisabled && solid ? "#ECEAE6" : v.bg,
          borderWidth: v.border ? 1 : 0,
          borderColor: v.border,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          alignSelf: fullWidth ? "stretch" : "auto",
          opacity: isDisabled && !solid ? 0.5 : 1,
        },
        style,
      ]}
      pressedStyle={!isDisabled ? { backgroundColor: v.pressed } : undefined}
    >
      {loading ? (
        <ActivityIndicator size="small" color={solid ? "#8E8B95" : v.fg} />
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {typeof icon === "string" ? <AppIcon name={icon} size={s.icon} color={fg} /> : icon}
          <Text
            style={{ color: fg, fontSize: s.font, fontWeight: "600", letterSpacing: -0.1 }}
            numberOfLines={1}
          >
            {label}
          </Text>
          {iconRight ? <AppIcon name={iconRight} size={s.icon} color={fg} /> : null}
        </View>
      )}
    </Tappable>
  );
}
