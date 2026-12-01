import React, { useEffect, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, Alert } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Animated, { FadeInRight } from "react-native-reanimated";
import { Screen, ScreenScroll, ScreenHeader, Notice, Chip, Tappable } from "@/components/ui/layout";
import { FormInput } from "@/components/ui/FormInput";
import { Button } from "@/components/ui/Button";
import { AppIcon, IconTile } from "@/components/ui/pro-icon";
import { LocationPickerModal } from "@/components/map/location-picker-modal";
import { useAuthStore } from "@/store/auth.store";
import { eventsApi } from "@/lib/events.api";
import { getErrorMessage } from "@/lib/errors";

/**
 * Shown once after any new account is created (email, phone or Google), and
 * reachable later from the customer dashboard via "List your business".
 *
 *   choose   → planning events (done) or offering services
 *   business → business name + service categories
 *   details  → area, contact number, starting price, about
 *   done     → "under review" confirmation
 */

type Step = "choose" | "business" | "details" | "done";
type Category = { id: string; name: string; icon: string | null };

const PHONE_RE = /^\+?[1-9]\d{6,14}$/;

function RoleOption({
  selected,
  onPress,
  icon,
  title,
  body,
}: {
  selected: boolean;
  onPress: () => void;
  icon: string;
  title: string;
  body: string;
}) {
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 14,
        padding: 16,
        borderRadius: 16,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? "#18171C" : "#E6E3DD",
        backgroundColor: "#FFFFFF",
        marginBottom: 12,
      }}
      pressedStyle={{ backgroundColor: "#FAF9F7" }}
    >
      <IconTile name={icon} tone={selected ? "brand" : "neutral"} size={44} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: "700", color: "#18171C" }}>{title}</Text>
        <Text style={{ fontSize: 14, color: "#5F5C66", marginTop: 3, lineHeight: 20 }}>{body}</Text>
      </View>
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          borderWidth: selected ? 7 : 1.5,
          borderColor: selected ? "#18171C" : "#D6D2CA",
          marginTop: 2,
        }}
      />
    </Tappable>
  );
}

function StepDots({ index, total }: { index: number; total: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 6, marginBottom: 20 }}>
      {Array.from({ length: total }).map((_, i) => (
        <View
          key={i}
          style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= index ? "#D23A5F" : "#E6E3DD" }}
        />
      ))}
    </View>
  );
}

