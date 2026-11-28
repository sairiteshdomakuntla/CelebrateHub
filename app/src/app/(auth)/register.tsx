import { Redirect, useLocalSearchParams } from "expo-router";

/** Legacy route — sign in and sign up now share one screen. */
export default function LegacyRegister() {
  const { role } = useLocalSearchParams<{ role?: string }>();
  return <Redirect href={(role === "provider" ? "/(auth)/sign-in?intent=provider" : "/(auth)/sign-in") as any} />;
}
