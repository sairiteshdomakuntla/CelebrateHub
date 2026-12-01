import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Modal,
  TextInput,
  Share,
  Linking,
  Switch,
  Animated,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { AppIcon } from "@/components/ui/pro-icon";
import { PUBLIC_WEB_URL } from "@/lib/api";
import * as WebBrowser from "expo-web-browser";
import {
  giftsApi,
  type GiftItem,
  type GiftContribution,
  type GiftCircleResponse,
  type GiftPriority,
  GIFT_CATEGORIES,
} from "@/lib/gifts.api";

// ─── Visual Priority & Status Helpers ────────────────────────────────────────

const PRIORITY_META: Record<GiftPriority, { label: string; bg: string; text: string; icon: string }> = {
  HIGH:   { label: "Most Wanted",   bg: "#FDF3DE", text: "#A86E00", icon: "star" },
  MEDIUM: { label: "Recommended",   bg: "#EAF0FC", text: "#2D5BBF", icon: "bookmark" },
  LOW:    { label: "Nice to Have",  bg: "#F1EFEB", text: "#5F5C66", icon: "heart" },
};

const CATEGORY_MAP = Object.fromEntries(
  GIFT_CATEGORIES.map((c) => [c.key, c])
);

export default function GiftCircleScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; eventId?: string }>();
  const eventId = params.id || params.eventId || "";

  const [data, setData] = useState<GiftCircleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<string>("ALL");

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showContributeModal, setShowContributeModal] = useState(false);
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [celebrationMsg, setCelebrationMsg] = useState("");

  // Target item for claim / contribution
  const [selectedItem, setSelectedItem] = useState<GiftItem | null>(null);

  // Form states - Add Item
  const [itemTitle, setItemTitle] = useState("");
  const [itemDesc, setItemDesc] = useState("");
  const [itemCategory, setItemCategory] = useState("GENERAL");
  const [itemTargetAmount, setItemTargetAmount] = useState("");
  const [itemIsGroup, setItemIsGroup] = useState(false);
  const [itemPriority, setItemPriority] = useState<GiftPriority>("MEDIUM");
  const [itemExternalUrl, setItemExternalUrl] = useState("");
  const [savingItem, setSavingItem] = useState(false);

  // Form states - Contribute / Cash Fund
  const [contribAmount, setContribAmount] = useState("1000");
  const [contribName, setContribName] = useState("");
  const [contribMessage, setContribMessage] = useState("");
  const [contribAnonymous, setContribAnonymous] = useState(false);
  const [submittingContrib, setSubmittingContrib] = useState(false);

  // Form states - Claim Item
  const [claimantName, setClaimantName] = useState("");
  const [submittingClaim, setSubmittingClaim] = useState(false);

  // ─── Fetch data ─────────────────────────────────────────────────────────────

  const loadData = useCallback(async () => {
    if (!eventId) return;
    try {
      const res = await giftsApi.getCircle(eventId);
      setData(res);
    } catch (err: any) {
      Alert.alert("Registry Error", err?.response?.data?.message || err.message || "Failed to load Gift Circle");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  // ─── Filtered Items ─────────────────────────────────────────────────────────

  const filteredItems = useMemo(() => {
    if (!data) return [];
    if (activeTab === "ALL") return data.items;
    if (activeTab === "CASH_FUND") return data.items.filter((i) => i.isGroupGift || i.category === "CASH_FUND");
    if (activeTab === "CLAIMED") return data.items.filter((i) => i.status === "CLAIMED" || i.status === "COMPLETED");
    if (activeTab === "WISHLIST") return data.items.filter((i) => !i.isGroupGift && i.status === "AVAILABLE");
    return data.items.filter((i) => i.category === activeTab);
  }, [data, activeTab]);

  // ─── Share Registry ─────────────────────────────────────────────────────────

  const handleShare = async () => {
    if (!data) return;
    const hostName = data.event.customer?.name || "Host";
    const eventName = data.event.title || `${data.event.type} Celebration`;
    const eventDate = new Date(data.event.eventDate).toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    const publicUrl = `${PUBLIC_WEB_URL}/registry/${eventId}`;
    const message =
      `🎁 *Gift Circle & Registry for ${eventName}* 🎉\n\n` +
      `We warmly invite you to view our celebration registry & wishlist organized by ${hostName}!\n` +
      `You can view items, promise a gift, or send sweet blessings directly online:\n\n` +
      `📅 ${eventDate}\n` +
      `📍 ${data.event.location}\n\n` +
      `👉 View & Contribute Online (No app needed):\n${publicUrl}\n\n` +
      `Let's celebrate together! ✨`;

    try {
      await Share.share({
        message,
        title: `Gift Circle for ${eventName}`,
      });
    } catch {
      // User cancelled
    }
  };

  // ─── Add Item Handler ───────────────────────────────────────────────────────

  const handleAddItem = async () => {
    if (!itemTitle.trim()) {
      Alert.alert("Validation", "Please enter a gift title");
      return;
    }

    setSavingItem(true);
    try {
      const target = itemTargetAmount ? parseInt(itemTargetAmount.replace(/[^0-9]/g, ""), 10) : undefined;
      await giftsApi.addItem(eventId, {
        title: itemTitle.trim(),
        description: itemDesc.trim() || undefined,
        category: itemCategory,
        targetAmount: target,
        isGroupGift: itemIsGroup || itemCategory === "CASH_FUND",
        priority: itemPriority,
        externalUrl: itemExternalUrl.trim() || undefined,
      });

      setShowAddModal(false);
      setItemTitle("");
      setItemDesc("");
      setItemTargetAmount("");
      setItemExternalUrl("");
      setItemIsGroup(false);
      loadData();
      Alert.alert("Success", "Gift item added to your registry!");
    } catch (err: any) {
      Alert.alert("Error", err?.response?.data?.message || err.message || "Failed to add item");
    } finally {
      setSavingItem(false);
    }
  };

  // ─── Contribute Handler ─────────────────────────────────────────────────────

  const handleContribute = async () => {
    const amountNum = parseInt(contribAmount.replace(/[^0-9]/g, ""), 10);
    if (!amountNum || amountNum < 10) {
      Alert.alert("Validation", "Please enter an amount of at least ₹10");
      return;
    }
    if (!contribName.trim() && !contribAnonymous) {
      Alert.alert("Validation", "Please enter your name or toggle 'Anonymous'");
      return;
    }

    setSubmittingContrib(true);
    try {
      await giftsApi.contribute(eventId, {
        giftItemId: selectedItem?.id || undefined,
        contributorName: contribAnonymous ? "Well-Wisher" : contribName.trim(),
        amount: amountNum,
        message: contribMessage.trim() || undefined,
        isAnonymous: contribAnonymous,
      });

      setShowContributeModal(false);
      setCelebrationMsg(
        `Thank you for contributing ₹${amountNum.toLocaleString("en-IN")}! Your warm blessing has been sent to the host.`
      );
      setShowCelebration(true);
      setContribMessage("");
      loadData();
    } catch (err: any) {
      Alert.alert("Error", err?.response?.data?.message || err.message || "Failed to record contribution");
    } finally {
      setSubmittingContrib(false);
    }
  };

  // ─── Claim Item Handler ─────────────────────────────────────────────────────

  const handleClaim = async () => {
    if (!selectedItem) return;
    if (!claimantName.trim()) {
      Alert.alert("Validation", "Please enter your name so the host knows who to thank!");
      return;
    }

    setSubmittingClaim(true);
    try {
      await giftsApi.claimItem(selectedItem.id, claimantName.trim());
      setShowClaimModal(false);
      setCelebrationMsg(
        `Wonderful! You have promised to gift "${selectedItem.title}". The host has been notified with your sweet gesture.`
      );
      setShowCelebration(true);
      setClaimantName("");
      loadData();
    } catch (err: any) {
      Alert.alert("Error", err?.response?.data?.message || err.message || "Failed to claim item");
    } finally {
      setSubmittingClaim(false);
    }
  };

  // ─── Unclaim Handler ───────────────────────────────────────────────────────

  const handleUnclaim = (item: GiftItem) => {
    Alert.alert(
      "Release this gift?",
      `Are you sure you want to make "${item.title}" available again?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Make Available",
          style: "destructive",
          onPress: async () => {
            try {
              await giftsApi.unclaimItem(item.id);
              loadData();
            } catch (err: any) {
              Alert.alert("Error", err?.response?.data?.message || err.message || "Failed to unclaim");
            }
          },
        },
      ]
    );
  };

  // ─── Delete Item Handler ───────────────────────────────────────────────────

  const handleDeleteItem = (item: GiftItem) => {
    Alert.alert(
      "Remove gift?",
      `Remove "${item.title}" from your Gift Circle?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            try {
              await giftsApi.deleteItem(item.id);
              loadData();
            } catch (err: any) {
              Alert.alert("Error", err?.response?.data?.message || err.message || "Failed to delete item");
            }
          },
        },
      ]
    );
  };

  // ─── Thank Contributor Handler ─────────────────────────────────────────────

  const handleThank = async (contribution: GiftContribution) => {
    try {
      await giftsApi.thankContribution(contribution.id);
      loadData();
      Alert.alert("Thank You Sent", `Thank-you note marked for ${contribution.contributorName}.`);
    } catch (err: any) {
      Alert.alert("Error", err?.response?.data?.message || err.message || "Failed to thank");
    }
  };

  // ─── Render Loading ─────────────────────────────────────────────────────────

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-[#F6F5F2] items-center justify-center">
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color="#D23A5F" />
        <Text className="text-[#5F5C66] text-[14px] font-medium mt-3">Loading Gift Circle...</Text>
      </SafeAreaView>
    );
  }

  const stats = data?.stats;
  const isHost = data?.isHost ?? false;

  return (
    <SafeAreaView className="flex-1 bg-[#F6F5F2]" edges={["top"]}>
      <StatusBar style="dark" />

      {/* ─── Top Navigation Header ────────────────────────────────────────── */}
      <View className="flex-row items-center justify-between px-4 py-3 bg-[#FFFFFF] border-b border-[#E6E3DD]">
        <TouchableOpacity
          onPress={() => router.back()}
          className="w-10 h-10 rounded-full bg-[#F1EFEB] items-center justify-center border border-[#E6E3DD]"
          activeOpacity={0.7}
        >
          <AppIcon name="arrow-left" size={18} color="#18171C" />
        </TouchableOpacity>

        <View className="items-center flex-1 px-2">
          <Text className="text-ink text-[16px] font-bold" numberOfLines={1}>
            {data?.event.title || `${data?.event.type || "Event"} Registry`}
          </Text>
          <View className="flex-row items-center gap-1.5 mt-0.5">
            <AppIcon name="gift" size={11} color="#A86E00" />
            <Text className="text-[#A86E00] text-[12px] font-semibold">
              Gift registry
            </Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={handleShare}
          className="w-10 h-10 rounded-full bg-[#F1EFEB] border border-[#E6E3DD] items-center justify-center"
          activeOpacity={0.7}
        >
          <AppIcon name="share-2" size={17} color="#D23A5F" />
        </TouchableOpacity>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 60 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#D23A5F" />}
        showsVerticalScrollIndicator={false}
      >
        {/* ─── Hero Festive Banner Card ────────────────────────────────────── */}
        <View className="m-4 p-5 rounded-3xl bg-[#FFFFFF] border border-[#E6E3DD] relative overflow-hidden">
          {/* Subtle glow decorative background */}

          {/* Header Tag */}
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2 bg-[#F1EFEB] px-3 py-1 rounded-full border border-[#E6E3DD]">
              <AppIcon name="star" size={12} color="#A86E00" />
              <Text className="text-[#A86E00] text-[12px] font-medium">
                Gift registry
              </Text>
            </View>
            {isHost && (
              <View className="bg-[#D23A5F] px-2.5 py-0.5 rounded-full">
                <Text className="text-white text-[12px] font-semibold">Host</Text>
              </View>
            )}
          </View>

          {/* Title & Host info */}
          <Text className="text-ink text-[22px] font-bold mt-3.5 leading-tight">
            {data?.event.title || "Celebration Registry"}
          </Text>
          <Text className="text-[#5F5C66] text-[13px] mt-1">
            Organized by <Text className="text-ink font-medium">{data?.event.customer.name}</Text>
          </Text>

          {/* Raised progress / target counter */}
          <View className="mt-4 pt-4 border-t border-[#E6E3DD]">
            <View className="flex-row items-baseline justify-between mb-1.5">
              <View>
                <Text className="text-[#5F5C66] text-[12px] font-semibold">
                  Received so far
                </Text>
                <Text className="text-[#A86E00] text-[24px] font-bold mt-0.5">
                  ₹{(stats?.totalCollectedAmount || 0).toLocaleString("en-IN")}
                </Text>
              </View>
              {stats?.totalTargetAmount ? (
                <View className="items-end">
                  <Text className="text-[#5F5C66] text-[12px]">Goal</Text>
                  <Text className="text-ink text-[15px] font-semibold">
                    ₹{stats.totalTargetAmount.toLocaleString("en-IN")}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Progress bar per color-palette.md: track border, fill accent, height 10, radius 5 */}
            {stats && stats.totalTargetAmount > 0 && (
              <View className="w-full h-2.5 bg-[#E6E3DD] rounded-[5px] overflow-hidden mt-1.5 mb-2">
                <View
                  className="h-full bg-[#A86E00] rounded-[5px]"
                  style={{ width: `${Math.min(100, stats.percentageFunded)}%` }}
                />
              </View>
            )}
          </View>

          {/* Quick Metrics Bar */}
          <View className="flex-row items-center justify-between mt-3 pt-3 border-t border-[#E6E3DD]">
            <View className="items-center flex-1">
              <Text className="text-[#5F5C66] text-[12px]">Gifts</Text>
              <Text className="text-ink text-[16px] font-bold mt-0.5">
                {stats?.totalItems || 0}
              </Text>
            </View>
            <View className="h-6 w-px bg-[#E6E3DD]" />
            <View className="items-center flex-1">
              <Text className="text-[#5F5C66] text-[12px]">Claimed</Text>
              <Text className="text-[#1E7F55] text-[16px] font-bold mt-0.5">
                {stats?.claimedItems || 0}
              </Text>
            </View>
            <View className="h-6 w-px bg-[#E6E3DD]" />
            <View className="items-center flex-1">
              <Text className="text-[#5F5C66] text-[12px]">Blessings</Text>
              <Text className="text-[#A86E00] text-[16px] font-bold mt-0.5">
                {stats?.contributionsCount || 0}
              </Text>
            </View>
          </View>

          {/* Primary Action Buttons */}
          <View className="flex-row items-center gap-2.5 mt-5">
            <TouchableOpacity
              onPress={() => {
                setSelectedItem(null);
                setContribAmount("1000");
                setShowContributeModal(true);
              }}
              className="flex-1 flex-row items-center justify-center gap-2 py-3 bg-[#D23A5F] rounded-xl active:opacity-90"
            >
              <AppIcon name="dollar-sign" size={16} color="#FFFFFF" />
              <Text className="text-white text-[14px] font-bold">Contribute</Text>
            </TouchableOpacity>

            {isHost && (
              <TouchableOpacity
                onPress={() => setShowAddModal(true)}
                className="flex-row items-center justify-center gap-1.5 px-4 py-3 bg-[#F1EFEB] border border-[#E6E3DD] rounded-xl active:opacity-90"
              >
                <AppIcon name="plus" size={16} color="#18171C" />
                <Text className="text-ink text-[14px] font-semibold">Add gift</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* ─── Public Guest Registry Share Banner (No login needed) ────────── */}
        <View className="mx-4 mb-4 p-4 rounded-2xl bg-[#FFFFFF] border border-[#E6E3DD] flex-row items-center justify-between">
          <View className="flex-1 mr-3">
            <View className="flex-row items-center gap-1.5 mb-1">
              <AppIcon name="globe" size={13} color="#D23A5F" />
              <Text className="text-[#D23A5F] text-[12px] font-bold">
                Shareable registry
              </Text>
            </View>
            <Text className="text-[#5F5C66] text-[12px] font-medium leading-relaxed">
              Guests can view, claim gifts, and send cash blessings directly from any browser — no app or account required!
            </Text>
          </View>
          <View className="gap-1.5">
            <TouchableOpacity
              onPress={handleShare}
              className="bg-[#D23A5F] px-3.5 py-2 rounded-xl flex-row items-center gap-1.5 active:opacity-90"
            >
              <AppIcon name="share-2" size={13} color="#FFFFFF" />
              <Text className="text-white text-[12px] font-bold">Share link</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => WebBrowser.openBrowserAsync(`${PUBLIC_WEB_URL}/registry/${eventId}`)}
              className="bg-[#F1EFEB] border border-[#E6E3DD] px-3 py-1.5 rounded-xl items-center active:opacity-90"
            >
              <Text className="text-[#5F5C66] text-[12px] font-semibold">Preview</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ─── Category Filter Tabs ────────────────────────────────────────── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="px-4 mb-3"
          contentContainerStyle={{ gap: 8, paddingRight: 24 }}
        >
          {GIFT_CATEGORIES.map((cat) => {
            const isSelected = activeTab === cat.key;
            return (
              <TouchableOpacity
                key={cat.key}
                onPress={() => setActiveTab(cat.key)}
                className={`flex-row items-center gap-1.5 px-3.5 py-2 rounded-full border ${
                  isSelected
                    ? "bg-[#18171C] border-[#18171C]"
                    : "bg-[#FFFFFF] border-[#E6E3DD]"
                }`}
                activeOpacity={0.7}
              >
                <AppIcon
                  name={cat.icon as any}
                  size={13}
                  color={isSelected ? "#FFFFFF" : cat.color}
                />
                <Text
                  className={`text-[12px] font-semibold ${
                    isSelected ? "text-white" : "text-[#5F5C66]"
                  }`}
                >
                  {cat.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* ─── Registry Items List ─────────────────────────────────────────── */}
        <View className="px-4 mt-2">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-ink text-[16px] font-bold">
              Registry Items ({filteredItems.length})
            </Text>
            {isHost && (
              <TouchableOpacity
                onPress={() => setShowAddModal(true)}
                className="flex-row items-center gap-1 py-1 px-2.5 rounded-lg bg-[#F1EFEB] border border-[#E6E3DD]"
              >
                <AppIcon name="plus" size={12} color="#D23A5F" />
                <Text className="text-[#D23A5F] text-[12px] font-semibold">Add</Text>
              </TouchableOpacity>
            )}
          </View>

          {filteredItems.length === 0 ? (
            <View className="p-8 rounded-2xl bg-[#FFFFFF] border border-[#E6E3DD] items-center justify-center my-2">
              <View className="w-14 h-14 rounded-2xl bg-[#F1EFEB] items-center justify-center mb-3">
                <AppIcon name="gift" size={26} color="#D23A5F" />
              </View>
              <Text className="text-ink text-[16px] font-bold text-center">
                No items in this category yet
              </Text>
              <Text className="text-[#5F5C66] text-[13px] text-center mt-1 px-6">
                {isHost
                  ? "Tap 'Add Gift' above to add wishlist items or group cash funds for your guests!"
                  : "Check other categories or send a cash blessing directly!"}
              </Text>
              {isHost && (
                <TouchableOpacity
                  onPress={() => setShowAddModal(true)}
                  className="mt-4 px-4 py-2 bg-[#D23A5F] rounded-xl flex-row items-center gap-2"
                >
                  <AppIcon name="plus" size={14} color="#FFFFFF" />
                  <Text className="text-white text-[13px] font-semibold">Add first gift</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            filteredItems.map((item) => {
              const catMeta = CATEGORY_MAP[item.category] || CATEGORY_MAP.GENERAL;
              const priority = PRIORITY_META[item.priority] || PRIORITY_META.MEDIUM;
              const isClaimed = item.status === "CLAIMED" || item.status === "COMPLETED";
              const isFund = item.isGroupGift || item.category === "CASH_FUND";

              return (
                <View
                  key={item.id}
                  className={`p-4 mb-3 rounded-2xl bg-[#FFFFFF] border ${
                    isClaimed
                      ? "border-[#E6E3DD] opacity-85"
                      : "border-[#E6E3DD]"
                  }`}
                >
                  {/* Top category chip + priority badge */}
                  <View className="flex-row items-center justify-between mb-2">
                    <View
                      className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-md"
                      style={{ backgroundColor: "#F1EFEB" }}
                    >
                      <AppIcon name={catMeta.icon as any} size={11} color={catMeta.color} />
                      <Text
                        className="text-[12px] font-bold tracking-tight"
                        style={{ color: catMeta.color }}
                      >
                        {catMeta.label}
                      </Text>
                    </View>

                    <View className="flex-row items-center gap-1.5">
                      {item.priority === "HIGH" && (
                        <View
                          className="flex-row items-center gap-1 px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: priority.bg }}
                        >
                          <AppIcon name="star" size={10} color={priority.text} />
                          <Text
                            className="text-[12px] font-bold"
                            style={{ color: priority.text }}
                          >
                            {priority.label}
                          </Text>
                        </View>
                      )}

                      {/* Status indicator */}
                      {isClaimed ? (
                        <View className="flex-row items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F4EC]">
                          <AppIcon name="check" size={10} color="#1E7F55" />
                          <Text className="text-[#1E7F55] text-[12px] font-bold">
                            {item.status === "COMPLETED" ? "Funded" : "Claimed"}
                          </Text>
                        </View>
                      ) : (
                        <View className="px-2 py-0.5 rounded-full bg-[#EAF0FC]">
                          <Text className="text-[#2D5BBF] text-[12px] font-bold">Available</Text>
                        </View>
                      )}
                    </View>
                  </View>

                  {/* Title & description */}
                  <Text className="text-ink text-[16px] font-bold leading-snug">
                    {item.title}
                  </Text>
                  {item.description ? (
                    <Text className="text-[#5F5C66] text-[13px] mt-1 line-clamp-2">
                      {item.description}
                    </Text>
                  ) : null}

                  {/* Cash fund progress or target price */}
                  {isFund ? (
                    <View className="mt-3 p-3 rounded-xl bg-[#F1EFEB] border border-[#E6E3DD]">
                      <View className="flex-row items-baseline justify-between mb-1">
                        <Text className="text-[#5F5C66] text-[12px] font-semibold">
                          Group fund
                        </Text>
                        <Text className="text-[#A86E00] text-[13px] font-bold">
                          ₹{item.collectedAmount.toLocaleString("en-IN")}
                          {item.targetAmount ? ` / ₹${item.targetAmount.toLocaleString("en-IN")}` : ""}
                        </Text>
                      </View>

                      {item.targetAmount ? (
                        <View className="w-full h-2 bg-[#E6E3DD] rounded-full overflow-hidden mt-1">
                          <View
                            className="h-full bg-[#1E7F55] rounded-full"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round((item.collectedAmount / item.targetAmount) * 100)
                              )}%`,
                            }}
                          />
                        </View>
                      ) : null}

                      <Text className="text-[#5F5C66] text-[12px] mt-1.5">
                        Multiple guests can chip in any amount!
                      </Text>
                    </View>
                  ) : item.targetAmount ? (
                    <View className="flex-row items-center gap-1.5 mt-2">
                      <Text className="text-[#5F5C66] text-[12px]">Target Price:</Text>
                      <Text className="text-[#A86E00] text-[14px] font-bold">
                        ₹{item.targetAmount.toLocaleString("en-IN")}
                      </Text>
                    </View>
                  ) : null}

                  {/* Claimed by banner */}
                  {item.claimedBy ? (
                    <View className="flex-row items-center justify-between mt-3 pt-2.5 border-t border-[#E6E3DD]">
                      <View className="flex-row items-center gap-1.5">
                        <AppIcon name="heart" size={12} color="#D23A5F" />
                        <Text className="text-[#5F5C66] text-[12px] font-medium">
                          Promised by <Text className="font-bold text-ink">{item.claimedBy}</Text>
                        </Text>
                      </View>
                      {isHost && (
                        <TouchableOpacity
                          onPress={() => handleUnclaim(item)}
                          className="px-2 py-1 rounded bg-[#F1EFEB] border border-[#E6E3DD]"
                        >
                          <Text className="text-[#5F5C66] text-[12px] font-semibold">Reset</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ) : null}

                  {/* Action buttons */}
                  <View className="flex-row items-center gap-2 mt-3 pt-2.5 border-t border-[#E6E3DD]">
                    {item.externalUrl && (
                      <TouchableOpacity
                        onPress={() => Linking.openURL(item.externalUrl!)}
                        className="flex-row items-center gap-1 py-2 px-3 rounded-xl bg-[#F1EFEB] border border-[#E6E3DD]"
                        activeOpacity={0.7}
                      >
                        <AppIcon name="external-link" size={12} color="#18171C" />
                        <Text className="text-ink text-[12px] font-semibold">Store link</Text>
                      </TouchableOpacity>
                    )}

                    {isFund ? (
                      <TouchableOpacity
                        onPress={() => {
                          setSelectedItem(item);
                          setContribAmount("1000");
                          setShowContributeModal(true);
                        }}
                        className="flex-1 flex-row items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#D23A5F] active:opacity-90"
                      >
                        <AppIcon name="dollar-sign" size={14} color="#FFFFFF" />
                        <Text className="text-white text-[13px] font-bold">Contribute</Text>
                      </TouchableOpacity>
                    ) : !isClaimed ? (
                      <TouchableOpacity
                        onPress={() => {
                          setSelectedItem(item);
                          setShowClaimModal(true);
                        }}
                        className="flex-1 flex-row items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#D23A5F] active:opacity-90"
                      >
                        <AppIcon name="gift" size={14} color="#FFFFFF" />
                        <Text className="text-white text-[13px] font-bold">I'll gift this</Text>
                      </TouchableOpacity>
                    ) : null}

                    {isHost && (
                      <TouchableOpacity
                        onPress={() => handleDeleteItem(item)}
                        className="w-9 h-9 rounded-xl bg-[#FCEBEE] border border-[#C0354F]/30 items-center justify-center"
                        activeOpacity={0.7}
                      >
                        <AppIcon name="trash-2" size={14} color="#C0354F" />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* ─── Blessings & Love Notes Wall ─────────────────────────────────── */}
        <View className="px-4 mt-6">
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center gap-2">
              <AppIcon name="heart" size={16} color="#D23A5F" />
              <Text className="text-ink text-[16px] font-bold">
                Blessings & Love Notes ({data?.contributions.length || 0})
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                setSelectedItem(null);
                setShowContributeModal(true);
              }}
              className="py-1 px-2.5 rounded-lg bg-[#F1EFEB] border border-[#E6E3DD]"
            >
              <Text className="text-[#A86E00] text-[12px] font-semibold">+ Add Blessing</Text>
            </TouchableOpacity>
          </View>

          {data?.contributions && data.contributions.length > 0 ? (
            data.contributions.map((c) => (
              <View
                key={c.id}
                className="p-4 mb-2.5 rounded-2xl bg-[#FFFFFF] border border-[#E6E3DD]"
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2.5">
                    <View className="w-8 h-8 rounded-full bg-[#F1EFEB] border border-[#E6E3DD] items-center justify-center">
                      <Text className="text-[#A86E00] text-[12px] font-bold">
                        {c.contributorName.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View>
                      <Text className="text-ink text-[13px] font-bold">
                        {c.contributorName}
                      </Text>
                      {c.giftItem ? (
                        <Text className="text-[#5F5C66] text-[12px]">
                          towards {c.giftItem.title}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View className="items-end">
                    <Text className="text-[#1E7F55] text-[14px] font-bold">
                      +₹{c.amount.toLocaleString("en-IN")}
                    </Text>
                    {c.thanked ? (
                      <View className="flex-row items-center gap-1 mt-0.5">
                        <AppIcon name="check" size={10} color="#5F5C66" />
                        <Text className="text-[#5F5C66] text-[12px]">Thanked</Text>
                      </View>
                    ) : isHost ? (
                      <TouchableOpacity
                        onPress={() => handleThank(c)}
                        className="mt-1 px-2 py-0.5 rounded-full bg-[#F1EFEB] border border-[#E6E3DD]"
                      >
                        <Text className="text-[#A86E00] text-[12px] font-bold">Say thanks</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>

                {c.message ? (
                  <View className="mt-2.5 p-2.5 rounded-xl bg-[#F1EFEB] border border-[#E6E3DD]">
                    <Text className="text-[#5F5C66] text-[12px] italic leading-relaxed">
                      "{c.message}"
                    </Text>
                  </View>
                ) : null}
              </View>
            ))
          ) : (
            <View className="p-6 rounded-2xl bg-[#FFFFFF] border border-[#E6E3DD] items-center justify-center">
              <AppIcon name="smile" size={24} color="#8E8B95" />
              <Text className="text-ink text-[13px] font-semibold mt-2">
                No blessings posted yet
              </Text>
              <Text className="text-[#5F5C66] text-[12px] text-center mt-0.5">
                Be the first to chip in and send your heartwarming wishes!
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* ─── MODAL: Add Gift Item (Host Only) ────────────────────────────── */}
      <Modal visible={showAddModal} transparent animationType="slide">
        <View className="flex-1 bg-black/45 justify-end">
          <View className="bg-[#FFFFFF] border-t border-[#E6E3DD] rounded-t-3xl max-h-[88%] p-5 pb-8">
            <View className="flex-row items-center justify-between pb-3 border-b border-[#E6E3DD]">
              <View>
                <Text className="text-ink text-[17px] font-bold">Add a gift</Text>
                <Text className="text-[#5F5C66] text-[12px]">Add a wishlist item or group cash fund</Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full bg-[#F1EFEB] border border-[#E6E3DD] items-center justify-center"
              >
                <AppIcon name="x" size={16} color="#5F5C66" />
              </TouchableOpacity>
            </View>

            <ScrollView className="mt-4" showsVerticalScrollIndicator={false}>
              {/* Title */}
              <Text className="text-[#5F5C66] text-[12px] font-semibold mb-1">
                Item / Fund Title *
              </Text>
              <TextInput
                value={itemTitle}
                onChangeText={setItemTitle}
                placeholder="e.g. Honeymoon Dinner, Espresso Machine"
                placeholderTextColor="#A4A1A9"
                className="py-3 px-3.5 rounded-xl border border-[#E6E3DD] bg-[#F1EFEB] text-ink text-[14px] mb-3"
              />

              {/* Category Selector */}
              <Text className="text-[#5F5C66] text-[12px] font-semibold mb-1.5">
                Category
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
                <View className="flex-row gap-2">
                  {GIFT_CATEGORIES.filter((c) => c.key !== "ALL").map((cat) => {
                    const selected = itemCategory === cat.key;
                    return (
                      <TouchableOpacity
                        key={cat.key}
                        onPress={() => setItemCategory(cat.key)}
                        className={`flex-row items-center gap-1.5 px-3 py-1.5 rounded-lg border ${
                          selected
                            ? "bg-[#18171C] border-[#18171C]"
                            : "bg-[#F1EFEB] border-[#E6E3DD]"
                        }`}
                      >
                        <AppIcon
                          name={cat.icon as any}
                          size={11}
                          color={selected ? "#FFFFFF" : cat.color}
                        />
                        <Text
                          className={`text-[12px] font-semibold ${
                            selected ? "text-white" : "text-[#5F5C66]"
                          }`}
                        >
                          {cat.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>

              {/* Group Gift / Cash Fund Toggle */}
              <View className="flex-row items-center justify-between p-3 rounded-xl bg-[#F1EFEB] border border-[#E6E3DD] mb-3">
                <View className="flex-1 pr-3">
                  <Text className="text-ink text-[13px] font-bold">Group Fund (Chip-In)</Text>
                  <Text className="text-[#5F5C66] text-[12px]">
                    Allows multiple guests to contribute any amount
                  </Text>
                </View>
                <Switch
                  value={itemIsGroup || itemCategory === "CASH_FUND"}
                  onValueChange={setItemIsGroup}
                  trackColor={{ false: "#E6E3DD", true: "#D23A5F" }}
                  thumbColor="#18171C"
                />
              </View>

              {/* Target Price */}
              <Text className="text-[#5F5C66] text-[12px] font-semibold mb-1">
                Target Amount (₹ optional)
              </Text>
              <TextInput
                value={itemTargetAmount}
                onChangeText={setItemTargetAmount}
                placeholder="e.g. 5000"
                keyboardType="numeric"
                placeholderTextColor="#A4A1A9"
                className="py-3 px-3.5 rounded-xl border border-[#E6E3DD] bg-[#F1EFEB] text-ink text-[14px] mb-3"
              />

              {/* Priority */}
              <Text className="text-[#5F5C66] text-[12px] font-semibold mb-1.5">
                Priority
              </Text>
              <View className="flex-row gap-2 mb-3">
                {(["HIGH", "MEDIUM", "LOW"] as GiftPriority[]).map((p) => {
                  const selected = itemPriority === p;
                  const meta = PRIORITY_META[p];
                  return (
                    <TouchableOpacity
                      key={p}
                      onPress={() => setItemPriority(p)}
                      className={`flex-1 py-2 rounded-xl items-center border ${
                        selected
                          ? "bg-[#18171C] border-[#18171C]"
                          : "bg-[#F1EFEB] border-[#E6E3DD]"
                      }`}
                    >
                      <Text
                        className={`text-[12px] font-bold ${
                          selected ? "text-white" : "text-[#5F5C66]"
                        }`}
                      >
                        {meta.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Store URL */}
              <Text className="text-[#5F5C66] text-[12px] font-semibold mb-1">
                Online Store Link (Optional)
              </Text>
              <TextInput
                value={itemExternalUrl}
                onChangeText={setItemExternalUrl}
                placeholder="https://amazon.in/..."
                keyboardType="url"
                autoCapitalize="none"
                placeholderTextColor="#A4A1A9"
                className="py-3 px-3.5 rounded-xl border border-[#E6E3DD] bg-[#F1EFEB] text-ink text-[14px] mb-3"
              />

              {/* Description */}
              <Text className="text-[#5F5C66] text-[12px] font-semibold mb-1">
                Note for guests
              </Text>
              <TextInput
                value={itemDesc}
                onChangeText={setItemDesc}
                placeholder="Any preferences, color, or delivery notes..."
                multiline
                numberOfLines={3}
                placeholderTextColor="#A4A1A9"
                className="py-3 px-3.5 rounded-xl border border-[#E6E3DD] bg-[#F1EFEB] text-ink text-[14px] mb-4"
              />

              {/* Submit */}
              <TouchableOpacity
                onPress={handleAddItem}
                disabled={savingItem}
                className="py-3.5 bg-[#D23A5F] rounded-xl items-center active:opacity-90"
              >
                {savingItem ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text className="text-white text-[15px] font-bold">Add to registry</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL: Chip In / Cash Blessing ─────────────────────────────── */}
      <Modal visible={showContributeModal} transparent animationType="slide">
        <View className="flex-1 bg-black/45 justify-end">
          <View className="bg-[#FFFFFF] border-t border-[#E6E3DD] rounded-t-3xl max-h-[85%] p-5 pb-8">
            <View className="flex-row items-center justify-between pb-3 border-b border-[#E6E3DD]">
              <View>
                <Text className="text-ink text-[17px] font-bold">
                  {selectedItem ? `Chip in: ${selectedItem.title}` : "Send Celebration Blessing"}
                </Text>
                <Text className="text-[#5F5C66] text-[12px]">
                  Pledge your gift and share warm wishes with the host
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowContributeModal(false)}
                className="w-8 h-8 rounded-full bg-[#F1EFEB] border border-[#E6E3DD] items-center justify-center"
              >
                <AppIcon name="x" size={16} color="#5F5C66" />
              </TouchableOpacity>
            </View>

            <ScrollView className="mt-4" showsVerticalScrollIndicator={false}>
              {/* Quick Amount Pills */}
              <Text className="text-[#5F5C66] text-[12px] font-semibold mb-2">
                Select Amount (₹)
              </Text>
              <View className="flex-row flex-wrap gap-2 mb-3">
                {["500", "1000", "2500", "5000", "10000"].map((amt) => {
                  const isSel = contribAmount === amt;
                  return (
                    <TouchableOpacity
                      key={amt}
                      onPress={() => setContribAmount(amt)}
                      className={`px-4 py-2 rounded-xl border ${
                        isSel
                          ? "bg-[#18171C] border-[#18171C]"
                          : "bg-[#F1EFEB] border-[#E6E3DD]"
                      }`}
                    >
                      <Text
                        className={`text-[13px] font-bold ${
                          isSel ? "text-white" : "text-[#5F5C66]"
                        }`}
                      >
                        ₹{parseInt(amt, 10).toLocaleString("en-IN")}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Custom amount */}
              <Text className="text-[#5F5C66] text-[12px] font-semibold mb-1">
                Or Custom Amount (₹)
              </Text>
              <TextInput
                value={contribAmount}
                onChangeText={setContribAmount}
                placeholder="Amount in INR"
                placeholderTextColor="#A4A1A9"
                keyboardType="numeric"
                className="py-3 px-3.5 rounded-xl border border-[#E6E3DD] bg-[#F1EFEB] text-ink text-[16px] font-bold mb-3"
              />

              {/* Contributor Name */}
              {!contribAnonymous && (
                <>
                  <Text className="text-[#5F5C66] text-[12px] font-semibold mb-1">
                    Your Full Name *
                  </Text>
                  <TextInput
                    value={contribName}
                    onChangeText={setContribName}
                    placeholder="e.g. Priya & Rahul"
                    placeholderTextColor="#A4A1A9"
                    className="py-3 px-3.5 rounded-xl border border-[#E6E3DD] bg-[#F1EFEB] text-ink text-[14px] mb-3"
                  />
                </>
              )}

              {/* Anonymous Toggle */}
              <View className="flex-row items-center justify-between p-3 rounded-xl bg-[#F1EFEB] border border-[#E6E3DD] mb-3">
                <View className="flex-1 pr-3">
                  <Text className="text-ink text-[13px] font-bold">
                    Secret Well-Wisher (Anonymous)
                  </Text>
                  <Text className="text-[#5F5C66] text-[12px]">
                    Hide your name on the public blessings wall
                  </Text>
                </View>
                <Switch
                  value={contribAnonymous}
                  onValueChange={setContribAnonymous}
                  trackColor={{ false: "#E6E3DD", true: "#D23A5F" }}
                  thumbColor="#18171C"
                />
              </View>

              {/* Message */}
              <Text className="text-[#5F5C66] text-[12px] font-semibold mb-1">
                Message
              </Text>
              <TextInput
                value={contribMessage}
                onChangeText={setContribMessage}
                placeholder="Wishing you a lifetime of joy and happiness!"
                multiline
                numberOfLines={3}
                placeholderTextColor="#A4A1A9"
                className="py-3 px-3.5 rounded-xl border border-[#E6E3DD] bg-[#F1EFEB] text-ink text-[14px] mb-4"
              />

              {/* Submit */}
              <TouchableOpacity
                onPress={handleContribute}
                disabled={submittingContrib}
                className="py-3.5 bg-[#D23A5F] rounded-xl items-center active:opacity-90"
              >
                {submittingContrib ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text className="text-white text-[15px] font-bold">
                    Send Blessing (₹{parseInt(contribAmount || "0", 10).toLocaleString("en-IN")})
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL: Claim Gift Item ─────────────────────────────────────── */}
      <Modal visible={showClaimModal} transparent animationType="slide">
        <View className="flex-1 bg-black/45 justify-end">
          <View className="bg-[#FFFFFF] border-t border-[#E6E3DD] rounded-t-3xl p-5 pb-8">
            <View className="flex-row items-center justify-between pb-3 border-b border-[#E6E3DD]">
              <View>
                <Text className="text-ink text-[17px] font-bold">Reserve this gift</Text>
                <Text className="text-[#5F5C66] text-[12px]">
                  Promise to gift "{selectedItem?.title}"
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowClaimModal(false)}
                className="w-8 h-8 rounded-full bg-[#F1EFEB] border border-[#E6E3DD] items-center justify-center"
              >
                <AppIcon name="x" size={16} color="#5F5C66" />
              </TouchableOpacity>
            </View>

            <View className="mt-4">
              <Text className="text-[#5F5C66] text-[13px] leading-relaxed mb-3">
                By claiming this item, other guests will see it as reserved so the host doesn't
                receive duplicates! You can buy it online or bring it in person.
              </Text>

              <Text className="text-[#5F5C66] text-[12px] font-semibold mb-1">
                Your Full Name *
              </Text>
              <TextInput
                value={claimantName}
                onChangeText={setClaimantName}
                placeholder="e.g. Vikram Sharma"
                placeholderTextColor="#A4A1A9"
                className="py-3 px-3.5 rounded-xl border border-[#E6E3DD] bg-[#F1EFEB] text-ink text-[14px] mb-4"
              />

              <TouchableOpacity
                onPress={handleClaim}
                disabled={submittingClaim}
                className="py-3.5 bg-[#D23A5F] rounded-xl items-center active:opacity-90"
              >
                {submittingClaim ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text className="text-white text-[15px] font-bold">Reserve gift</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL: Celebration Popup ───────────────────────────────────── */}
      <Modal visible={showCelebration} transparent animationType="fade">
        <View className="flex-1 bg-black/45 items-center justify-center px-6">
          <View className="w-full bg-[#FFFFFF] border border-[#E6E3DD] rounded-3xl p-6 items-center">
            <View className="w-16 h-16 rounded-full bg-[#F1EFEB] border-2 border-[#D23A5F] items-center justify-center mb-3">
              <AppIcon name="gift" size={30} color="#A86E00" />
            </View>

            <Text className="text-ink text-[20px] font-bold text-center">
              Thank you!
            </Text>

            <Text className="text-[#5F5C66] text-[14px] text-center mt-2 leading-relaxed">
              {celebrationMsg}
            </Text>

            <TouchableOpacity
              onPress={() => setShowCelebration(false)}
              className="mt-6 w-full py-3 bg-[#D23A5F] rounded-xl items-center"
            >
              <Text className="text-white text-[14px] font-bold">Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
