import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Linking,
  Share,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";
import { AppIcon } from "@/components/ui/pro-icon";
import {
  eventsApi,
  type Event,
  type ServiceCategory,
  EVENT_TYPE_META,
  EVENT_STATUS_META,
} from "@/lib/events.api";
import {
  guestsApi,
  type Guest,
  generateInvitationMessage,
} from "@/lib/guests.api";
import { reviewsApi } from "@/lib/reviews.api";
import { giftsApi } from "@/lib/gifts.api";
import { VenueMapCard } from "@/components/map/venue-map-card";
import { LocationPickerModal } from "@/components/map/location-picker-modal";
import { PUBLIC_WEB_URL } from "@/lib/api";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function InfoRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View className="flex-row items-start gap-3 py-3 border-b border-[#E6E3DD]">
      <View className="w-8 h-8 rounded-lg bg-[#F1EFEB] items-center justify-center mt-0.5">
        <AppIcon name={icon as any} size={14} color="#5F5C66" />
      </View>
      <View className="flex-1">
        <Text className="text-[#5F5C66] text-[12px] font-semibold">{label}</Text>
        <Text className="text-ink text-[14px] mt-0.5">{value}</Text>
      </View>
    </View>
  );
}

function ServiceChip({ service }: { service: Event["services"][number] }) {
  return (
    <View className="flex-row items-center gap-1.5 bg-[#F1EFEB] border border-[#E6E3DD] rounded-full px-3 py-1.5">
      <AppIcon
        name={(service.category.icon as any) || "briefcase"}
        size={12}
        color="#5F5C66"
      />
      <Text className="text-ink text-[12px] font-medium">{service.category.name}</Text>
    </View>
  );
}

// ─── Status picker ────────────────────────────────────────────────────────────

