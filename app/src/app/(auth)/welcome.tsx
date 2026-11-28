import React, { useState } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import Animated, { FadeInDown, FadeIn } from "react-native-reanimated";
import { Screen, Notice } from "@/components/ui/layout";
import { BrandLockup, AppIcon } from "@/components/ui/pro-icon";
import { Button } from "@/components/ui/Button";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { useAuthStore } from "@/store/auth.store";

const SERVICES = [
  { icon: "camera", label: "Photography", bg: "#FBE9EE", fg: "#B42E4F" },
  { icon: "coffee", label: "Catering", bg: "#FDF3DE", fg: "#8F5D00" },
  { icon: "star", label: "Decor", bg: "#E6F4EC", fg: "#1E7F55" },
  { icon: "map-pin", label: "Venues", bg: "#EAF0FC", fg: "#2D5BBF" },
  { icon: "music", label: "Music & DJ", bg: "#F3EAFB", fg: "#6B3FA0" },
  { icon: "gift", label: "Gifting", bg: "#F8ECE5", fg: "#874022" },
];

export default function WelcomeScreen() {
  const router = useRouter();
  const setOnboardingIntent = useAuthStore((s) => s.setOnboardingIntent);
  const [error, setError] = useState<string | null>(null);

  return (
    <Screen edges={["top", "bottom"]}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16 }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeIn.duration(400)}>
          <BrandLockup size={30} />
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(450).delay(80)} style={{ marginTop: 40 }}>
          <Text style={{ fontSize: 34, lineHeight: 40, fontWeight: "800", color: "#18171C", letterSpacing: -1 }}>
            Plan the celebration.{"\n"}
            <Text style={{ color: "#D23A5F" }}>We’ll find the people.</Text>
          </Text>
          <Text style={{ fontSize: 16, lineHeight: 24, color: "#5F5C66", marginTop: 14 }}>
            Weddings, birthdays and everything in between. Get quotes from verified vendors near you and manage
            guests, gifts and bookings in one place.
          </Text>
        </Animated.View>

        <Animated.View
          entering={FadeInDown.duration(450).delay(160)}
          style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 28 }}
        >
          {SERVICES.map((s) => (
            <View
              key={s.label}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                backgroundColor: s.bg,
                paddingLeft: 10,
                paddingRight: 14,
                height: 38,
                borderRadius: 19,
              }}
            >
              <AppIcon name={s.icon} size={15} color={s.fg} />
              <Text style={{ fontSize: 14, fontWeight: "600", color: s.fg }}>{s.label}</Text>
            </View>
          ))}
        </Animated.View>

        <View style={{ flex: 1, minHeight: 32 }} />

        <Animated.View entering={FadeInDown.duration(450).delay(240)} style={{ gap: 12 }}>
          {error ? <Notice tone="error" body={error} /> : null}

          <GoogleButton
            onError={(m) => {
              setOnboardingIntent(null);
              setError(m);
            }}
          />
          <Button
            label="Continue with email or phone"
            variant="ink"
            size="lg"
            fullWidth
            onPress={() => {
              setError(null);
              setOnboardingIntent(null);
              router.push("/(auth)/sign-in" as any);
            }}
          />

          <Pressable
            onPress={() => {
              setError(null);
              setOnboardingIntent("provider");
              router.push("/(auth)/sign-in?intent=provider" as any);
            }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              paddingVertical: 12,
              opacity: pressed ? 0.6 : 1,
            })}
            accessibilityRole="button"
          >
            <AppIcon name="briefcase" size={15} color="#5F5C66" />
            <Text style={{ fontSize: 15, color: "#5F5C66" }}>
              Run an event business?{" "}
              <Text style={{ color: "#D23A5F", fontWeight: "600" }}>List it here</Text>
            </Text>
          </Pressable>

          <Text style={{ fontSize: 12, lineHeight: 18, color: "#8E8B95", textAlign: "center" }}>
            By continuing you agree to CelebrateHub’s Terms of Service and Privacy Policy.
          </Text>
        </Animated.View>
      </ScrollView>
    </Screen>
  );
}
