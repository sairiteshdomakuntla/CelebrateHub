import React, { useEffect, useRef, useState } from "react";
import { View, Text } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Animated, { FadeInRight, FadeOutLeft } from "react-native-reanimated";
import { Screen, ScreenScroll, ScreenHeader, Divider, Notice, Tappable } from "@/components/ui/layout";
import { FormInput, type FormInputRef } from "@/components/ui/FormInput";
import { Button } from "@/components/ui/Button";
import { AppIcon } from "@/components/ui/pro-icon";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { useAuthStore } from "@/store/auth.store";
import { authApi } from "@/lib/auth.api";
import { getErrorMessage } from "@/lib/errors";

/**
 * One entry point for everyone (customers, vendors and admins).
 *
 *  1. identify  – enter email or mobile number
 *  2a. password – account exists with a password → sign in
 *  2b. google   – account exists but only uses Google
 *  2c. create   – no account yet → name + password → onboarding
 *
 * The account's role comes back from the server, and the home screen
 * renders the matching dashboard, so users never pick a "portal".
 */

type Step = "identify" | "password" | "google" | "create";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[1-9]\d{6,14}$/;

function parseIdentifier(raw: string): { email?: string; phone?: string } | null {
  const value = raw.trim();
  if (!value) return null;
  if (value.includes("@")) {
    const email = value.toLowerCase();
    return EMAIL_RE.test(email) ? { email } : null;
  }
  const phone = value.replace(/[\s\-().]/g, "");
  return PHONE_RE.test(phone) ? { phone } : null;
}

const PASSWORD_RULES = [
  { test: (p: string) => p.length >= 8, label: "At least 8 characters" },
  { test: (p: string) => /[A-Z]/.test(p), label: "One uppercase letter" },
  { test: (p: string) => /[0-9]/.test(p), label: "One number" },
];

