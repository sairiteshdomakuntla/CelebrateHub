import React, { useEffect, useState, useCallback } from "react";
import { View, Text, Alert, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import Constants from "expo-constants";
import {
  Screen,
  ScreenHeader,
  ScreenScroll,
  Avatar,
  Card,
  ListRow,
  SectionHeader,
  Notice,
} from "@/components/ui/layout";
import { Sheet } from "@/components/ui/Sheet";
import { FormInput } from "@/components/ui/FormInput";
import { Button } from "@/components/ui/Button";
import { StatusTag } from "@/components/ui/StatusTag";
import { useAuthStore } from "@/store/auth.store";
import { authApi, type AuthUser } from "@/lib/auth.api";
import { getErrorMessage } from "@/lib/errors";

const ROLE_LABEL: Record<string, { label: string; status: "brand" | "info" | "neutral" }> = {
  CUSTOMER: { label: "Customer", status: "neutral" },
  PROVIDER: { label: "Vendor", status: "brand" },
  ADMIN: { label: "Admin", status: "info" },
};

type Field = "name" | "email" | "phone";

const FIELD_META: Record<Field, { title: string; label: string; placeholder: string; keyboard: any; cap: any }> = {
  name: { title: "Edit name", label: "Full name", placeholder: "e.g. Priya Sharma", keyboard: "default", cap: "words" },
  email: { title: "Edit email", label: "Email address", placeholder: "you@example.com", keyboard: "email-address", cap: "none" },
  phone: { title: "Edit mobile number", label: "Mobile number", placeholder: "98765 43210", keyboard: "phone-pad", cap: "none" },
};

const PASSWORD_RULES = [
  { test: (p: string) => p.length >= 8, label: "8+ characters" },
  { test: (p: string) => /[A-Z]/.test(p), label: " letter" },
  { test: (p: string) => /[0-9]/.test(p), label: "number" },
];

function EditFieldSheet({
  field,
  initial,
  onClose,
  onSaved,
}: {
  field: Field | null;
  initial: string;
  onClose: () => void;
  onSaved: (u: AuthUser) => void;
}) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!field) return null;
  const meta = FIELD_META[field];

  async function save() {
    const v = field === "phone" ? value.replace(/[\s\-().]/g, "") : value.trim();
    if (field === "name" && v.length < 2) return setError("Enter your full name");
    if (field === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return setError("Enter a valid email address");
    if (field === "phone" && v && !/^\+?[1-9]\d{6,14}$/.test(v)) return setError("Enter a valid mobile number");
    setSaving(true);
    try {
      const updated = await authApi.updateMe({ [field!]: field === "email" ? v.toLowerCase() : v || null });
      onSaved(updated);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't save your changes."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet visible={!!field} onClose={onClose} title={meta.title}>
      <FormInput
        label={meta.label}
        placeholder={meta.placeholder}
        value={value}
        onChangeText={(t) => {
          setValue(t);
          setError(null);
        }}
        error={error ?? undefined}
        keyboardType={meta.keyboard}
        autoCapitalize={meta.cap}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={save}
        hint={field === "email" ? "You'll use this to sign in." : undefined}
      />
      <Button label="Save" onPress={save} loading={saving} size="lg" fullWidth />
    </Sheet>
  );
}

function PasswordSheet({
  visible,
  hasPassword,
  onClose,
}: {
  visible: boolean;
  hasPassword: boolean;
  onClose: (changed: boolean) => void;
}) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (hasPassword && !current) return setError("Enter your current password");
    if (!PASSWORD_RULES.every((r) => r.test(next))) {
      return setError("Use at least 8 characters with an letter and a number");
    }
    setSaving(true);
    try {
      await authApi.changePassword(hasPassword ? current : undefined, next);
      onClose(true);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't update your password."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      visible={visible}
      onClose={() => onClose(false)}
      title={hasPassword ? "Change password" : "Set a password"}
      subtitle={hasPassword ? undefined : "Add a password so you can also sign in with your email or phone."}
    >
      {error ? <Notice tone="error" body={error} style={{ marginBottom: 16 }} /> : null}
      {hasPassword ? (
        <FormInput
          label="Current password"
          isPassword
          value={current}
          onChangeText={setCurrent}
          autoComplete="current-password"
          textContentType="password"
        />
      ) : null}
      <FormInput
        label="New password"
        isPassword
        value={next}
        onChangeText={setNext}
        autoComplete="new-password"
        textContentType="newPassword"
        hint="At least 8 characters, with an letter and a number."
      />
      <Button label="Save password" onPress={save} loading={saving} size="lg" fullWidth />
    </Sheet>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const storeUser = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const logout = useAuthStore((s) => s.logout);

  const [profile, setProfile] = useState<AuthUser | null>(storeUser);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState<Field | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const load = useCallback(async () => {
    try {
      const me = await authApi.getMe();
      setProfile(me);
      setUser(me);
    } catch {
      // Offline: keep cached profile
    }
  }, []);

  useEffect(() => {
    authApi
      .getMe()
      .then((me) => {
        setProfile(me);
        setUser(me);
      })
      .catch(() => {});
  }, []);

  const user = profile ?? storeUser;
  const role = ROLE_LABEL[user?.role ?? "CUSTOMER"] ?? ROLE_LABEL.CUSTOMER;
  const hasPassword = user?.hasPassword ?? true;

  function confirmLogout() {
    Alert.alert("Sign out?", "You'll need to sign in again to use CelebrateHub.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => logout() },
    ]);
  }

  const version = Constants.expoConfig?.version ?? "1.0.0";

  return (
    <Screen>
      <ScreenHeader title="Account" />
      <ScreenScroll
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            tintColor="#D23A5F"
          />
        }
      >
        <View style={{ alignItems: "center", paddingVertical: 16 }}>
          <Avatar name={user?.name} size={80} />
          <Text style={{ fontSize: 22, fontWeight: "700", color: "#18171C", marginTop: 14, letterSpacing: -0.4 }}>
            {user?.name ?? "Your account"}
          </Text>
          {user?.role === "PROVIDER" && user.provider?.businessName ? (
            <Text style={{ fontSize: 15, color: "#5F5C66", marginTop: 2 }}>{user.provider.businessName}</Text>
          ) : null}
          <View style={{ flexDirection: "row", gap: 6, marginTop: 10 }}>
            <StatusTag label={role.label} status={role.status} />
            {user?.status && user.status !== "ACTIVE" ? <StatusTag label="Suspended" status="error" /> : null}
          </View>
        </View>

        <SectionHeader title="Personal details" style={{ marginTop: 8 }} />
        <Card padded={false}>
          <ListRow title="Name" subtitle={user?.name ?? "Not set"} onPress={() => setEditing("name")} />
          <ListRow
            title="Email"
            subtitle={user?.email ?? "Not set"}
            onPress={() => setEditing("email")}
            right={user?.email && user.emailVerified ? <StatusTag label="Verified" status="success" /> : undefined}
          />
          <ListRow title="Mobile number" subtitle={user?.phone ?? "Not set"} onPress={() => setEditing("phone")} last />
        </Card>

        <SectionHeader title="Sign-in & security" style={{ marginTop: 20 }} />
        <Card padded={false}>
          <ListRow
            icon="lock"
            title={hasPassword ? "Change password" : "Set a password"}
            subtitle={hasPassword ? undefined : "Currently you sign in with Google only"}
            onPress={() => setShowPassword(true)}
          />
          <ListRow
            icon="link"
            title="Google"
            subtitle={user?.hasGoogle ? "Connected" : "Not connected. Sign in with Google once to link it."}
            last
          />
        </Card>

        <SectionHeader title="More" style={{ marginTop: 20 }} />
        <Card padded={false}>
          {user?.role === "PROVIDER" ? (
            <ListRow icon="briefcase" title="Business profile" onPress={() => router.push("/provider-profile" as any)} />
          ) : null}
          {user?.role === "CUSTOMER" ? (
            <ListRow
              icon="briefcase"
              title="List your business"
              subtitle="Start receiving event enquiries"
              onPress={() => router.push("/onboarding?start=provider" as any)}
            />
          ) : null}
          {user?.role !== "ADMIN" ? (
            <ListRow
              icon="credit-card"
              title={user?.role === "PROVIDER" ? "Plan & billing" : "Membership"}
              onPress={() => router.push("/subscriptions" as any)}
            />
          ) : null}
          <ListRow icon="bell" title="Notifications" onPress={() => router.push("/notifications" as any)} last />
        </Card>

        <Card padded={false} style={{ marginTop: 20 }}>
          <ListRow icon="log-out" title="Sign out" destructive onPress={confirmLogout} last />
        </Card>

        <Text style={{ textAlign: "center", color: "#A4A1A9", fontSize: 12, marginTop: 24 }}>
          CelebrateHub {version}
        </Text>
      </ScreenScroll>

      <EditFieldSheet
        key={editing ?? "none"}
        field={editing}
        initial={editing ? (user?.[editing] as string | null) ?? "" : ""}
        onClose={() => setEditing(null)}
        onSaved={(u) => {
          const merged = { ...(user ?? {}), ...u } as AuthUser;
          setProfile(merged);
          setUser(merged);
          setEditing(null);
        }}
      />
      <PasswordSheet
        key={showPassword ? "open" : "closed"}
        visible={showPassword}
        hasPassword={hasPassword}
        onClose={(changed) => {
          setShowPassword(false);
          if (changed) {
            Alert.alert("Password saved", "You can now use it to sign in.");
            load();
          }
        }}
      />
    </Screen>
  );
}
