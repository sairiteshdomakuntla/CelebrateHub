import React, { useState } from "react";
import { Text, ActivityIndicator, Image, View } from "react-native";
import { Tappable } from "@/components/ui/Tappable";
import { useGoogleAuth, GoogleAuthCancelled } from "@/hooks/use-google-auth";
import { useAuthStore } from "@/store/auth.store";
import { getErrorMessage } from "@/lib/errors";

/**
 * "Continue with Google" — runs the whole flow (browser consent → token
 * exchange → CelebrateHub session). The root guard takes care of routing
 * once the session exists, including onboarding for brand-new accounts.
 */
export function GoogleButton({
  onError,
  disabled,
  label = "Continue with Google",
}: {
  onError: (message: string) => void;
  disabled?: boolean;
  label?: string;
}) {
  const { promptAsync } = useGoogleAuth();
  const googleSignIn = useAuthStore((s) => s.googleSignIn);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<"idle" | "browser" | "session">("idle");

  async function handlePress() {
    if (busy) return;
    setBusy(true);
    setStage("browser");
    try {
      const idToken = await promptAsync();
      setStage("session");
      await googleSignIn(idToken);
    } catch (err) {
      if (!(err instanceof GoogleAuthCancelled)) {
        onError(getErrorMessage(err, "Google sign-in failed. Please try again."));
      }
    } finally {
      setBusy(false);
      setStage("idle");
    }
  }

  return (
    <Tappable
      onPress={handlePress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy }}
      style={{
        height: 54,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: "#D6D2CA",
        backgroundColor: "#FFFFFF",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 20,
        opacity: disabled ? 0.5 : 1,
      }}
      pressedStyle={{ backgroundColor: "#F1EFEB" }}
    >
      {busy ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <ActivityIndicator size="small" color="#5F5C66" />
          <Text style={{ fontSize: 15, color: "#5F5C66", fontWeight: "500" }}>
            {stage === "session" ? "Signing you in…" : "Waiting for Google…"}
          </Text>
        </View>
      ) : (
        <>
          <Image
            source={require("@/assets/images/google-g.png")}
            style={{ width: 20, height: 20, position: "absolute", left: 20 }}
            accessibilityIgnoresInvertColors
          />
          <Text style={{ fontSize: 16, fontWeight: "600", color: "#18171C" }}>{label}</Text>
        </>
      )}
    </Tappable>
  );
}