export default function SignInScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ intent?: string }>();
  const isVendorIntent = params.intent === "provider";

  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const setOnboardingIntent = useAuthStore((s) => s.setOnboardingIntent);

  const [step, setStep] = useState<Step>("identify");
  const [identifier, setIdentifier] = useState("");
  const [parsed, setParsed] = useState<{ email?: string; phone?: string } | null>(null);
  const [firstName, setFirstName] = useState<string | null>(null);
  const [hasGoogle, setHasGoogle] = useState(false);

  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const passwordRef = useRef<FormInputRef>(null);

  useEffect(() => {
    if (isVendorIntent) setOnboardingIntent("provider");
  }, [isVendorIntent]);

  function goTo(next: Step) {
    setFieldError({});
    setFormError(null);
    setStep(next);
  }

  function handleBack() {
    if (step === "identify") {
      router.canGoBack() ? router.back() : router.replace("/(auth)/welcome" as any);
    } else {
      setPassword("");
      goTo("identify");
    }
  }

  async function handleIdentify() {
    const p = parseIdentifier(identifier);
    if (!p) {
      setFieldError({
        identifier: identifier.trim()
          ? identifier.includes("@")
            ? "Enter a valid email address"
            : "Enter a valid mobile number, e.g. 9876543210"
          : "Enter your email or mobile number",
      });
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const res = await authApi.identify(p);
      setParsed(p);
      setFirstName(res.firstName);
      setHasGoogle(res.hasGoogle);
      if (!res.exists) goTo("create");
      else if (res.hasPassword) goTo("password");
      else goTo("google");
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleLogin() {
    if (!parsed) return;
    if (!password) {
      setFieldError({ password: "Enter your password" });
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await login({ ...parsed, password });
      // Root guard routes to the right dashboard for the account's role.
    } catch (err) {
      const msg = getErrorMessage(err, "Couldn't sign you in. Please try again.");
      if (/invalid credentials/i.test(msg)) setFieldError({ password: "That password isn't right. Try again." });
      else setFormError(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate() {
    if (!parsed) return;
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) errs.name = "Enter your full name";
    if (!PASSWORD_RULES.every((r) => r.test(password))) errs.password = "Choose a stronger password";
    setFieldError(errs);
    if (Object.keys(errs).length) return;

    setBusy(true);
    setFormError(null);
    try {
      await register({ name: name.trim(), ...parsed, password });
      // needsOnboarding is now set; the guard opens onboarding.
    } catch (err) {
      setFormError(getErrorMessage(err, "Couldn't create your account. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  const identifierLabel = parsed?.email ?? parsed?.phone ?? identifier;

  const IdentityChip = (
    <Tappable
      onPress={handleBack}
      accessibilityRole="button"
      accessibilityLabel="Change email or phone"
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 8,
        borderWidth: 1,
        borderColor: "#E6E3DD",
        backgroundColor: "#FFFFFF",
        borderRadius: 20,
        paddingLeft: 12,
        paddingRight: 10,
        height: 36,
        marginBottom: 20,
      }}
      pressedStyle={{ backgroundColor: "#F1EFEB" }}
    >
      <AppIcon name={parsed?.email ? "mail" : "phone"} size={14} color="#5F5C66" />
      <Text style={{ fontSize: 14, color: "#18171C", maxWidth: 220 }} numberOfLines={1}>
        {identifierLabel}
      </Text>
      <Text style={{ fontSize: 14, color: "#D23A5F", fontWeight: "600" }}>Change</Text>
    </Tappable>
  );

  const titles: Record<Step, { title: string; subtitle: string }> = {
    identify: isVendorIntent
      ? {
          title: "List your business",
          subtitle: "Sign in or create an account to start receiving event enquiries from customers near you.",
        }
      : {
          title: "Sign in or sign up",
          subtitle: "Enter your email or mobile number. We'll check if you already have an account.",
        },
    password: {
      title: firstName ? `Welcome back, ${firstName}` : "Welcome back",
      subtitle: "Enter your password to continue.",
    },
    google: {
      title: firstName ? `Welcome back, ${firstName}` : "Welcome back",
      subtitle: "This account was created with Google. Continue with Google to sign in.",
    },
    create: {
      title: "Create your account",
      subtitle: isVendorIntent
        ? "Next, you'll add your business details."
        : "It takes less than a minute.",
    },
  };

  return (
    <Screen edges={["top", "bottom"]}>
      <ScreenHeader onBack={handleBack} />
      <ScreenScroll keyboard contentStyle={{ paddingTop: 8 }}>
        <Animated.View key={step} entering={FadeInRight.duration(220)} exiting={FadeOutLeft.duration(120)}>
          <Text style={{ fontSize: 28, fontWeight: "700", color: "#18171C", letterSpacing: -0.6 }}>
            {titles[step].title}
          </Text>
          <Text style={{ fontSize: 15, lineHeight: 22, color: "#5F5C66", marginTop: 6, marginBottom: 28 }}>
            {titles[step].subtitle}
          </Text>

          {formError ? <Notice tone="error" body={formError} style={{ marginBottom: 16 }} /> : null}

          {step === "identify" && (
            <>
              <FormInput
                label="Email or mobile number"
                placeholder="you@example.com or 98765 43210"
                value={identifier}
                onChangeText={(t) => {
                  setIdentifier(t);
                  if (fieldError.identifier) setFieldError({});
                }}
                error={fieldError.identifier}
                keyboardType="email-address"
                autoComplete="username"
                textContentType="username"
                returnKeyType="next"
                autoFocus
                onSubmitEditing={handleIdentify}
                leftIcon="user"
              />
              <Button label="Continue" onPress={handleIdentify} loading={busy} size="lg" fullWidth />
              <Divider label="or" />
              <GoogleButton onError={setFormError} disabled={busy} />
            </>
          )}

          {step === "password" && (
            <>
              {IdentityChip}
              <FormInput
                ref={passwordRef}
                label="Password"
                placeholder="Your password"
                isPassword
                value={password}
                onChangeText={(t) => {
                  setPassword(t);
                  if (fieldError.password) setFieldError({});
                }}
                error={fieldError.password}
                autoComplete="current-password"
                textContentType="password"
                autoFocus
                returnKeyType="go"
                onSubmitEditing={handleLogin}
              />
              <Button label="Sign in" onPress={handleLogin} loading={busy} size="lg" fullWidth />
              {hasGoogle ? (
                <>
                  <Divider label="or" />
                  <GoogleButton onError={setFormError} disabled={busy} />
                </>
              ) : null}
              <Text style={{ fontSize: 13, color: "#8E8B95", textAlign: "center", marginTop: 20, lineHeight: 19 }}>
                Customers, vendors and team members all sign in here. We’ll take you to the right place.
              </Text>
            </>
          )}

          {step === "google" && (
            <>
              {IdentityChip}
              <GoogleButton onError={setFormError} />
            </>
          )}

          {step === "create" && (
            <>
              {IdentityChip}
              <FormInput
                label="Full name"
                placeholder="e.g. Priya Sharma"
                value={name}
                onChangeText={(t) => {
                  setName(t);
                  if (fieldError.name) setFieldError((e) => ({ ...e, name: "" }));
                }}
                error={fieldError.name}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                autoFocus
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
              />
              <FormInput
                ref={passwordRef}
                label="Create a password"
                placeholder="Choose a password"
                isPassword
                value={password}
                onChangeText={(t) => {
                  setPassword(t);
                  if (fieldError.password) setFieldError((e) => ({ ...e, password: "" }));
                }}
                error={fieldError.password}
                autoComplete="new-password"
                textContentType="newPassword"
                containerStyle={{ marginBottom: 10 }}
              />
              <View style={{ gap: 6, marginBottom: 24 }}>
                {PASSWORD_RULES.map((r) => {
                  const ok = r.test(password);
                  return (
                    <View key={r.label} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <AppIcon name={ok ? "check-circle" : "circle"} size={14} color={ok ? "#1E7F55" : "#B4B1B9"} />
                      <Text style={{ fontSize: 13, color: ok ? "#1E7F55" : "#5F5C66" }}>{r.label}</Text>
                    </View>
                  );
                })}
              </View>
              <Button label="Create account" onPress={handleCreate} loading={busy} size="lg" fullWidth />
              <Text style={{ fontSize: 12, lineHeight: 18, color: "#8E8B95", textAlign: "center", marginTop: 16 }}>
                By creating an account you agree to CelebrateHub’s Terms of Service and Privacy Policy.
              </Text>
            </>
          )}
        </Animated.View>
      </ScreenScroll>
    </Screen>
  );
}