export default function OnboardingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ start?: string }>();
  const user = useAuthStore((s) => s.user);
  const needsOnboarding = useAuthStore((s) => s.needsOnboarding);
  const intent = useAuthStore((s) => s.onboardingIntent);
  const completeOnboarding = useAuthStore((s) => s.completeOnboarding);
  const becomeProvider = useAuthStore((s) => s.becomeProvider);
  const logout = useAuthStore((s) => s.logout);

  const startAtBusiness = params.start === "provider";
  const [step, setStep] = useState<Step>(startAtBusiness ? "business" : "choose");
  const [role, setRole] = useState<"customer" | "provider">(
    intent === "provider" || startAtBusiness ? "provider" : "customer"
  );

  const [businessName, setBusinessName] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [catState, setCatState] = useState<"loading" | "ready" | "error">("loading");
  const [selectedCats, setSelectedCats] = useState<string[]>([]);

  const [serviceArea, setServiceArea] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [radiusKm, setRadiusKm] = useState(25);
  const [showMap, setShowMap] = useState(false);
  const [phone, setPhone] = useState("");
  const [price, setPrice] = useState("");
  const [about, setAbout] = useState("");

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const needsPhone = !user?.phone;
  const firstName = user?.name?.split(" ")[0];

  function fetchCategories() {
    return eventsApi
      .listCategories()
      .then((cats) => {
        setCategories(cats ?? []);
        setCatState(cats && cats.length ? "ready" : "error");
      })
      .catch(() => setCatState("error"));
  }

  function loadCategories() {
    setCatState("loading");
    fetchCategories();
  }

  useEffect(() => {
    fetchCategories();
  }, []);

  // Existing providers/admins have nothing to set up here (checked on entry
  // only, so the role flip after becomeProvider doesn't skip the done step).
  useEffect(() => {
    if (user && user.role !== "CUSTOMER") {
      completeOnboarding();
      router.replace("/(app)" as any);
    }
  }, []);

  function finishAsCustomer() {
    completeOnboarding();
    router.replace("/(app)" as any);
  }

  function handleBack() {
    if (step === "details") return setStep("business");
    if (step === "business" && !startAtBusiness) return setStep("choose");
    if (needsOnboarding) {
      Alert.alert("Sign out?", "You can finish setting up your account next time you sign in.", [
        { text: "Stay", style: "cancel" },
        { text: "Sign out", style: "destructive", onPress: () => logout() },
      ]);
      return;
    }
    router.canGoBack() ? router.back() : router.replace("/(app)" as any);
  }

  function validateBusiness() {
    const e: Record<string, string> = {};
    if (businessName.trim().length < 2) e.businessName = "Enter your business name";
    if (selectedCats.length === 0) e.categories = "Pick at least one service";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submitProvider() {
    const e: Record<string, string> = {};
    if (latitude == null || longitude == null) e.serviceArea = "Pin your business location on the map";
    else if (serviceArea.trim().length < 2) e.serviceArea = "Enter the city or area you serve";
    const cleanPhone = phone.replace(/[\s\-().]/g, "");
    if (needsPhone && !PHONE_RE.test(cleanPhone)) e.phone = "Enter a valid mobile number";
    const priceNum = price ? parseInt(price.replace(/[^0-9]/g, ""), 10) : undefined;
    setErrors(e);
    if (Object.keys(e).length) return;

    const send = async (acknowledgePlanLoss: boolean) => {
      setSubmitting(true);
      setFormError(null);
      try {
        await becomeProvider({
          businessName: businessName.trim(),
          categoryIds: selectedCats,
          serviceArea: serviceArea.trim(),
          serviceRadiusKm: radiusKm,
          latitude: latitude!,
          longitude: longitude!,
          pricingMin: priceNum && !Number.isNaN(priceNum) ? priceNum : undefined,
          description: about.trim() || undefined,
          phone: needsPhone ? cleanPhone : undefined,
          acknowledgePlanLoss,
        });
        setStep("done");
      } catch (err: any) {
        // An active paid customer membership ends when switching: confirm first
        if (err?.response?.data?.code === "PAID_PLAN_ACTIVE") {
          Alert.alert("Your membership will end", err.response.data.message, [
            { text: "Keep my customer account", style: "cancel" },
            { text: "Switch anyway", style: "destructive", onPress: () => void send(true) },
          ]);
          return;
        }
        setFormError(getErrorMessage(err, "Couldn't create your business profile. Please try again."));
      } finally {
        setSubmitting(false);
      }
    };
    await send(false);
  }

  return (
    <Screen edges={["top", "bottom"]}>
      {step !== "done" ? <ScreenHeader onBack={handleBack} /> : <View style={{ height: 24 }} />}
      <ScreenScroll keyboard contentStyle={{ paddingTop: 4 }}>
        <Animated.View key={step} entering={FadeInRight.duration(220)}>
          {step === "choose" && (
            <>
              <Text style={{ fontSize: 28, fontWeight: "700", color: "#18171C", letterSpacing: -0.6 }}>
                {firstName ? `Welcome, ${firstName}` : "Welcome"}
              </Text>
              <Text style={{ fontSize: 15, color: "#5F5C66", marginTop: 6, marginBottom: 24, lineHeight: 22 }}>
                How will you use CelebrateHub? You can add a business later too.
              </Text>
              <RoleOption
                selected={role === "customer"}
                onPress={() => setRole("customer")}
                icon="calendar"
                title="I'm planning an event"
                body="Create events, get quotes from vendors, invite guests and manage gifts."
              />
              <RoleOption
                selected={role === "provider"}
                onPress={() => setRole("provider")}
                icon="briefcase"
                title="I offer event services"
                body="List your business and receive enquiries from customers near you."
              />
              <Button
                label="Continue"
                size="lg"
                fullWidth
                style={{ marginTop: 12 }}
                onPress={() => (role === "customer" ? finishAsCustomer() : setStep("business"))}
              />
            </>
          )}

          {step === "business" && (
            <>
              <StepDots index={0} total={2} />
              <Text style={{ fontSize: 13, fontWeight: "600", color: "#8E8B95" }}>Step 1 of 2</Text>
              <Text style={{ fontSize: 26, fontWeight: "700", color: "#18171C", letterSpacing: -0.5, marginTop: 4 }}>
                About your business
              </Text>
              <Text style={{ fontSize: 15, color: "#5F5C66", marginTop: 6, marginBottom: 24, lineHeight: 22 }}>
                This is what customers see when you respond to their enquiry.
              </Text>

              <FormInput
                label="Business name"
                placeholder="e.g. Royal Moments Studio"
                value={businessName}
                onChangeText={(t) => {
                  setBusinessName(t);
                  if (errors.businessName) setErrors((e) => ({ ...e, businessName: "" }));
                }}
                error={errors.businessName}
                autoCapitalize="words"
              />

              <Text style={{ fontSize: 14, fontWeight: "600", color: "#18171C", marginBottom: 4 }}>
                What services do you offer?
              </Text>
              <Text style={{ fontSize: 13, color: "#8E8B95", marginBottom: 12 }}>
                We’ll send you enquiries that match. Pick all that apply.
              </Text>

              {catState === "loading" ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 12 }}>
                  <ActivityIndicator size="small" color="#D23A5F" />
                  <Text style={{ color: "#5F5C66", fontSize: 14 }}>Loading services…</Text>
                </View>
              ) : catState === "error" ? (
                <Notice
                  tone="error"
                  body="We couldn't load the list of services. Check your connection and try again."
                  style={{ marginBottom: 8 }}
                />
              ) : (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {categories.map((c) => (
                    <Chip
                      key={c.id}
                      label={c.name}
                      icon={c.icon ?? undefined}
                      selected={selectedCats.includes(c.id)}
                      onPress={() => {
                        setSelectedCats((prev) =>
                          prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                        );
                        if (errors.categories) setErrors((e) => ({ ...e, categories: "" }));
                      }}
                    />
                  ))}
                </View>
              )}
              {catState === "error" ? (
                <Button label="Try again" variant="secondary" size="sm" onPress={loadCategories} style={{ alignSelf: "flex-start" }} />
              ) : null}
              {errors.categories ? (
                <Text style={{ color: "#C0354F", fontSize: 13, marginTop: 10 }}>{errors.categories}</Text>
              ) : null}

              <Button
                label="Continue"
                size="lg"
                fullWidth
                style={{ marginTop: 28 }}
                onPress={() => validateBusiness() && setStep("details")}
              />
            </>
          )}

          {step === "details" && (
            <>
              <StepDots index={1} total={2} />
              <Text style={{ fontSize: 13, fontWeight: "600", color: "#8E8B95" }}>Step 2 of 2</Text>
              <Text style={{ fontSize: 26, fontWeight: "700", color: "#18171C", letterSpacing: -0.5, marginTop: 4 }}>
                Where and how you work
              </Text>
              <Text style={{ fontSize: 15, color: "#5F5C66", marginTop: 6, marginBottom: 24, lineHeight: 22 }}>
                You can change any of this later from your business profile.
              </Text>

              {formError ? <Notice tone="error" body={formError} style={{ marginBottom: 16 }} /> : null}

              <FormInput
                label="City or area you serve"
                placeholder="e.g. Hyderabad"
                value={serviceArea}
                onChangeText={(t) => {
                  setServiceArea(t);
                  if (errors.serviceArea) setErrors((e) => ({ ...e, serviceArea: "" }));
                }}
                error={errors.serviceArea}
                hint={latitude != null ? `Pinned on map · ${radiusKm} km travel radius` : undefined}
                autoCapitalize="words"
                rightAction={
                  <Pressable onPress={() => setShowMap(true)} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <AppIcon name="map-pin" size={13} color="#D23A5F" />
                    <Text style={{ color: "#D23A5F", fontSize: 14, fontWeight: "600" }}>
                      {latitude != null ? "Edit on map" : "Pick on map"}
                    </Text>
                  </Pressable>
                }
              />

              {needsPhone ? (
                <FormInput
                  label="Business phone"
                  placeholder="98765 43210"
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={(t) => {
                    setPhone(t);
                    if (errors.phone) setErrors((e) => ({ ...e, phone: "" }));
                  }}
                  error={errors.phone}
                  hint="Customers who book you can call or WhatsApp this number."
                  autoComplete="tel"
                />
              ) : null}

              <FormInput
                label="Starting price"
                labelNote="Optional"
                placeholder="e.g. 15000"
                keyboardType="number-pad"
                value={price}
                onChangeText={setPrice}
                leftIcon={<Text style={{ fontSize: 16, color: "#5F5C66" }}>₹</Text>}
                hint="Shown to customers as “Starts at ₹…”"
              />

              <FormInput
                label="About your business"
                labelNote="Optional"
                placeholder="Your experience, style, what's included…"
                value={about}
                onChangeText={setAbout}
                multiline
                maxLength={1000}
                autoCapitalize="sentences"
              />

              <Button
                label="Create business profile"
                size="lg"
                fullWidth
                loading={submitting}
                onPress={submitProvider}
                style={{ marginTop: 8 }}
              />
            </>
          )}

          {step === "done" && (
            <View style={{ paddingTop: 48 }}>
              <IconTile name="check" tone="success" size={64} />
              <Text style={{ fontSize: 28, fontWeight: "700", color: "#18171C", letterSpacing: -0.6, marginTop: 24 }}>
                You’re all set
              </Text>
              <Text style={{ fontSize: 16, color: "#5F5C66", marginTop: 8, lineHeight: 24 }}>
                {businessName.trim()} is now on CelebrateHub. Our team reviews new businesses within 1–2 working days.
                You can complete your profile in the meantime.
              </Text>
              <View
                style={{
                  marginTop: 24,
                  backgroundColor: "#FFFFFF",
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: "#E6E3DD",
                  padding: 16,
                  gap: 14,
                }}
              >
                {[
                  { icon: "image", text: "Add photos of your past work" },
                  { icon: "tag", text: "Set your package prices" },
                  { icon: "bell", text: "Turn on notifications so you never miss an enquiry" },
                ].map((r) => (
                  <View key={r.text} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <AppIcon name={r.icon} size={17} color="#5F5C66" />
                    <Text style={{ fontSize: 15, color: "#18171C", flex: 1 }}>{r.text}</Text>
                  </View>
                ))}
              </View>
              <Button
                label="Go to dashboard"
                size="lg"
                fullWidth
                style={{ marginTop: 28 }}
                onPress={() => {
                  completeOnboarding();
                  router.replace("/(app)" as any);
                }}
              />
            </View>
          )}
        </Animated.View>
      </ScreenScroll>

      <LocationPickerModal
        visible={showMap}
        mode="SERVICE_RADIUS"
        initialAddress={serviceArea}
        initialLatitude={latitude}
        initialLongitude={longitude}
        initialRadiusKm={radiusKm}
        onClose={() => setShowMap(false)}
        onSelect={(res) => {
          setServiceArea(res.address);
          setLatitude(res.latitude);
          setLongitude(res.longitude);
          if (res.radiusKm) setRadiusKm(res.radiusKm);
          setErrors((e) => ({ ...e, serviceArea: "" }));
        }}
      />
    </Screen>
  );
}
