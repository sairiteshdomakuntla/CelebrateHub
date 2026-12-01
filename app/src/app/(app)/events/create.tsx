import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from "react-native";
import DateTimePicker, {
  type DateTimePickerChangeEvent,
} from "@react-native-community/datetimepicker";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { AppIcon } from "@/components/ui/pro-icon";
import { Button } from "@/components/ui/Button";
import { FormInput } from "@/components/ui/FormInput";
import {
  eventsApi,
  type EventType,
  type ServiceCategory,
  EVENT_TYPE_META,
} from "@/lib/events.api";
import { LocationPickerModal } from "@/components/map/location-picker-modal";

// ─── Step definitions ─────────────────────────────────────────────────────────

type Step = "type" | "details" | "services" | "review";
const STEPS: Step[] = ["type", "details", "services", "review"];

// ─── Step indicator ───────────────────────────────────────────────────────────

function StepBar({ current }: { current: Step }) {
  const labels = ["Type", "Details", "Services", "Review"];
  const idx = STEPS.indexOf(current);
  return (
    <View className="flex-row items-center gap-1.5 mb-6">
      {STEPS.map((s, i) => (
        <React.Fragment key={s}>
          <View
            className={`h-1.5 rounded-full flex-1 ${i <= idx ? "bg-[#D23A5F]" : "bg-[#F1EFEB]"}`}
          />
        </React.Fragment>
      ))}
    </View>
  );
}

// ─── Step 1 — Event type picker ───────────────────────────────────────────────

