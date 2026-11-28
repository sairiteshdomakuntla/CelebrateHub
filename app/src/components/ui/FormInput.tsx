import React, { useRef, useCallback, forwardRef } from "react";
import {
  View,
  Text,
  TextInput as RNTextInput,
  Pressable,
  TextInputProps,
  ViewStyle,
  Animated,
} from "react-native";
import { AppIcon } from "./pro-icon";

interface FormInputProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
  isPassword?: boolean;
  containerStyle?: ViewStyle;
  leftIcon?: React.ReactNode | string;
  rightAction?: React.ReactNode;
  /** Shown after the label, e.g. "Optional" */
  labelNote?: string;
}

export type FormInputRef = React.ComponentRef<typeof RNTextInput>;

export const FormInput = forwardRef<FormInputRef, FormInputProps>(function FormInput(
  {
    label,
    error,
    hint,
    isPassword = false,
    containerStyle,
    leftIcon,
    rightAction,
    labelNote,
    onFocus,
    onBlur,
    multiline,
    ...inputProps
  },
  ref
) {
  const [visible, setVisible] = React.useState(false);

  /**
   * Focus styling is driven by an Animated.Value rather than state.
   * A state change re-renders the container during the keyboard opening
   * animation, which on iOS can dismiss the keyboard immediately.
   */
  const focusAnim = useRef(new Animated.Value(0)).current;

  const handleFocus = useCallback(
    (e: any) => {
      Animated.timing(focusAnim, { toValue: 1, duration: 120, useNativeDriver: false }).start();
      onFocus?.(e);
    },
    [onFocus, focusAnim]
  );

  const handleBlur = useCallback(
    (e: any) => {
      Animated.timing(focusAnim, { toValue: 0, duration: 120, useNativeDriver: false }).start();
      onBlur?.(e);
    },
    [onBlur, focusAnim]
  );

  const borderColor = error
    ? "#C0354F"
    : focusAnim.interpolate({ inputRange: [0, 1], outputRange: ["#D6D2CA", "#18171C"] });

  return (
    <View style={[{ marginBottom: 16 }, containerStyle]}>
      {label || rightAction ? (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 6,
          }}
        >
          <Text style={{ color: "#18171C", fontSize: 14, fontWeight: "600" }}>
            {label}
            {labelNote ? (
              <Text style={{ color: "#8E8B95", fontWeight: "400" }}>{`  ${labelNote}`}</Text>
            ) : null}
          </Text>
          {rightAction}
        </View>
      ) : null}

      <Animated.View
        style={{
          flexDirection: "row",
          alignItems: multiline ? "flex-start" : "center",
          backgroundColor: "#FFFFFF",
          borderRadius: 12,
          borderWidth: 1,
          borderColor: borderColor as any,
          minHeight: 52,
        }}
      >
        {leftIcon ? (
          <View style={{ paddingLeft: 14, paddingTop: multiline ? 14 : 0, justifyContent: "center" }}>
            {typeof leftIcon === "string" ? (
              <AppIcon name={leftIcon} size={17} color="#8E8B95" />
            ) : (
              leftIcon
            )}
          </View>
        ) : null}

        <RNTextInput
          ref={ref}
          style={{
            flex: 1,
            color: "#18171C",
            fontSize: 16,
            paddingVertical: 14,
            paddingLeft: leftIcon ? 8 : 14,
            paddingRight: isPassword ? 0 : 14,
            minHeight: multiline ? 96 : undefined,
            textAlignVertical: multiline ? "top" : "center",
          }}
          placeholderTextColor="#A4A1A9"
          selectionColor="#D23A5F"
          secureTextEntry={isPassword && !visible}
          onFocus={handleFocus}
          onBlur={handleBlur}
          autoCapitalize="none"
          multiline={multiline}
          {...inputProps}
        />

        {isPassword ? (
          <Pressable
            onPress={() => setVisible((v) => !v)}
            style={{ paddingHorizontal: 14, paddingVertical: 14 }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={visible ? "Hide password" : "Show password"}
          >
            <AppIcon name={visible ? "eye-off" : "eye"} size={18} color="#5F5C66" />
          </Pressable>
        ) : null}
      </Animated.View>

      {error ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 }}>
          <AppIcon name="alert-circle" size={13} color="#C0354F" />
          <Text style={{ color: "#C0354F", fontSize: 13, flex: 1 }}>{error}</Text>
        </View>
      ) : hint ? (
        <Text style={{ color: "#8E8B95", fontSize: 13, marginTop: 6, lineHeight: 18 }}>{hint}</Text>
      ) : null}
    </View>
  );
});