const STATUSES = ["DRAFT", "PUBLISHED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;

export default function EventDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [showServicePicker, setShowServicePicker] = useState(false);
  const [addingService, setAddingService] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [showVenuePicker, setShowVenuePicker] = useState(false);

  // Guests & Invitations state
  const [guests, setGuests] = useState<Guest[]>([]);
  const [guestStats, setGuestStats] = useState({ total: 0, sent: 0, delivered: 0, pending: 0 });
  const [showAddGuestModal, setShowAddGuestModal] = useState(false);
  const [showInviteCardModal, setShowInviteCardModal] = useState(false);
  const [newGuestName, setNewGuestName] = useState("");
  const [newGuestPhone, setNewGuestPhone] = useState("");
  const [newGuestEmail, setNewGuestEmail] = useState("");
  const [savingGuest, setSavingGuest] = useState(false);
  const [guestLimit, setGuestLimit] = useState<number | null>(null);

  // Gift Circle state
  const [giftStats, setGiftStats] = useState<{ totalItems: number; claimedItems: number; totalCollectedAmount: number } | null>(null);

  // Reviews state
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [reviewProviderName, setReviewProviderName] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);

  const opacity = useSharedValue(0);
  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  const load = useCallback(async () => {
    try {
      const [ev, cats, guestRes] = await Promise.all([
        eventsApi.get(id),
        eventsApi.listCategories(),
        guestsApi.list(id).catch(() => ({
          guests: [],
          stats: { total: 0, sent: 0, delivered: 0, pending: 0 },
          eventTitle: null,
          eventType: "",
          guestLimit: null,
        })),
      ]);
      setEvent(ev);
      setCategories(cats);
      setGuests(guestRes.guests);
      setGuestLimit(guestRes.guestLimit ?? null);
      setGuestStats(guestRes.stats);
      giftsApi.getCircle(id).then((g) => setGiftStats(g.stats)).catch(() => null);
      opacity.value = withTiming(1, { duration: 300 });
    } catch {
      Alert.alert("Error", "Could not load event.");
      router.back();
    }
  }, [id]);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  async function handleAddGuest() {
    if (!newGuestName.trim() || !event) return;
    setSavingGuest(true);
    try {
      const added = await guestsApi.add(event.id, {
        name: newGuestName.trim(),
        phone: newGuestPhone.trim() || undefined,
        email: newGuestEmail.trim() || undefined,
      });
      setGuests((prev) => [added, ...prev]);
      setGuestStats((prev) => ({
        ...prev,
        total: prev.total + 1,
        pending: prev.pending + 1,
      }));
      setNewGuestName("");
      setNewGuestPhone("");
      setNewGuestEmail("");
      setShowAddGuestModal(false);
    } catch (err: any) {
      if (err?.response?.data?.code === "PLAN_LIMIT_REACHED") {
        setShowAddGuestModal(false);
        Alert.alert("Guest limit reached", err.response.data.message, [
          { text: "Not now", style: "cancel" },
          { text: "See Celebrate Club", onPress: () => router.push("/subscriptions" as any) },
        ]);
      } else {
        Alert.alert("Error", err?.response?.data?.message ?? "Could not add guest.");
      }
    } finally {
      setSavingGuest(false);
    }
  }

  async function handleDeleteGuest(guestId: string, guestName: string) {
    Alert.alert("Remove Guest", `Remove "${guestName}" from guest list?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            await guestsApi.delete(guestId);
            setGuests((prev) => prev.filter((g) => g.id !== guestId));
            setGuestStats((prev) => ({
              ...prev,
              total: Math.max(0, prev.total - 1),
            }));
          } catch {
            Alert.alert("Error", "Could not remove guest.");
          }
        },
      },
    ]);
  }

  async function handleSendWhatsApp(guest: Guest) {
    if (!event) return;
    if (!guest.phone) {
      Alert.alert("Missing Phone", "Please provide a phone number for this guest to send WhatsApp invitations.");
      return;
    }

    let cleanPhone = guest.phone.replace(/[^0-9]/g, "");
    if (cleanPhone.length === 10) {
      cleanPhone = "91" + cleanPhone;
    }
    const registryUrl = `${PUBLIC_WEB_URL}/registry/${event.id}`;
    const message = generateInvitationMessage(event, undefined, guest.name, registryUrl);

    try {
      await guestsApi.recordInvite(guest.id, "WHATSAPP");
      setGuests((prev) =>
        prev.map((g) =>
          g.id === guest.id
            ? { ...g, invitationStatus: "SENT", invitationChannel: "WHATSAPP", invitedAt: new Date().toISOString() }
            : g
        )
      );
      setGuestStats((prev) => ({
        ...prev,
        sent: prev.sent + (guest.invitationStatus === "PENDING" ? 1 : 0),
        pending: Math.max(0, prev.pending - (guest.invitationStatus === "PENDING" ? 1 : 0)),
      }));
    } catch (err) {
      console.warn("Failed recording invite status", err);
    }

    const appUrl = `whatsapp://send?phone=${cleanPhone}&text=${encodeURIComponent(message)}`;
    Linking.canOpenURL(appUrl)
      .then((supported) => {
        if (supported) {
          Linking.openURL(appUrl);
        } else {
          Linking.openURL(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`);
        }
      })
      .catch(() => {
        Linking.openURL(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`);
      });
  }

  async function handleSendSms(guest: Guest) {
    if (!event) return;
    if (!guest.phone) {
      Alert.alert("Missing Phone", "Please provide a phone number for this guest.");
      return;
    }
    const registryUrl = `${PUBLIC_WEB_URL}/registry/${event.id}`;
    const message = generateInvitationMessage(event, undefined, guest.name, registryUrl);
    try {
      await guestsApi.recordInvite(guest.id, "SMS");
      setGuests((prev) =>
        prev.map((g) =>
          g.id === guest.id
            ? { ...g, invitationStatus: "SENT", invitationChannel: "SMS", invitedAt: new Date().toISOString() }
            : g
        )
      );
    } catch {}
    Linking.openURL(`sms:${guest.phone}?body=${encodeURIComponent(message)}`);
  }

  async function handleShareCard() {
    if (!event) return;
    const registryUrl = `${PUBLIC_WEB_URL}/registry/${event.id}`;
    const msg = generateInvitationMessage(event, undefined, undefined, registryUrl);
    try {
      await Share.share({
        title: event.title || `${event.type} Invitation`,
        message: msg,
      });
    } catch {}
  }

  function openReviewModal(
    bookingId: string,
    providerName: string,
    existingReview?: { id: string; rating: number; comment?: string | null } | null
  ) {
    setReviewBookingId(bookingId);
    setReviewProviderName(providerName);
    if (existingReview) {
      setEditingReviewId(existingReview.id);
      setReviewRating(existingReview.rating);
      setReviewComment(existingReview.comment || "");
    } else {
      setEditingReviewId(null);
      setReviewRating(5);
      setReviewComment("");
    }
    setShowReviewModal(true);
  }

  async function handleSubmitReview() {
    if (!reviewBookingId) return;
    setSubmittingReview(true);
    try {
      if (editingReviewId) {
        await reviewsApi.updateReview(editingReviewId, {
          rating: reviewRating,
          comment: reviewComment.trim() || undefined,
        });
      } else {
        await reviewsApi.createReview({
          bookingId: reviewBookingId,
          rating: reviewRating,
          comment: reviewComment.trim() || undefined,
        });
      }
      setShowReviewModal(false);
      await load();
    } catch (err: any) {
      Alert.alert("Error", err?.response?.data?.message || "Could not submit review.");
    } finally {
      setSubmittingReview(false);
    }
  }

  async function handleDeleteReview(reviewId: string) {
    Alert.alert("Delete Review", "Are you sure you want to delete your review?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await reviewsApi.deleteReview(reviewId);
            await load();
          } catch {
            Alert.alert("Error", "Could not delete review.");
          }
        },
      },
    ]);
  }

  async function handleAddService(categoryId: string) {
    if (!event) return;
    setAddingService(true);
    try {
      await eventsApi.addService(event.id, categoryId);
      const updated = await eventsApi.get(event.id);
      setEvent(updated);
      setShowServicePicker(false);
    } catch (err: any) {
      Alert.alert("Error", err?.response?.data?.message ?? "Could not add service.");
    } finally {
      setAddingService(false);
    }
  }

  async function handleRemoveService(categoryId: string, categoryName: string) {
    if (!event) return;
    Alert.alert("Remove service", `Remove "${categoryName}" from this event?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            await eventsApi.removeService(event.id, categoryId);
            const updated = await eventsApi.get(event.id);
            setEvent(updated);
          } catch (err: any) {
            Alert.alert("Can't remove service", err?.response?.data?.message ?? "Could not remove service.");
          }
        },
      },
    ]);
  }

  async function handleStatusChange(status: typeof STATUSES[number]) {
    if (!event) return;
    setUpdatingStatus(true);
    try {
      const updated = await eventsApi.update(event.id, { status });
      setEvent(updated);
    } catch (err: any) {
      Alert.alert("Error", err?.response?.data?.message ?? "Could not update status.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  function confirmDelete() {
    if (!event) return;
    Alert.alert(
      "Delete event",
      "This will permanently delete the event and all associated data.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await eventsApi.delete(event.id);
              router.back();
            } catch (err: any) {
              Alert.alert("Can't delete event", err?.response?.data?.message ?? "Could not delete event.");
            }
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <View className="flex-1 bg-[#F6F5F2] items-center justify-center">
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color="#D23A5F" />
      </View>
    );
  }

  if (!event) return null;

  // Reviews open on the day of the event
  const eventDayReached =
    new Date().toLocaleDateString("en-CA") >= new Date(event.eventDate).toLocaleDateString("en-CA");

  const typeMeta = EVENT_TYPE_META[event.type];
  const statusMeta = EVENT_STATUS_META[event.status];

  // Categories not yet added to this event
  const addedCategoryIds = new Set(event.services.map((s) => s.categoryId));
  const availableCategories = categories.filter((c) => !addedCategoryIds.has(c.id));

  return (
    <View className="flex-1 bg-[#F6F5F2]">
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1">
        {/* Top nav */}
        <View className="flex-row items-center px-5 pt-4 pb-2">
          <TouchableOpacity
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-[#FFFFFF] border border-[#E6E3DD] items-center justify-center mr-3"
          >
            <AppIcon name="arrow-left" size={16} color="#18171C" />
          </TouchableOpacity>
          <Text className="text-ink text-[16px] font-bold flex-1" numberOfLines={1}>
            {event.title || typeMeta.label}
          </Text>
          <TouchableOpacity
            onPress={confirmDelete}
            className="w-9 h-9 rounded-full bg-[#FFFFFF] border border-[#E6E3DD] items-center justify-center"
          >
            <AppIcon name="trash-2" size={15} color="#C0354F" />
          </TouchableOpacity>
        </View>

        <Animated.ScrollView
          style={animStyle}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#D23A5F" />
          }
        >
          {/* Hero card */}
          <View className="bg-[#FFFFFF] border border-[#E6E3DD] rounded-2xl p-5 mb-4">
            <View className="w-12 h-12 rounded-xl bg-[#FBE9EE] items-center justify-center mb-3">
              <AppIcon name={typeMeta.icon} size={22} color="#D23A5F" />
            </View>
            <Text className="text-ink text-[22px] font-bold tracking-tight">
              {event.title || typeMeta.label}
            </Text>
            <Text className="text-[#5F5C66] text-[13px] mt-0.5">{typeMeta.label}</Text>
            <View className="flex-row items-center gap-2 mt-3">
              <View
                style={{ backgroundColor: statusMeta.bg }}
                className="px-3 py-1.5 rounded-full"
              >
                <Text style={{ color: statusMeta.text }} className="text-[12px] font-semibold">
                  {statusMeta.label}
                </Text>
              </View>
              {updatingStatus && <ActivityIndicator size="small" color="#D23A5F" />}
            </View>
          </View>

          {/* Status actions */}
          <View className="bg-[#FFFFFF] border border-[#E6E3DD] rounded-2xl p-4 mb-4">
            <Text className="text-[#5F5C66] text-[12px] font-semibold mb-3">
              Update status
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {STATUSES.filter((s) => s !== event.status).map((s) => {
                const sm = EVENT_STATUS_META[s];
                return (
                  <TouchableOpacity
                    key={s}
                    onPress={() => handleStatusChange(s)}
                    disabled={updatingStatus}
                    style={{ backgroundColor: sm.bg }}
                    className="px-3 py-1.5 rounded-full"
                  >
                    <Text style={{ color: sm.text }} className="text-[12px] font-semibold">
                      {sm.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Info */}
          <View className="bg-[#FFFFFF] border border-[#E6E3DD] rounded-2xl px-4 py-1 mb-4">
            <InfoRow icon="calendar" label="Date" value={formatDate(event.eventDate)} />
            {event.startTime && (
              <InfoRow icon="clock" label="Start time" value={event.startTime} />
            )}
            <InfoRow icon="map-pin" label="Location" value={event.location} />
            {event.guestCount && (
              <InfoRow icon="users" label="Guest count" value={`${event.guestCount} guests`} />
            )}
            {(event.budgetMin || event.budgetMax) && (
              <InfoRow
                icon="indian-rupee"
                label="Budget"
                value={`₹${event.budgetMin?.toLocaleString("en-IN") ?? "—"} – ₹${
                  event.budgetMax?.toLocaleString("en-IN") ?? "—"
                }`}
              />
            )}
            {event.requirements && (
              <View className="py-3">
                <Text className="text-[#5F5C66] text-[12px] font-semibold mb-1">
                  Requirements
                </Text>
                <Text className="text-ink text-[14px] leading-[20px]">
                  {event.requirements}
                </Text>
              </View>
            )}
          </View>

          {/* Celebration Venue & Navigation Card */}
          <VenueMapCard
            location={event.location}
            latitude={event.latitude}
            longitude={event.longitude}
            eventTitle={event.title || event.type}
            canEdit={event.status !== "COMPLETED" && event.status !== "CANCELLED"}
            onEditPress={() => setShowVenuePicker(true)}
          />

          {/* Venue Pin / Location Picker Modal */}
          <LocationPickerModal
            visible={showVenuePicker}
            mode="VENUE_PIN"
            initialAddress={event.location}
            initialLatitude={event.latitude ? parseFloat(String(event.latitude)) : null}
            initialLongitude={event.longitude ? parseFloat(String(event.longitude)) : null}
            onClose={() => setShowVenuePicker(false)}
            onSelect={async (res) => {
              try {
                const updated = await eventsApi.update(event.id, {
                  location: res.address,
                  latitude: res.latitude,
                  longitude: res.longitude,
                });
                setEvent(updated);
                Alert.alert("Venue Updated", "Celebration venue and map pin have been updated.");
              } catch (err: any) {
                Alert.alert("Error", err?.response?.data?.message || "Could not update location");
              }
            }}
          />

          {/* Services */}
          <View className="bg-[#FFFFFF] border border-[#E6E3DD] rounded-2xl p-4 mb-4">
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-[#5F5C66] text-[12px] font-semibold">
                Services ({event.services.length})
              </Text>
              {availableCategories.length > 0 && (
                <TouchableOpacity
                  onPress={() => setShowServicePicker((v) => !v)}
                  className="flex-row items-center gap-1"
                >
                  <AppIcon name="plus-circle" size={14} color="#D23A5F" />
                  <Text className="text-[#D23A5F] text-[12px] font-semibold">Add</Text>
                </TouchableOpacity>
              )}
            </View>

            {event.services.length === 0 ? (
              <Text className="text-[#8E8B95] text-[13px]">No services added yet.</Text>
            ) : (
              <View className="gap-2.5">
                {event.services.map((svc) => {
                  const booking = svc.lead?.booking;
                  const isBooked =
                    booking != null && ["CONFIRMED", "IN_PROGRESS", "COMPLETED"].includes(booking.status);
                  const provider = booking?.provider;

                  return (
                    <View
                      key={svc.id}
                      className="bg-[#F1EFEB] border border-[#E6E3DD] rounded-xl p-3"
                    >
                      <View className="flex-row items-center justify-between">
                        <View className="flex-row items-center gap-2 flex-1">
                          <View className="w-8 h-8 rounded-lg bg-[#FFFFFF] border border-[#E6E3DD] items-center justify-center">
                            <AppIcon
                              name={(svc.category.icon as any) || "briefcase"}
                              size={14}
                              color="#D23A5F"
                            />
                          </View>
                          <View className="flex-1">
                            <Text className="text-ink text-[14px] font-semibold">
                              {svc.category.name}
                            </Text>
                            {isBooked ? (
                              <View className="flex-row items-center gap-1.5 mt-0.5">
                                <View className="w-1.5 h-1.5 rounded-full bg-[#1E7F55]" />
                                <Text className="text-[#1E7F55] text-[12px] font-bold">
                                  Vendor booked
                                </Text>
                              </View>
                            ) : (
                              <View className="flex-row items-center gap-1.5 mt-0.5">
                                <View className="w-1.5 h-1.5 rounded-full bg-[#A86E00]" />
                                <Text className="text-[#A86E00] text-[12px] font-medium">
                                  Finding vendors…
                                </Text>
                              </View>
                            )}
                          </View>
                        </View>

                        {!isBooked && (
                          <TouchableOpacity
                            onPress={() => handleRemoveService(svc.categoryId, svc.category.name)}
                            className="w-7 h-7 rounded-full bg-[#FFFFFF] items-center justify-center border border-[#E6E3DD]"
                          >
                            <AppIcon name="x" size={13} color="#C0354F" />
                          </TouchableOpacity>
                        )}
                      </View>

                      {/* If booked, display the assigned provider card */}
                      {isBooked && provider && (
                        <View className="mt-2.5 pt-2.5 border-t border-[#E6E3DD] bg-[#FFFFFF] rounded-lg p-2.5">
                          <View className="flex-row items-center justify-between">
                            <View className="flex-1 mr-2">
                              <View className="flex-row items-center gap-1.5">
                                <Text className="text-[13px] font-bold text-ink" numberOfLines={1}>
                                  {provider.businessName}
                                </Text>
                                {(provider as any).isPro && (
                                  <View className="bg-[#18171C] px-1.5 py-0.5 rounded-md">
                                    <Text className="text-white text-[10px] font-bold">PRO</Text>
                                  </View>
                                )}
                              </View>
                              {provider.user.phone && (
                                <Text className="text-[12px] text-[#5F5C66] mt-0.5">
                                  {provider.user.phone}
                                </Text>
                              )}
                            </View>

                            <View className="flex-row items-center gap-2">
                              {provider.user.phone && (
                                <TouchableOpacity
                                  onPress={() => Linking.openURL(`tel:${provider.user.phone}`)}
                                  className="w-8 h-8 rounded-full bg-[#E6F4EC] items-center justify-center border border-[#1E7F55]/40"
                                >
                                  <AppIcon name="phone" size={13} color="#1E7F55" />
                                </TouchableOpacity>
                              )}
                              {provider.user.email && (
                                <TouchableOpacity
                                  onPress={() => Linking.openURL(`mailto:${provider.user.email}`)}
                                  className="w-8 h-8 rounded-full bg-[#F1EFEB] items-center justify-center border border-[#E6E3DD]"
                                >
                                  <AppIcon name="mail" size={13} color="#18171C" />
                                </TouchableOpacity>
                              )}
                            </View>
                          </View>

                          {booking.agreedPrice && (
                            <View className="mt-1.5 pt-1.5 border-t border-[#E6E3DD] flex-row items-center justify-between">
                              <Text className="text-[12px] text-[#5F5C66]">Agreed price</Text>
                              <Text className="text-[12px] font-bold text-[#A86E00]">
                                ₹{booking.agreedPrice.toLocaleString("en-IN")}
                              </Text>
                            </View>
                          )}

                          {/* Review Section */}
                          {booking.review ? (
                            <View className="mt-2.5 pt-2.5 border-t border-[#E6E3DD] bg-[#F1EFEB] rounded-xl p-2.5">
                              <View className="flex-row items-center justify-between">
                                <View className="flex-row items-center gap-1">
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <AppIcon
                                      key={star}
                                      name="star"
                                      size={12}
                                      color={star <= booking.review!.rating ? "#A86E00" : "#8E8B95"}
                                    />
                                  ))}
                                  <Text className="text-[12px] font-bold text-[#A86E00] ml-1">
                                    {booking.review.rating}/5
                                  </Text>
                                </View>
                                <View className="flex-row items-center gap-2">
                                  <TouchableOpacity
                                    onPress={() =>
                                      openReviewModal(booking.id, provider.businessName, booking.review)
                                    }
                                  >
                                    <Text className="text-[12px] font-semibold text-[#D23A5F]">Edit</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity onPress={() => handleDeleteReview(booking.review!.id)}>
                                    <AppIcon name="trash-2" size={12} color="#C0354F" />
                                  </TouchableOpacity>
                                </View>
                              </View>
                              {booking.review.comment ? (
                                <Text className="text-[12px] text-[#5F5C66] italic mt-1 leading-4">
                                  "{booking.review.comment}"
                                </Text>
                              ) : null}
                            </View>
                          ) : !eventDayReached ? (
                            <Text className="mt-2.5 pt-2.5 border-t border-[#E6E3DD] text-[12px] text-[#5F5C66] text-center">
                              You can rate this vendor after the event
                            </Text>
                          ) : (
                            <TouchableOpacity
                              onPress={() => openReviewModal(booking.id, provider.businessName)}
                              className="mt-2.5 pt-2.5 border-t border-[#E6E3DD] flex-row items-center justify-center gap-1.5 py-2 rounded-xl bg-[#F1EFEB]"
                            >
                              <AppIcon name="star" size={13} color="#A86E00" />
                              <Text className="text-[12px] font-semibold text-ink">
                                Rate this vendor
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}

            {/* Inline category picker */}
            {showServicePicker && (
              <View className="mt-4 pt-4 border-t border-[#E6E3DD]">
                <Text className="text-[#5F5C66] text-[12px] font-semibold mb-2.5">
                  Add service
                </Text>
                {addingService ? (
                  <ActivityIndicator color="#D23A5F" />
                ) : (
                  <View className="flex-row flex-wrap gap-2">
                    {availableCategories.map((cat) => (
                      <TouchableOpacity
                        key={cat.id}
                        onPress={() => handleAddService(cat.id)}
                        className="flex-row items-center gap-1.5 bg-[#F1EFEB] border border-[#E6E3DD] rounded-full px-3 py-1.5"
                      >
                        <AppIcon
                          name={(cat.icon as any) || "briefcase"}
                          size={12}
                          color="#D23A5F"
                        />
                        <Text className="text-ink text-[12px] font-medium">{cat.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Guests & Digital Invitations Section */}
          {/* Guests & Digital Invitations Section */}
          <View className="bg-[#FFFFFF] border border-[#E6E3DD] rounded-2xl p-5 mb-4">
            <View className="flex-row items-center justify-between mb-4">
              <View className="flex-row items-center gap-2.5">
                <View className="w-9 h-9 rounded-xl bg-[#F1EFEB] items-center justify-center">
                  <AppIcon name="users" size={17} color="#D23A5F" />
                </View>
                <View>
                  <Text className="text-ink text-[16px] font-bold">Guests</Text>
                  <Text className="text-[#5F5C66] text-[12px]">
                    {guestLimit != null
                      ? `${guests.length} of ${guestLimit} guests`
                      : `${guests.length} ${guests.length === 1 ? "guest" : "guests"} total`}{" "}
                    • {guestStats.sent} invited
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setShowInviteCardModal(true)}
                className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#D23A5F]"
              >
                <AppIcon name="mail" size={12} color="#FFFFFF" />
                <Text className="text-white text-[12px] font-semibold">Invitation</Text>
              </TouchableOpacity>
            </View>

            {/* Quick Status Chips */}
            <View className="flex-row items-center gap-2 mb-4">
              <View className="flex-1 bg-[#F1EFEB] border border-[#E6E3DD] rounded-xl p-2.5 items-center">
                <Text className="text-[#5F5C66] text-[12px] font-semibold">Total</Text>
                <Text className="text-ink text-[16px] font-bold mt-0.5">{guests.length}</Text>
              </View>
              <View className="flex-1 bg-[#E6F4EC] border border-[#E6F4EC] rounded-xl p-2.5 items-center">
                <Text className="text-[#1E7F55] text-[12px] font-semibold">Invited</Text>
                <Text className="text-[#1E7F55] text-[16px] font-bold mt-0.5">{guestStats.sent}</Text>
              </View>
              <View className="flex-1 bg-[#FDF3DE] border border-[#FDF3DE] rounded-xl p-2.5 items-center">
                <Text className="text-[#A86E00] text-[12px] font-semibold">Pending</Text>
                <Text className="text-[#A86E00] text-[16px] font-bold mt-0.5">{guestStats.pending}</Text>
              </View>
            </View>

            {/* Guest list or empty */}
            {guests.length === 0 ? (
              <View className="py-6 items-center">
                <View className="w-12 h-12 rounded-full bg-[#F1EFEB] items-center justify-center mb-2">
                  <AppIcon name="user-plus" size={22} color="#D23A5F" />
                </View>
                <Text className="text-ink text-[14px] font-semibold">No guests added yet</Text>
                <Text className="text-[#5F5C66] text-[12px] text-center mt-1 px-4 leading-4">
                  Add friends and family to send customized digital invitations via WhatsApp or SMS in one tap!
                </Text>
              </View>
            ) : (
              <View className="divide-y divide-[#E6E3DD]">
                {guests.map((guest) => (
                  <View key={guest.id} className="py-3 flex-row items-center justify-between">
                    <View className="flex-row items-center gap-3 flex-1 mr-2">
                      <View className="w-9 h-9 rounded-full bg-[#F1EFEB] items-center justify-center border border-[#E6E3DD]">
                        <Text className="text-ink text-[13px] font-bold">
                          {guest.name.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View className="flex-1">
                        <Text className="text-ink text-[14px] font-semibold" numberOfLines={1}>
                          {guest.name}
                        </Text>
                        <Text className="text-[#5F5C66] text-[12px]" numberOfLines={1}>
                          {guest.phone || guest.email || "No contact number"}
                        </Text>
                      </View>
                    </View>

                    <View className="flex-row items-center gap-1.5">
                      {/* Status tag */}
                      <View
                        className={`px-2 py-0.5 rounded-full ${
                          guest.invitationStatus === "SENT"
                            ? "bg-[#E6F4EC]"
                            : "bg-[#FDF3DE]"
                        }`}
                      >
                        <Text
                          className={`text-[12px] font-bold ${
                            guest.invitationStatus === "SENT"
                              ? "text-[#1E7F55]"
                              : "text-[#A86E00]"
                          }`}
                        >
                          {guest.invitationStatus}
                        </Text>
                      </View>

                      {/* WhatsApp invite trigger */}
                      <TouchableOpacity
                        onPress={() => handleSendWhatsApp(guest)}
                        className="w-8 h-8 rounded-full bg-[#25D366] items-center justify-center"
                        accessibilityLabel="Send WhatsApp"
                      >
                        <AppIcon name="message-circle" size={14} color="#FFFFFF" />
                      </TouchableOpacity>

                      {/* SMS invite trigger */}
                      <TouchableOpacity
                        onPress={() => handleSendSms(guest)}
                        className="w-8 h-8 rounded-full bg-[#F1EFEB] items-center justify-center border border-[#E6E3DD]"
                        accessibilityLabel="Send SMS"
                      >
                        <AppIcon name="send" size={13} color="#18171C" />
                      </TouchableOpacity>

                      {/* Delete button */}
                      <TouchableOpacity
                        onPress={() => handleDeleteGuest(guest.id, guest.name)}
                        className="w-8 h-8 rounded-full bg-[#F1EFEB] items-center justify-center border border-[#E6E3DD]"
                        accessibilityLabel="Remove guest"
                      >
                        <AppIcon name="x" size={14} color="#C0354F" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* Add guest trigger button */}
            <TouchableOpacity
              onPress={() => setShowAddGuestModal(true)}
              className="mt-3 flex-row items-center justify-center gap-2 py-3 rounded-xl bg-[#D23A5F]"
            >
              <AppIcon name="plus" size={15} color="#FFFFFF" />
              <Text className="text-white text-[13px] font-bold">Add guest</Text>
            </TouchableOpacity>
          </View>

          {/* Gift Circle & Registry Section */}
          <View className="bg-[#FFFFFF] border border-[#E6E3DD] rounded-2xl p-5 mb-4">
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-row items-center gap-2.5">
                <View className="w-10 h-10 rounded-xl bg-[#F1EFEB] border border-[#E6E3DD] items-center justify-center">
                  <AppIcon name="gift" size={18} color="#A86E00" />
                </View>
                <View>
                  <Text className="text-ink text-[16px] font-bold">Gift registry</Text>
                  <Text className="text-[#5F5C66] text-[12px]">
                    {giftStats ? `${giftStats.totalItems} items • ₹${giftStats.totalCollectedAmount.toLocaleString("en-IN")} raised` : "Wishlist, cash funds & guest blessings"}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => router.push({ pathname: "/events/gift-circle", params: { id: event.id } } as any)}
                className="flex-row items-center gap-1 px-3 py-1.5 rounded-full bg-[#D23A5F]"
                activeOpacity={0.8}
              >
                <Text className="text-white text-[12px] font-bold">Open registry</Text>
                <AppIcon name="chevron-right" size={13} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <Text className="text-[#5F5C66] text-[13px] leading-[18px]">
              Curate your dream celebration wishlist, set up group cash funds, and invite guests to pledge gifts or share warm blessings!
            </Text>

            <View className="flex-row items-center gap-2 mt-3 pt-3 border-t border-[#E6E3DD]">
              <View className="flex-1 bg-[#F1EFEB] border border-[#E6E3DD] rounded-xl p-2.5 items-center">
                <Text className="text-[#5F5C66] text-[12px] font-bold">Items</Text>
                <Text className="text-ink text-[15px] font-bold mt-0.5">{giftStats?.totalItems ?? 0}</Text>
              </View>
              <View className="flex-1 bg-[#E6F4EC] border border-[#E6F4EC] rounded-xl p-2.5 items-center">
                <Text className="text-[#1E7F55] text-[12px] font-bold">Claimed</Text>
                <Text className="text-[#1E7F55] text-[15px] font-bold mt-0.5">{giftStats?.claimedItems ?? 0}</Text>
              </View>
              <View className="flex-1 bg-[#F1EFEB] border border-[#E6E3DD] rounded-xl p-2.5 items-center">
                <Text className="text-[#A86E00] text-[12px] font-bold">Raised</Text>
                <Text className="text-[#A86E00] text-[15px] font-bold mt-0.5">₹{(giftStats?.totalCollectedAmount ?? 0).toLocaleString("en-IN")}</Text>
              </View>
            </View>
          </View>
        </Animated.ScrollView>

        {/* Modal 1: Add Guest Modal */}
        <Modal
          visible={showAddGuestModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowAddGuestModal(false)}
          statusBarTranslucent
        >
          <KeyboardAvoidingView
            behavior="padding"
            className="flex-1 bg-black/45 justify-end"
          >
            <View className="bg-[#FFFFFF] border-t border-[#E6E3DD] rounded-t-3xl max-h-[90%]">
             <ScrollView
              contentContainerStyle={{ padding: 24 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
             >
              <View className="flex-row items-center justify-between mb-4">
                <Text className="text-ink text-[18px] font-bold">Add a guest</Text>
                <TouchableOpacity
                  onPress={() => setShowAddGuestModal(false)}
                  className="w-8 h-8 rounded-full bg-[#F1EFEB] items-center justify-center border border-[#E6E3DD]"
                >
                  <AppIcon name="x" size={16} color="#5F5C66" />
                </TouchableOpacity>
              </View>

              <Text className="text-[#5F5C66] text-[12px] font-medium mb-1">
                Full Name *
              </Text>
              <TextInput
                value={newGuestName}
                onChangeText={setNewGuestName}
                placeholder="e.g. Ramesh Kumar"
                placeholderTextColor="#A4A1A9"
                className="bg-[#F1EFEB] border border-[#E6E3DD] rounded-xl px-4 py-3 text-[14px] text-ink mb-3"
              />

              <Text className="text-[#5F5C66] text-[12px] font-medium mb-1">
                Phone Number (for WhatsApp / SMS)
              </Text>
              <TextInput
                value={newGuestPhone}
                onChangeText={setNewGuestPhone}
                placeholder="e.g. 9876543210"
                keyboardType="phone-pad"
                placeholderTextColor="#A4A1A9"
                className="bg-[#F1EFEB] border border-[#E6E3DD] rounded-xl px-4 py-3 text-[14px] text-ink mb-3"
              />

              <Text className="text-[#5F5C66] text-[12px] font-medium mb-1">
                Email Address (optional)
              </Text>
              <TextInput
                value={newGuestEmail}
                onChangeText={setNewGuestEmail}
                placeholder="e.g. ramesh@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                placeholderTextColor="#A4A1A9"
                className="bg-[#F1EFEB] border border-[#E6E3DD] rounded-xl px-4 py-3 text-[14px] text-ink mb-5"
              />

              <TouchableOpacity
                onPress={handleAddGuest}
                disabled={savingGuest || !newGuestName.trim()}
                className={`py-3.5 rounded-xl items-center justify-center ${
                  savingGuest || !newGuestName.trim() ? "bg-[#ECEAE6]" : "bg-[#D23A5F]"
                }`}
              >
                {savingGuest ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text className="text-ink font-bold text-[14px]">Add guest</Text>
                )}
              </TouchableOpacity>
             </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Modal 2: Digital Invitation Card Preview */}
        <Modal
          visible={showInviteCardModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowInviteCardModal(false)}
        >
          <View className="flex-1 bg-black/45 justify-center items-center px-4">
            <View className="w-full max-w-sm bg-[#FFFFFF] border border-[#E6E3DD] rounded-3xl p-6 relative">
              {/* Close Button */}
              <TouchableOpacity
                onPress={() => setShowInviteCardModal(false)}
                className="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#F1EFEB] items-center justify-center z-10"
              >
                <AppIcon name="x" size={16} color="#18171C" />
              </TouchableOpacity>

              {/* Card Header & Badge */}
              <View className="items-center mb-4">
                <View className="px-3 py-1 rounded-full bg-[#FBE9EE] mb-3">
                  <Text className="text-[#B42E4F] text-[12px] font-bold">
                    You’re invited
                  </Text>
                </View>
                <View className="w-14 h-14 rounded-2xl bg-[#FBE9EE] items-center justify-center mb-3">
                  <AppIcon name={typeMeta.icon} size={26} color="#D23A5F" />
                </View>
                <Text className="text-ink text-[20px] font-bold text-center mt-1">
                  {event.title || `${typeMeta.label} celebration`}
                </Text>
              </View>

              {/* Card Details */}
              <View className="bg-[#F6F5F2] rounded-2xl p-4 gap-3 mb-5">
                <View className="flex-row items-center gap-3">
                  <View className="w-8 h-8 rounded-lg bg-[#FBE9EE] items-center justify-center">
                    <AppIcon name="calendar" size={14} color="#D23A5F" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[#8E8B95] text-[12px] font-bold">Date & time</Text>
                    <Text className="text-ink text-[13px] font-medium">
                      {formatDate(event.eventDate)} {event.startTime ? `at ${event.startTime}` : ""}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center gap-3">
                  <View className="w-8 h-8 rounded-lg bg-[#FBE9EE] items-center justify-center">
                    <AppIcon name="map-pin" size={14} color="#D23A5F" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[#8E8B95] text-[12px] font-bold">Venue</Text>
                    <Text className="text-ink text-[13px] font-medium" numberOfLines={2}>
                      {event.location}
                    </Text>
                  </View>
                </View>
              </View>

              <Text className="text-[#5F5C66] text-[12px] text-center italic mb-5">
                We would love for you to join us.
              </Text>

              {/* Action Buttons */}
              <View className="gap-2.5">
                <TouchableOpacity
                  onPress={handleShareCard}
                  className="flex-row items-center justify-center gap-2 py-3 rounded-xl bg-[#D23A5F]"
                >
                  <AppIcon name="share-2" size={16} color="#FFFFFF" />
                  <Text className="text-white text-[14px] font-bold">Share invitation</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setShowInviteCardModal(false);
                    const registryUrl = `${PUBLIC_WEB_URL}/registry/${event.id}`;
                    const msg = generateInvitationMessage(event, undefined, undefined, registryUrl);
                    Linking.openURL(`https://wa.me/?text=${encodeURIComponent(msg)}`);
                  }}
                  className="flex-row items-center justify-center gap-2 py-3 rounded-xl bg-[#1DA851]"
                >
                  <AppIcon name="message-circle" size={16} color="#FFFFFF" />
                  <Text className="text-white text-[14px] font-bold">Send on WhatsApp</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Modal 3: Rate & Review Modal */}
        <Modal
          visible={showReviewModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowReviewModal(false)}
          statusBarTranslucent
        >
          <KeyboardAvoidingView
            behavior="padding"
            className="flex-1 bg-black/45 justify-end"
          >
            <View className="bg-[#FFFFFF] border-t border-[#E6E3DD] rounded-t-3xl max-h-[90%]">
             <ScrollView
              contentContainerStyle={{ padding: 24 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
             >
              <View className="flex-row items-center justify-between mb-4">
                <View>
                  <Text className="text-ink text-[18px] font-bold">
                    {editingReviewId ? "Edit Your Review" : "Rate & Review"}
                  </Text>
                  <Text className="text-[#5F5C66] text-[12px] mt-0.5">
                    {reviewProviderName}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowReviewModal(false)}
                  className="w-8 h-8 rounded-full bg-[#F1EFEB] items-center justify-center border border-[#E6E3DD]"
                >
                  <AppIcon name="x" size={16} color="#5F5C66" />
                </TouchableOpacity>
              </View>

              {/* Star selector */}
              <View className="items-center py-4 bg-[#F1EFEB] border border-[#E6E3DD] rounded-2xl mb-4">
                <View className="flex-row items-center gap-3">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <TouchableOpacity
                      key={star}
                      onPress={() => setReviewRating(star)}
                      className="p-1"
                    >
                      <AppIcon
                        name="star"
                        size={32}
                        color={star <= reviewRating ? "#A86E00" : "#8E8B95"}
                      />
                    </TouchableOpacity>
                  ))}
                </View>
                <Text className="text-[#5F5C66] text-[13px] font-semibold mt-2">
                  {reviewRating === 5 && "Exceptional"}
                  {reviewRating === 4 && "Very good"}
                  {reviewRating === 3 && "Good"}
                  {reviewRating === 2 && "Could be better"}
                  {reviewRating === 1 && "Needs improvement"}
                </Text>
              </View>

              {/* Review Comment */}
              <Text className="text-[#5F5C66] text-[12px] font-medium mb-1.5">
                Feedback & Experience (optional)
              </Text>
              <TextInput
                value={reviewComment}
                onChangeText={setReviewComment}
                placeholder="Share how the vendor performed, their punctuality, quality of work, and customer service..."
                placeholderTextColor="#A4A1A9"
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                className="bg-[#F1EFEB] border border-[#E6E3DD] rounded-xl px-4 py-3 text-[14px] text-ink min-h-[90px] mb-5"
              />

              <TouchableOpacity
                onPress={handleSubmitReview}
                disabled={submittingReview}
                className="py-3.5 rounded-xl items-center justify-center bg-[#D23A5F]"
              >
                {submittingReview ? (
                  <ActivityIndicator color="#18171C" />
                ) : (
                  <Text className="text-ink font-bold text-[14px]">
                    {editingReviewId ? "Update Review" : "Submit Review"}
                  </Text>
                )}
              </TouchableOpacity>
             </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </SafeAreaView>
    </View>
  );
}
