import { Stack } from "expo-router";

export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "slide_from_right",
        contentStyle: { backgroundColor: "#F6F5F2" },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
      <Stack.Screen name="profile" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="admin-users" />
      <Stack.Screen name="admin-providers" />
      <Stack.Screen name="admin-categories" />
      <Stack.Screen name="admin-plans" />
      <Stack.Screen name="provider-profile" />
      <Stack.Screen name="leads" />
      <Stack.Screen name="subscriptions" />
      <Stack.Screen name="events" />
    </Stack>
  );
}
