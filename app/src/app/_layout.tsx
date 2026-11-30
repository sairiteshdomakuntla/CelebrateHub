import "../global.css";
import { useEffect } from "react";
import { Slot, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useAuthStore } from "@/store/auth.store";
import { AnimatedSplashOverlay } from "@/components/animated-icon";

SplashScreen.preventAutoHideAsync();

/**
 * Isolated component that reads useSegments() so its re-renders
 * never propagate to <Slot /> and the screens rendered inside it.
 * This prevents keyboard dismissal caused by parent re-renders.
 *
 * Routing rules:
 *  - signed out              → (auth)/welcome
 *  - brand-new account       → (app)/onboarding (choose host vs vendor)
 *  - signed in on auth pages → (app) home, which renders the dashboard
 *                              for the account's role (customer / provider / admin)
 */
function AuthGuard() {
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const accessToken = useAuthStore((s) => s.accessToken);
  const needsOnboarding = useAuthStore((s) => s.needsOnboarding);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isInitialized) return;
    SplashScreen.hideAsync();

    const group = segments[0];
    const inAuthGroup = group === "(auth)";
    const onOnboarding = group === "(app)" && (segments as string[])[1] === "onboarding";

    if (!accessToken) {
      if (!inAuthGroup) router.replace("/(auth)/welcome" as any);
      return;
    }

    if (needsOnboarding) {
      if (!onOnboarding) router.replace("/(app)/onboarding" as any);
      return;
    }

    if (inAuthGroup || group !== "(app)") {
      router.replace("/(app)" as any);
    }
  }, [isInitialized, accessToken, needsOnboarding, segments]);

  return null;
}

export default function RootLayout() {
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const initialize = useAuthStore((s) => s.initialize);

  useEffect(() => {
    initialize();
  }, []);

  if (!isInitialized) return null;

  return (
    <>
      <AuthGuard />
      <AnimatedSplashOverlay />
      <Slot />
    </>
  );
}
