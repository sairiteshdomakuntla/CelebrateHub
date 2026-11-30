import React from "react";
import { Modal, View, Text, Pressable, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "./pro-icon";

/** Bottom sheet used for short forms and confirmations. */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable
          style={{ flex: 1, backgroundColor: "rgba(24,23,28,0.45)" }}
          onPress={onClose}
          accessibilityLabel="Close"
        />
        <View
          style={{
            backgroundColor: "#FFFFFF",
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingTop: 8,
            paddingBottom: Math.max(insets.bottom, 16),
            maxHeight: "90%",
          }}
        >
          <View style={{ alignItems: "center", paddingBottom: 8 }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: "#D6D2CA" }} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-start", paddingHorizontal: 20, paddingBottom: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 20, fontWeight: "700", color: "#18171C", letterSpacing: -0.3 }}>{title}</Text>
              {subtitle ? (
                <Text style={{ fontSize: 14, color: "#5F5C66", marginTop: 4, lineHeight: 20 }}>{subtitle}</Text>
              ) : null}
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: "#F1EFEB", alignItems: "center", justifyContent: "center" }}
            >
              <AppIcon name="x" size={16} color="#5F5C66" />
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4 }}
            bounces={false}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
