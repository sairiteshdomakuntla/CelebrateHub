import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Linking,
  Modal,
  TextInput,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  InputAccessoryView,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
} from "react-native-reanimated";
import { AppIcon } from "@/components/ui/pro-icon";
import {
  leadsApi,
  type LeadItem,
  type LeadStats,
} from "@/lib/leads.api";
import { EVENT_TYPE_META } from "@/lib/events.api";
import { providersApi } from "@/lib/providers.api";

type TabType = "available" | "accepted" | "history";

function formatDate(iso: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatCurrency(amount?: number | null) {
  if (amount == null) return null;
  return "₹" + amount.toLocaleString("en-IN");
}

export default function ProviderLeadsScreen() {
  const router = useRouter();
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const initialTab: TabType =
    tabParam === "accepted" || tabParam === "history" ? tabParam : "available";
  const [tab, setTab] = useState<TabType>(initialTab);
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [stats, setStats] = useState<LeadStats>({ availableCount: 0, acceptedCount: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actingLeadId, setActingLeadId] = useState<string | null>(null);
  // Only VERIFIED vendors receive enquiries; used to explain an empty feed
  const [verificationStatus, setVerificationStatus] = useState<string | null>(null);

  // Accept modal state
  const [selectedLeadForAccept, setSelectedLeadForAccept] = useState<LeadItem | null>(null);
  const [quotePrice, setQuotePrice] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");

  const loadData = useCallback(async (currentTab: TabType) => {
    try {
      const [leadsRes, statsRes, profile] = await Promise.all([
        leadsApi.getLeads(currentTab),
        leadsApi.getStats(),
        providersApi.getMe().catch(() => null),
      ]);
      setLeads(leadsRes);
      setStats(statsRes);
      if (profile) setVerificationStatus(profile.verificationStatus);
    } catch (err: any) {
      console.error("Couldn't load enquiries", err);
    }
  }, []);

  const notVerified = verificationStatus != null && verificationStatus !== "VERIFIED";

  useEffect(() => {
    setLoading(true);
    loadData(tab).finally(() => setLoading(false));
  }, [tab, loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData(tab);
    setRefreshing(false);
  }, [tab, loadData]);

  async function handleConfirmAccept() {
    if (!selectedLeadForAccept) return;
    const leadId = selectedLeadForAccept.leadId;
    setActingLeadId(leadId);
    try {
      const priceNum = quotePrice.trim() ? parseInt(quotePrice.replace(/[^0-9]/g, ""), 10) : undefined;
      const res = await leadsApi.acceptLead(leadId, {
        agreedPrice: priceNum,
        notes: quoteNotes.trim() || undefined,
      });

      setSelectedLeadForAccept(null);
      setQuotePrice("");
      setQuoteNotes("");

      Alert.alert(
        "Booking confirmed",
        "You've got the job. The customer's contact details are now visible in Bookings.",
        [
          {
            text: "View in Bookings",
            onPress: () => setTab("accepted"),
          },
        ]
      );
      await loadData(tab);
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Could not accept lead. It may have already been claimed.";
      if (err?.response?.data?.code === "PLAN_LIMIT_REACHED") {
        setSelectedLeadForAccept(null);
        Alert.alert("Monthly limit reached", msg, [
          { text: "Not now", style: "cancel" },
          { text: "See plans", onPress: () => router.push("/subscriptions" as any) },
        ]);
        return;
      }
      Alert.alert("Unable to Accept", msg);
      await loadData(tab);
    } finally {
      setActingLeadId(null);
    }
  }

  function handleDecline(lead: LeadItem) {
    Alert.alert(
      "Decline enquiry?",
      `Are you sure you want to pass on this request for ${lead.service.category.name}? It will remain open for other providers.`,
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Decline",
          style: "destructive",
          onPress: async () => {
            setActingLeadId(lead.leadId);
            try {
              await leadsApi.declineLead(lead.leadId);
              await loadData(tab);
            } catch (err: any) {
              Alert.alert("Error", "Couldn't decline this enquiry.");
            } finally {
              setActingLeadId(null);
            }
          },
        },
      ]
    );
  }

  return (
    <View className="flex-1 bg-[#F6F5F2]">
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Header */}
        <View className="px-5 pt-3 pb-4 bg-[#F6F5F2] border-b border-[#E6E3DD] flex-row items-center justify-between">
          <View className="flex-row items-center gap-3">
            <TouchableOpacity
              onPress={() => router.back()}
              className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E6E3DD] items-center justify-center"
            >
              <AppIcon name="arrow-left" size={18} color="#18171C" />
            </TouchableOpacity>
            <View>
              <Text className="text-[20px] font-bold text-ink tracking-tight">
                Enquiries
              </Text>
              <Text className="text-[12px] text-[#5F5C66] mt-0.5">
                First-come, first-served celebration requests
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={onRefresh}
            className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E6E3DD] items-center justify-center active:bg-[#F1EFEB]"
          >
            <AppIcon name="refresh-cw" size={16} color="#5F5C66" />
          </TouchableOpacity>
        </View>

        {/* Location / plan notices */}
        {stats.hasLocation === false && (
          <TouchableOpacity
            onPress={() => router.push("/provider-profile" as any)}
            className="mx-5 mt-3 bg-[#FDF3DE] border border-[#A86E00]/30 rounded-xl px-3.5 py-3 flex-row items-center gap-2.5"
          >
            <AppIcon name="map-pin" size={15} color="#A86E00" />
            <Text className="flex-1 text-[#A86E00] text-[12px] font-semibold">
              Pin your business location on the map to start receiving enquiries.
            </Text>
            <AppIcon name="chevron-right" size={14} color="#A86E00" />
          </TouchableOpacity>
        )}
        {stats.plan && !stats.plan.isPro && stats.plan.monthlyLimit != null && (
          <TouchableOpacity
            onPress={() => router.push("/subscriptions" as any)}
            className={`mx-5 mt-3 rounded-xl px-3.5 py-3 flex-row items-center gap-2.5 border ${
              stats.plan.limitReached ? "bg-[#FCEBEE] border-[#C0354F]/30" : "bg-[#FFFFFF] border-[#E6E3DD]"
            }`}
          >
            <AppIcon name="zap" size={15} color={stats.plan.limitReached ? "#C0354F" : "#D23A5F"} />
            <Text className={`flex-1 text-[12px] font-semibold ${stats.plan.limitReached ? "text-[#C0354F]" : "text-ink"}`}>
              {stats.plan.limitReached
                ? `You've used all ${stats.plan.monthlyLimit} free enquiries this month. Upgrade for unlimited.`
                : `${stats.plan.monthlyAccepted} of ${stats.plan.monthlyLimit} free enquiries used this month`}
            </Text>
            <Text className="text-[#D23A5F] text-[12px] font-bold">Upgrade</Text>
          </TouchableOpacity>
        )}

        {/* Tab Switcher */}
        <View className="px-5 py-3 bg-[#F6F5F2]">
          <View className="flex-row bg-[#ECEAE6] p-1 rounded-xl">
            {/* Available */}
            <TouchableOpacity
              onPress={() => setTab("available")}
              className={`flex-1 py-2 rounded-lg items-center flex-row justify-center gap-1.5 ${
                tab === "available" ? "bg-[#FFFFFF]" : ""
              }`}
            >
              <Text
                className={`text-[13px] font-semibold ${
                  tab === "available" ? "text-ink" : "text-[#5F5C66]"
                }`}
              >
                Available
              </Text>
              {stats.availableCount > 0 && (
                <View className="bg-[#A86E00] rounded-full px-1.5 py-0.2 min-w-[18px] items-center justify-center">
                  <Text className="text-[12px] font-bold text-white">
                    {stats.availableCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            {/* Accepted / Bookings */}
            <TouchableOpacity
              onPress={() => setTab("accepted")}
              className={`flex-1 py-2 rounded-lg items-center flex-row justify-center gap-1.5 ${
                tab === "accepted" ? "bg-[#FFFFFF]" : ""
              }`}
            >
              <Text
                className={`text-[13px] font-semibold ${
                  tab === "accepted" ? "text-ink" : "text-[#5F5C66]"
                }`}
              >
                Bookings
              </Text>
              {stats.acceptedCount > 0 && (
                <View className="bg-[#E6F4EC] border border-[#1E7F55]/40 rounded-full px-1.5 py-0.2 min-w-[18px] items-center justify-center">
                  <Text className="text-[12px] font-bold text-[#1E7F55]">
                    {stats.acceptedCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            {/* History */}
            <TouchableOpacity
              onPress={() => setTab("history")}
              className={`flex-1 py-2 rounded-lg items-center justify-center ${
                tab === "history" ? "bg-[#FFFFFF]" : ""
              }`}
            >
              <Text
                className={`text-[13px] font-semibold ${
                  tab === "history" ? "text-ink" : "text-[#5F5C66]"
                }`}
              >
                History
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Content */}
        {loading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color="#D23A5F" />
            <Text className="text-[#5F5C66] text-[13px] mt-3">Loading enquiries…</Text>
          </View>
        ) : (
          <ScrollView
            className="flex-1 px-5"
            contentContainerStyle={{ paddingTop: 8, paddingBottom: 40 }}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#D23A5F" />
            }
          >
            {leads.length === 0 ? (
              <View className="items-center justify-center py-16 px-6">
                <View className="w-16 h-16 rounded-2xl bg-[#FFFFFF] border border-[#E6E3DD] items-center justify-center mb-4">
                  <AppIcon
                    name={tab === "available" ? "inbox" : tab === "accepted" ? "check-circle" : "clock"}
                    size={28}
                    color="#D23A5F"
                  />
                </View>
                <Text className="text-ink text-[17px] font-semibold text-center">
                  {tab === "available" && notVerified
                    ? verificationStatus === "PENDING"
                      ? "Your business is in review"
                      : "Enquiries are paused"
                    : tab === "available"
                    ? "No new enquiries"
                    : tab === "accepted"
                    ? "No Confirmed Bookings Yet"
                    : "No past enquiries"}
                </Text>
                <Text className="text-[#5F5C66] text-[13px] text-center mt-1.5 leading-relaxed">
                  {tab === "available" && notVerified
                    ? verificationStatus === "PENDING"
                      ? "You'll start receiving enquiries as soon as our team verifies your business (usually 1–2 working days)."
                      : verificationStatus === "SUSPENDED"
                      ? "Your business is suspended, so you won't receive new enquiries. Please contact support."
                      : "Your business couldn't be verified, so you won't receive new enquiries. Update your business profile or contact support."
                    : tab === "available"
                    ? "When clients create celebrations matching your registered service categories, they'll appear here immediately."
                    : tab === "accepted"
                    ? "When you accept an enquiry, the booking and customer contact details appear here."
                    : "Declined and expired enquiries appear here."}
                </Text>

                {tab === "available" && (
                  <TouchableOpacity
                    onPress={() => router.push("/provider-profile" as any)}
                    className="mt-6 bg-[#FFFFFF] border border-[#E6E3DD] px-4 py-2.5 rounded-xl flex-row items-center gap-2 active:bg-[#F1EFEB]"
                  >
                    <AppIcon name="briefcase" size={14} color="#D23A5F" />
                    <Text className="text-ink text-[13px] font-semibold">
                      Edit services
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              leads.map((item, idx) => {
                const typeMeta = EVENT_TYPE_META[item.event.type] || {
                  label: item.event.type,
                  emoji: "",
                  icon: "star",
                };
                const isAvailableTab = tab === "available";
                const isAcceptedTab = tab === "accepted";
                const isActing = actingLeadId === item.leadId;

                return (
                  <View
                    key={item.leadProviderId}
                    className="bg-[#FFFFFF] border border-[#E6E3DD] rounded-2xl p-4 mb-3.5"
                  >
                    {/* Top Row: Service Category & Event Type Badge */}
                    <View className="flex-row items-center justify-between pb-3 border-b border-[#E6E3DD]">
                      <View className="flex-row items-center gap-2">
                        <View className="w-8 h-8 rounded-lg bg-[#F1EFEB] border border-[#E6E3DD] items-center justify-center">
                          <AppIcon
                            name={(item.service.category.icon as any) || "briefcase"}
                            size={14}
                            color="#D23A5F"
                          />
                        </View>
                        <View>
                          <View className="flex-row items-center gap-1.5">
                            <Text className="text-[14px] font-bold text-ink">
                              {item.service.category.name}
                            </Text>
                            {item.priority && isAvailableTab && (
                              <View className="bg-[#FDF3DE] border border-[#A86E00]/30 px-1.5 py-0.5 rounded-md">
                                <Text className="text-[#A86E00] text-[10px] font-bold">PRIORITY</Text>
                              </View>
                            )}
                          </View>
                          <Text className="text-[12px] text-[#5F5C66]">
                            {item.priority && isAvailableTab ? "Celebrate Club member" : "Service needed"}
                          </Text>
                        </View>
                      </View>

                      <View className="flex-row items-center gap-1.5 bg-[#F1EFEB] border border-[#E6E3DD] px-2.5 py-1 rounded-full">
                        <AppIcon name={typeMeta.icon} size={12} color="#5F5C66" />
                        <Text className="text-[12px] font-medium text-ink">
                          {typeMeta.label}
                        </Text>
                      </View>
                    </View>

                    {/* Event Title & Date/Location */}
                    <View className="mt-3">
                      <Text className="text-[16px] font-semibold text-ink" numberOfLines={1}>
                        {item.event.title || `${typeMeta.label} Celebration`}
                      </Text>

                      <View className="mt-2.5 gap-2">
                        {/* Date & Time */}
                        <View className="flex-row items-center gap-2">
                          <AppIcon name="calendar" size={13} color="#D23A5F" />
                          <Text className="text-[13px] text-[#5F5C66] font-medium">
                            {formatDate(item.event.eventDate)}
                            {item.event.startTime && ` · ${item.event.startTime}`}
                          </Text>
                        </View>

                        {/* Location */}
                        <View className="flex-row items-center gap-2">
                          <AppIcon name="map-pin" size={13} color="#D23A5F" />
                          <Text className="text-[13px] text-[#5F5C66]" numberOfLines={1}>
                            {item.event.location}
                          </Text>
                        </View>

                        {/* Guest Count & Budget */}
                        <View className="flex-row items-center gap-4 mt-0.5">
                          {item.event.guestCount ? (
                            <View className="flex-row items-center gap-1.5">
                              <AppIcon name="users" size={13} color="#D23A5F" />
                              <Text className="text-[13px] text-[#5F5C66]">
                                {item.event.guestCount} guests
                              </Text>
                            </View>
                          ) : null}

                          {(item.event.budgetMin || item.event.budgetMax) && (
                            <View className="flex-row items-center gap-1.5">
                              <AppIcon name="credit-card" size={13} color="#A86E00" />
                              <Text className="text-[13px] text-[#A86E00] font-medium">
                                {formatCurrency(item.event.budgetMin)} - {formatCurrency(item.event.budgetMax)}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </View>

                    {/* Requirements box if present */}
                    {(item.service.requirements || item.event.requirements) && (
                      <View className="mt-3 p-2.5 rounded-xl bg-[#F1EFEB] border border-[#E6E3DD]">
                        <Text className="text-[12px] font-semibold text-[#A86E00]">
                          Customer notes
                        </Text>
                        <Text className="text-[12px] text-ink mt-1 leading-relaxed">
                          {item.service.requirements || item.event.requirements}
                        </Text>
                      </View>
                    )}

                    {/* Accepted Booking Client Details Card */}
                    {isAcceptedTab && (
                      <View className="mt-3.5 pt-3 border-t border-[#E6E3DD] bg-[#E6F4EC]/40 border border-[#1E7F55]/20 rounded-xl p-3">
                        <View className="flex-row items-center justify-between">
                          <View className="flex-row items-center gap-1.5">
                            <View className="w-2 h-2 rounded-full bg-[#1E7F55]" />
                            <Text className="text-[12px] font-bold text-[#1E7F55]">
                              Booked
                            </Text>
                          </View>
                          {item.booking?.agreedPrice ? (
                            <Text className="text-[13px] font-bold text-[#A86E00]">
                              {formatCurrency(item.booking.agreedPrice)}
                            </Text>
                          ) : null}
                        </View>

                        <View className="mt-2.5 flex-row items-center justify-between">
                          <View>
                            <Text className="text-[14px] font-bold text-ink">
                              {item.event.customer.name}
                            </Text>
                            {item.booking?.customer?.phone || item.event.customer.phone ? (
                              <Text className="text-[12px] text-[#5F5C66] mt-0.5">
                                {item.booking?.customer?.phone || item.event.customer.phone}
                              </Text>
                            ) : null}
                          </View>

                          <View className="flex-row items-center gap-2">
                            {(item.booking?.customer?.phone || item.event.customer.phone) && (
                              <TouchableOpacity
                                onPress={() => {
                                  const phone = item.booking?.customer?.phone || item.event.customer.phone;
                                  if (phone) Linking.openURL(`tel:${phone}`);
                                }}
                                className="w-9 h-9 rounded-full bg-[#1E7F55] items-center justify-center active:opacity-80"
                              >
                                <AppIcon name="phone" size={15} color="#FFFFFF" />
                              </TouchableOpacity>
                            )}

                            {(item.booking?.customer?.email || item.event.customer.email) && (
                              <TouchableOpacity
                                onPress={() => {
                                  const email = item.booking?.customer?.email || item.event.customer.email;
                                  if (email) Linking.openURL(`mailto:${email}`);
                                }}
                                className="w-9 h-9 rounded-full bg-[#D23A5F] items-center justify-center active:opacity-80"
                              >
                                <AppIcon name="mail" size={15} color="#FFFFFF" />
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      </View>
                    )}

                    {/* Available Tab Action Buttons */}
                    {isAvailableTab && (
                      <View className="mt-3.5 pt-3 border-t border-[#E6E3DD] flex-row items-center gap-2.5">
                        <TouchableOpacity
                          disabled={isActing}
                          onPress={() => handleDecline(item)}
                          className="flex-1 py-2.5 rounded-xl border border-[#E6E3DD] bg-[#F1EFEB] items-center justify-center active:bg-[#E6E3DD]"
                        >
                          <Text className="text-[13px] font-semibold text-[#C0354F]">
                            Decline
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          disabled={isActing}
                          onPress={() => setSelectedLeadForAccept(item)}
                          className="flex-2 py-2.5 px-4 rounded-xl bg-[#D23A5F] items-center justify-center flex-row gap-1.5 active:bg-[#B42E4F]"
                        >
                          {isActing ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <>
                              <AppIcon name="zap" size={14} color="#A86E00" />
                              <Text className="text-[13px] font-bold text-white">
                                Accept
                              </Text>
                            </>
                          )}
                        </TouchableOpacity>
                      </View>
                    )}

                    {/* History Tab Status Tag */}
                    {tab === "history" && (
                      <View className="mt-3 pt-2.5 border-t border-[#E6E3DD] flex-row items-center justify-between">
                        <Text className="text-[12px] text-[#5F5C66]">
                          Status:{" "}
                          {item.myStatus === "DECLINED"
                            ? "Declined by you"
                            : item.booking?.status === "CANCELLED"
                            ? "Cancelled by customer"
                            : item.myStatus === "EXPIRED" && item.leadStatus === "PENDING"
                            ? "Closed"
                            : item.leadStatus === "ACCEPTED"
                            ? "Booked by another vendor"
                            : item.leadStatus === "CANCELLED"
                            ? "Event cancelled"
                            : "Expired"}
                        </Text>
                        <Text className="text-[12px] text-[#8E8B95]">
                          {formatDate(item.createdAt)}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>
        )}

        {/* Accept Lead Modal */}
        <Modal
          visible={selectedLeadForAccept != null}
          transparent
          animationType="fade"
          onRequestClose={() => {
            Keyboard.dismiss();
            setSelectedLeadForAccept(null);
          }}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            className="flex-1"
          >
            <Pressable
              onPress={Keyboard.dismiss}
              className="flex-1 bg-black/45 justify-center items-center px-5"
            >
              <Pressable
                onPress={Keyboard.dismiss}
                className="bg-[#FFFFFF] border border-[#E6E3DD] rounded-3xl p-6 w-full max-w-sm max-h-[85%]"
              >
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  bounces={false}
                >
                  <View className="w-12 h-12 rounded-2xl bg-[#E6F4EC] border border-[#1E7F55]/30 items-center justify-center mb-3">
                    <AppIcon name="zap" size={24} color="#A86E00" />
                  </View>

                  <Text className="text-[18px] font-bold text-ink">
                    Accept enquiry
                  </Text>
                  <Text className="text-[13px] text-[#5F5C66] mt-1 leading-relaxed">
                    Confirm your availability for{" "}
                    <Text className="font-semibold text-ink">
                      {selectedLeadForAccept?.service.category.name}
                    </Text>{" "}
                    at {selectedLeadForAccept?.event.location}.
                  </Text>

                  {/* Price Quote Field (Optional) */}
                  <View className="mt-4">
                    <Text className="text-[12px] font-semibold text-[#5F5C66] mb-1.5">
                      Proposed Quote / Rate (₹ Optional)
                    </Text>
                    <TextInput
                      value={quotePrice}
                      onChangeText={setQuotePrice}
                      placeholder="e.g. 15000"
                      keyboardType="numeric"
                      returnKeyType="done"
                      onSubmitEditing={Keyboard.dismiss}
                      inputAccessoryViewID={Platform.OS === "ios" ? "lead-quote-accessory" : undefined}
                      placeholderTextColor="#A4A1A9"
                      className="bg-[#F1EFEB] border border-[#E6E3DD] rounded-xl px-3.5 py-2.5 text-[14px] text-ink"
                    />
                  </View>

                  {/* Notes Field (Optional) */}
                  <View className="mt-3">
                    <Text className="text-[12px] font-semibold text-[#5F5C66] mb-1.5">
                      Message for Client (Optional)
                    </Text>
                    <TextInput
                      value={quoteNotes}
                      onChangeText={setQuoteNotes}
                      placeholder="e.g. Looking forward to making your day special!"
                      multiline
                      numberOfLines={2}
                      blurOnSubmit
                      returnKeyType="done"
                      onSubmitEditing={Keyboard.dismiss}
                      inputAccessoryViewID={Platform.OS === "ios" ? "lead-quote-accessory" : undefined}
                      placeholderTextColor="#A4A1A9"
                      className="bg-[#F1EFEB] border border-[#E6E3DD] rounded-xl px-3.5 py-2.5 text-[14px] text-ink"
                    />
                  </View>

                  <View className="mt-6 flex-row gap-2.5">
                    <TouchableOpacity
                      onPress={() => {
                        Keyboard.dismiss();
                        setSelectedLeadForAccept(null);
                      }}
                      className="flex-1 py-3 rounded-xl border border-[#E6E3DD] bg-[#F1EFEB] items-center justify-center active:bg-[#E6E3DD]"
                    >
                      <Text className="text-[14px] font-semibold text-[#5F5C66]">
                        Cancel
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      disabled={actingLeadId != null}
                      onPress={() => {
                        Keyboard.dismiss();
                        handleConfirmAccept();
                      }}
                      className="flex-1 py-3 rounded-xl bg-[#D23A5F] items-center justify-center flex-row gap-1.5 active:bg-[#B42E4F]"
                    >
                      {actingLeadId != null ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text className="text-[14px] font-bold text-white">
                          Confirm booking
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              </Pressable>
            </Pressable>
          </KeyboardAvoidingView>

          {Platform.OS === "ios" && (
            <InputAccessoryView nativeID="lead-quote-accessory">
              <View className="bg-[#FFFFFF] border-t border-[#E6E3DD] px-4 py-2 flex-row justify-end">
                <TouchableOpacity
                  onPress={Keyboard.dismiss}
                  className="px-4 py-1.5 rounded-lg bg-[#D23A5F]"
                >
                  <Text className="text-white text-[13px] font-bold">Done</Text>
                </TouchableOpacity>
              </View>
            </InputAccessoryView>
          )}
        </Modal>
      </SafeAreaView>
    </View>
  );
}