function TypeStep({
  selected,
  onSelect,
}: {
  selected: EventType | null;
  onSelect: (t: EventType) => void;
}) {
  const types = Object.entries(EVENT_TYPE_META) as [EventType, { label: string; emoji: string; icon: string }][];
  return (
    <View>
      <Text className="text-ink text-[22px] font-bold tracking-tight mb-1">
        What are you celebrating?
      </Text>
      <Text className="text-[#5F5C66] text-[14px] mb-5">Choose the type of your event.</Text>
      <View className="flex-row flex-wrap gap-2.5">
        {types.map(([type, meta]) => {
          const active = selected === type;
          return (
            <TouchableOpacity
              key={type}
              onPress={() => onSelect(type)}
              activeOpacity={0.78}
              className={`flex-row items-center gap-2 px-3.5 py-2.5 rounded-2xl border ${
                active
                  ? "bg-[#18171C] border-[#18171C]"
                  : "bg-[#FFFFFF] border-[#E6E3DD]"
              }`}
            >
              <AppIcon name={meta.icon} size={16} color={active ? "#FFFFFF" : "#5F5C66"} />
              <Text
                className={`text-[13px] font-semibold ${
                  active ? "text-white" : "text-[#5F5C66]"
                }`}
              >
                {meta.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

// ─── Date / Time picker field ─────────────────────────────────────────────────

function DatePickerField({
  label,
  value,
  onChange,
  error,
  mode = "date",
  minimumDate,
}: {
  label: string;
  value: Date | null;
  onChange: (date: Date) => void;
  error?: string;
  mode?: "date" | "time";
  minimumDate?: Date;
}) {
  const [show, setShow] = useState(false);

  function formatDisplay(d: Date | null): string {
    if (!d) return mode === "date" ? "Select date" : "Select time";
    if (mode === "time") {
      return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
    }
    return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
  }

  function handleValueChange(_: DateTimePickerChangeEvent, selected: Date) {
    if (selected) onChange(selected as Date);
    // Android picker is a modal dialog — close it after a value is picked.
    // iOS uses our own bottom-sheet with a Done button, so keep it open.
    if (Platform.OS === "android") setShow(false);
  }

  function handleDismiss() {
    setShow(false);
  }

  const displayDate = formatDisplay(value);
  const hasValue = value !== null;

  return (
    <View className="mb-4">
      <Text className="text-[#5F5C66] text-[13px] font-semibold mb-1.5">{label}</Text>

      <TouchableOpacity
        onPress={() => setShow(true)}
        activeOpacity={0.75}
        className={`flex-row items-center bg-[#FFFFFF] border rounded-xl px-4 py-3.5 ${
          error ? "border-[#C0354F]" : "border-[#E6E3DD]"
        }`}
      >
        <AppIcon
          name={mode === "date" ? "calendar" : "clock"}
          size={16}
          color={hasValue ? "#D23A5F" : "#8E8B95"}
        />
        <Text
          className={`flex-1 ml-2.5 text-[14px] ${
            hasValue ? "text-ink" : "text-[#8E8B95]"
          }`}
        >
          {displayDate}
        </Text>
        {hasValue && (
          <TouchableOpacity
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            onPress={() => { /* clear not allowed for date — must select */ }}
          >
            <AppIcon name="chevron-down" size={15} color="#5F5C66" />
          </TouchableOpacity>
        )}
      </TouchableOpacity>

      {error && (
        <Text className="text-[#C0354F] text-[12px] mt-1">{error}</Text>
      )}

      {/* Android: native modal dialog */}
      {Platform.OS === "android" && show && (
        <DateTimePicker
          mode={mode}
          value={value ?? new Date()}
          minimumDate={minimumDate}
          display="default"
          onValueChange={handleValueChange}
          onDismiss={handleDismiss}
        />
      )}

      {/* iOS: show inline inside a modal bottom sheet */}
      {Platform.OS === "ios" && (
        <Modal
          visible={show}
          transparent
          animationType="slide"
          onRequestClose={() => setShow(false)}
        >
          <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(18,15,43,0.72)" }}>
            <View className="bg-[#FFFFFF] border-t border-[#E6E3DD] rounded-t-3xl pb-8">
              <View className="flex-row items-center justify-between px-5 pt-4 pb-2">
                <Text className="text-ink text-[16px] font-semibold">{label}</Text>
                <TouchableOpacity
                  onPress={() => setShow(false)}
                  className="bg-[#D23A5F] px-4 py-1.5 rounded-full"
                >
                  <Text className="text-white text-[13px] font-semibold">Done</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                mode={mode}
                value={value ?? new Date()}
                minimumDate={minimumDate}
                display="spinner"
                onValueChange={handleValueChange}
                style={{ height: 180 }}
              />
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

// ─── Step 2 — Details ─────────────────────────────────────────────────────────

interface Details {
  title: string;
  eventDate: Date | null;
  startTime: Date | null;
  location: string;
  latitude: number | null;
  longitude: number | null;
  guestCount: string;
  budgetMin: string;
  budgetMax: string;
  requirements: string;
}

function DetailsStep({
  details,
  onDateChange,
  onTimeChange,
  onChange,
  onLocationSelect,
  errors,
}: {
  details: Details;
  onDateChange: (d: Date) => void;
  onTimeChange: (d: Date) => void;
  onChange: <K extends keyof Details>(k: K, v: Details[K]) => void;
  onLocationSelect: (address: string, latitude: number, longitude: number) => void;
  errors: Partial<Record<keyof Details, string>>;
}) {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  const [showLocationPicker, setShowLocationPicker] = useState(false);

  const hasCoords =
    typeof details.latitude === "number" &&
    Number.isFinite(details.latitude) &&
    typeof details.longitude === "number" &&
    Number.isFinite(details.longitude);

  return (
    <KeyboardAvoidingView enabled={Platform.OS === "ios"} behavior="padding">
      <Text className="text-ink text-[22px] font-bold tracking-tight mb-1">
        Event details
      </Text>
      <Text className="text-[#5F5C66] text-[14px] mb-5">Fill in the key information.</Text>

      <FormInput
        label="Event title (optional)"
        placeholder='e.g. "Priya & Arjun Wedding"'
        value={details.title}
        onChangeText={(v) => onChange("title", v)}
      />

      <DatePickerField
        label="Event date *"
        value={details.eventDate}
        onChange={onDateChange}
        error={errors.eventDate}
        minimumDate={tomorrow}
      />

      <DatePickerField
        label="Start time (optional)"
        value={details.startTime}
        onChange={onTimeChange}
        mode="time"
      />

      {/* Location Input with Map Pin Drop CTA */}
      <View className="mb-4">
        <Text className="text-[#5F5C66] text-[13px] font-semibold mb-1.5">Venue *</Text>
        <TouchableOpacity
          onPress={() => setShowLocationPicker(true)}
          accessibilityRole="button"
          accessibilityLabel={hasCoords ? `Venue: ${details.location}. Tap to change` : "Choose the venue on the map"}
          className={`bg-[#FFFFFF] border rounded-xl px-4 py-3 flex-row items-center gap-3 ${
            errors.location ? "border-[#C0354F]" : "border-[#E6E3DD]"
          }`}
        >
          <AppIcon name="map-pin" size={16} color={hasCoords ? "#D23A5F" : "#8E8B95"} />
          <View className="flex-1">
            {hasCoords ? (
              <>
                <Text className="text-ink text-[15px]" numberOfLines={2}>
                  {details.location}
                </Text>
                <Text className="text-[#1E7F55] text-[12px] mt-0.5">Pinned on map · tap to change</Text>
              </>
            ) : (
              <Text className="text-[#A4A1A9] text-[15px]">Search for the venue or pin it on the map</Text>
            )}
          </View>
          <AppIcon name="chevron-right" size={16} color="#8E8B95" />
        </TouchableOpacity>
        {errors.location && (
          <Text className="text-[#C0354F] text-[12px] mt-1">{errors.location}</Text>
        )}
        <Text className="text-[#8E8B95] text-[12px] mt-1">
          The exact pin lets us match you with vendors who serve that area.
        </Text>
      </View>

      <LocationPickerModal
        visible={showLocationPicker}
        mode="VENUE_PIN"
        initialAddress={details.location}
        initialLatitude={details.latitude}
        initialLongitude={details.longitude}
        onClose={() => setShowLocationPicker(false)}
        onSelect={(res) => {
          onLocationSelect(res.address, res.latitude, res.longitude);
        }}
      />
      <View className="flex-row gap-3">
        <View className="flex-1">
          <FormInput
            label="Guest count"
            placeholder="100"
            value={details.guestCount}
            onChangeText={(v) => onChange("guestCount", v)}
            keyboardType="number-pad"
          />
        </View>
        <View className="flex-1">
          <FormInput
            label="Budget min (₹)"
            placeholder="50000"
            value={details.budgetMin}
            onChangeText={(v) => onChange("budgetMin", v)}
            keyboardType="number-pad"
          />
        </View>
      </View>
      <FormInput
        label="Budget max (₹)"
        placeholder="200000"
        value={details.budgetMax}
        onChangeText={(v) => onChange("budgetMax", v)}
        keyboardType="number-pad"
      />

      {/* Requirements — plain TextInput (multi-line) */}
      <View className="mb-4">
        <Text className="text-[#5F5C66] text-[13px] font-semibold mb-1.5">Special requirements</Text>
        <View className="bg-[#FFFFFF] border border-[#E6E3DD] rounded-xl px-4 py-3 min-h-[88px]">
          <TextInput
            value={details.requirements}
            onChangeText={(v) => onChange("requirements", v)}
            placeholder="Any specific requests or notes..."
            placeholderTextColor="#A4A1A9"
            multiline
            textAlignVertical="top"
            className="text-ink text-[14px] leading-[20px]"
            style={{ minHeight: 64 }}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

// ─── Step 3 — Services picker ─────────────────────────────────────────────────

function ServicesStep({
  categories,
  selected,
  onToggle,
  loadingCategories,
}: {
  categories: ServiceCategory[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  loadingCategories: boolean;
}) {
  if (loadingCategories) {
    return (
      <View className="items-center py-12">
        <ActivityIndicator color="#D23A5F" />
      </View>
    );
  }

  return (
    <View>
      <Text className="text-ink text-[22px] font-bold tracking-tight mb-1">
        Services needed
      </Text>
      <Text className="text-[#5F5C66] text-[14px] mb-5">
        Select all that apply. You can add more later.
      </Text>
      <View className="flex-row flex-wrap gap-2.5">
        {categories.map((cat) => {
          const active = selected.has(cat.id);
          return (
            <TouchableOpacity
              key={cat.id}
              onPress={() => onToggle(cat.id)}
              activeOpacity={0.78}
              className={`flex-row items-center gap-2 px-3.5 py-2.5 rounded-2xl border ${
                active
                  ? "bg-[#18171C] border-[#18171C]"
                  : "bg-[#FFFFFF] border-[#E6E3DD]"
              }`}
            >
              <AppIcon
                name={(cat.icon as any) || "briefcase"}
                size={14}
                color={active ? "#FFFFFF" : "#5F5C66"}
              />
              <Text
                className={`text-[13px] font-semibold ${
                  active ? "text-white" : "text-[#5F5C66]"
                }`}
              >
                {cat.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {selected.size > 0 && (
        <Text className="text-[#A86E00] text-[13px] font-semibold mt-4">
          {selected.size} selected
        </Text>
      )}
    </View>
  );
}

// ─── Step 4 — Review ──────────────────────────────────────────────────────────

function ReviewStep({
  eventType,
  details,
  selectedCategories,
  categories,
}: {
  eventType: EventType;
  details: Details;
  selectedCategories: Set<string>;
  categories: ServiceCategory[];
}) {
  const meta = EVENT_TYPE_META[eventType];
  const selectedNames = categories
    .filter((c) => selectedCategories.has(c.id))
    .map((c) => c.name);

  function Row({ label, value }: { label: string; value: string }) {
    return (
      <View className="flex-row justify-between py-2.5 border-b border-[#E6E3DD]">
        <Text className="text-[#5F5C66] text-[13px]">{label}</Text>
        <Text className="text-ink text-[13px] font-medium flex-1 text-right ml-4" numberOfLines={2}>
          {value}
        </Text>
      </View>
    );
  }

  return (
    <View>
      <Text className="text-ink text-[22px] font-bold tracking-tight mb-1">Review & confirm</Text>
      <Text className="text-[#5F5C66] text-[14px] mb-5">Double-check your event details.</Text>

      <View className="bg-[#FFFFFF] border border-[#E6E3DD] rounded-2xl px-4 py-2 mb-4">
        <Row label="Type" value={meta.label} />
        {details.title ? <Row label="Title" value={details.title} /> : null}
        <Row label="Date" value={details.eventDate ? details.eventDate.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "long", year: "numeric" }) : "—"} />
        {details.startTime ? <Row label="Start time" value={details.startTime.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })} /> : null}
        <Row label="Location" value={details.location} />
        {details.guestCount ? <Row label="Guest count" value={details.guestCount} /> : null}
        {details.budgetMin || details.budgetMax ? (
          <Row
            label="Budget"
            value={`₹${details.budgetMin || "—"} – ₹${details.budgetMax || "—"}`}
          />
        ) : null}
        {selectedNames.length > 0 ? (
          <Row label="Services" value={selectedNames.join(", ")} />
        ) : null}
        {details.requirements ? (
          <View className="py-2.5">
            <Text className="text-[#5F5C66] text-[13px] mb-1">Requirements</Text>
            <Text className="text-ink text-[13px]">{details.requirements}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function CreateEventScreen() {
  const router = useRouter();

  const [step, setStep] = useState<Step>("type");
  const [eventType, setEventType] = useState<EventType | null>(null);
  const [details, setDetails] = useState<Details>({
    title: "",
    eventDate: null,
    startTime: null,
    location: "",
    latitude: null,
    longitude: null,
    guestCount: "",
    budgetMin: "",
    budgetMax: "",
    requirements: "",
  });
  const [detailErrors, setDetailErrors] = useState<Partial<Record<keyof Details, string>>>({});
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [selectedServices, setSelectedServices] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    eventsApi.listCategories()
      .then(setCategories)
      .finally(() => setLoadingCategories(false));
  }, []);

  function setDetail<K extends keyof Details>(k: K, v: Details[K]) {
    setDetails((p) => ({ ...p, [k]: v }));
    if (detailErrors[k]) setDetailErrors((p) => ({ ...p, [k]: undefined }));
  }

  const handleLocationSelect = useCallback(
    (address: string, latitude: number, longitude: number) => {
      setDetails((p) => ({ ...p, location: address, latitude, longitude }));
      setDetailErrors((p) => ({ ...p, location: undefined }));
    },
    []
  );

  function parseOptionalInt(raw: string): number | undefined {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    const n = parseInt(trimmed, 10);
    return Number.isNaN(n) ? undefined : n;
  }

  function toggleService(id: string) {
    setSelectedServices((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function validateDetails(): boolean {
    const errs: Partial<Record<keyof Details, string>> = {};
    if (!details.eventDate) {
      errs.eventDate = "Date is required";
    }
    if (
      !details.location.trim() ||
      typeof details.latitude !== "number" ||
      typeof details.longitude !== "number"
    ) {
      errs.location = "Please choose the venue on the map";
    }
    setDetailErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function goNext() {
    if (step === "type") {
      if (!eventType) {
        Alert.alert("Choose a type", "Please select an event type to continue.");
        return;
      }
      setStep("details");
    } else if (step === "details") {
      if (!validateDetails()) return;
      setStep("services");
    } else if (step === "services") {
      const min = parseOptionalInt(details.budgetMin);
      const max = parseOptionalInt(details.budgetMax);
      if (min !== undefined && max !== undefined && min > max) {
        Alert.alert("Check your budget", "The minimum budget can't be more than the maximum budget.");
        return;
      }
      setStep("review");
    }
  }

  function goBack() {
    const prev: Record<Step, Step | null> = {
      type: null,
      details: "type",
      services: "details",
      review: "services",
    };
    const p = prev[step];
    if (p) setStep(p);
    else router.back();
  }

  async function handleSubmit() {
    if (!eventType || !details.eventDate) return;
    setSubmitting(true);
    try {
      const guestCount = parseOptionalInt(details.guestCount);
      const budgetMin = parseOptionalInt(details.budgetMin);
      const budgetMax = parseOptionalInt(details.budgetMax);
      if (budgetMin !== undefined && budgetMax !== undefined && budgetMin > budgetMax) {
        Alert.alert("Check your budget", "The minimum budget can't be more than the maximum budget.");
        setStep("services");
        return;
      }
      const payload = {
        type: eventType,
        title: details.title.trim() || undefined,
        eventDate: details.eventDate.toISOString(),
        startTime: details.startTime
          ? details.startTime.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
          : undefined,
        location: details.location.trim(),
        ...(typeof details.latitude === "number" && Number.isFinite(details.latitude)
          ? { latitude: details.latitude }
          : {}),
        ...(typeof details.longitude === "number" && Number.isFinite(details.longitude)
          ? { longitude: details.longitude }
          : {}),
        ...(guestCount !== undefined ? { guestCount } : {}),
        ...(budgetMin !== undefined ? { budgetMin } : {}),
        ...(budgetMax !== undefined ? { budgetMax } : {}),
        requirements: details.requirements.trim() || undefined,
        serviceCategories: selectedServices.size > 0 ? Array.from(selectedServices) : undefined,
      };

      const event = await eventsApi.create(payload);
      Alert.alert("Event created", "We'll start matching you with vendors for the services you picked.", [
        { text: "View event", onPress: () => router.replace(`/events/${event.id}` as any) },
      ]);
    } catch (err: any) {
      const serverMessage = err?.response?.data?.message;
      const message =
        typeof serverMessage === "string" && serverMessage.length > 0
          ? serverMessage
          : (err?.message ?? "Could not create event.");
      Alert.alert("Error", message);
    } finally {
      setSubmitting(false);
    }
  }

  const isLast = step === "review";

  return (
    <View className="flex-1 bg-[#F6F5F2]">
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1">
        {/* Nav bar */}
        <View className="flex-row items-center px-5 pt-4 pb-2">
          <TouchableOpacity
            onPress={goBack}
            className="w-9 h-9 rounded-full bg-[#FFFFFF] border border-[#E6E3DD] items-center justify-center mr-3"
          >
            <AppIcon name="arrow-left" size={16} color="#18171C" />
          </TouchableOpacity>
          <Text className="text-ink text-[16px] font-bold flex-1">Create event</Text>
          <Text className="text-[#5F5C66] text-[12px]">
            Step {STEPS.indexOf(step) + 1} / {STEPS.length}
          </Text>
        </View>

        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <StepBar current={step} />

          {step === "type" && (
            <TypeStep selected={eventType} onSelect={setEventType} />
          )}
          {step === "details" && (
            <DetailsStep
              details={details}
              onDateChange={(d) => setDetails((p) => ({ ...p, eventDate: d }))}
              onTimeChange={(d) => setDetails((p) => ({ ...p, startTime: d }))}
              onChange={setDetail}
              onLocationSelect={handleLocationSelect}
              errors={detailErrors}
            />
          )}
          {step === "services" && (
            <ServicesStep
              categories={categories}
              selected={selectedServices}
              onToggle={toggleService}
              loadingCategories={loadingCategories}
            />
          )}
          {step === "review" && eventType && (
            <ReviewStep
              eventType={eventType}
              details={details}
              selectedCategories={selectedServices}
              categories={categories}
            />
          )}

          <View className="mt-6">
            <Button
              label={isLast ? "Create Event" : "Continue"}
              onPress={isLast ? handleSubmit : goNext}
              fullWidth
              size="lg"
              loading={submitting}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
