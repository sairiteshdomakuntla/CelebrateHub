import React, { useState } from "react";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";

/**
 * Pressable wrapper that keeps `style` as a static array instead of a
 * `({ pressed }) => ...` callback. NativeWind v4's JSX transform on RN 0.88
 * drops layout and visual styles returned from function `style` props.
 */
export function Tappable({
  style,
  pressedStyle,
  onPressIn,
  onPressOut,
  disabled,
  ...rest
}: Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle>;
  pressedStyle?: StyleProp<ViewStyle>;
}) {
  const [pressed, setPressed] = useState(false);

  return (
    <Pressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        setPressed(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        onPressOut?.(e);
      }}
      style={[style, pressed && !disabled && pressedStyle]}
    />
  );
}
