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
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { AppIcon } from "@/components/ui/pro-icon";
import { useAuthStore } from "@/store/auth.store";
import { BASE_URL } from "@/lib/api";
import { getPublicConfig } from "@/lib/config.api";
import {
  subscriptionsApi,
  type SubscriptionPlan,
  type Subscription,
  type RazorpayOrderResponse,
} from "@/lib/subscriptions.api";

type IntervalFilter = "MONTHLY" | "YEARLY";

function formatDate(iso?: string | null) {
  if (!iso) return "Always Active";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatPrice(amount: number) {
  if (amount === 0) return "Free";
  return "₹" + amount.toLocaleString("en-IN");
}

function findMonthlyCounterpart(plan: SubscriptionPlan, all: SubscriptionPlan[]) {
  if (plan.interval !== "YEARLY" || plan.price <= 0) return null;
  const monthlySlug = plan.slug.replace(/-yearly$/, "-monthly");
  if (monthlySlug === plan.slug) return null;
  return (
    all.find((p) => p.slug === monthlySlug && p.interval === "MONTHLY" && p.price > 0) ?? null
  );
}

function bestYearlySavingsPct(all: SubscriptionPlan[]): number | null {
  let best: number | null = null;
  for (const plan of all) {
    const monthly = findMonthlyCounterpart(plan, all);
    if (!monthly) continue;
    const fullYearMonthly = monthly.price * 12;
    if (fullYearMonthly <= plan.price) continue;
    const pct = Math.round(((fullYearMonthly - plan.price) / fullYearMonthly) * 100);
    if (best === null || pct > best) best = pct;
  }
  return best;
}

function planFacts(plan: SubscriptionPlan, all: SubscriptionPlan[]): string[] {
  const facts: string[] = [];

  // Real copy straight from the admin-managed plan description
  if (plan.description) {
    for (const part of plan.description.split(/,\s+/)) {
      const text = part.trim();
      if (!text) continue;
      facts.push(text.charAt(0).toUpperCase() + text.slice(1));
    }
  }

  if (plan.price === 0) {
    facts.push("Free forever — no card required");
  } else if (plan.interval === "YEARLY") {
    const monthly = findMonthlyCounterpart(plan, all);
    if (monthly) {
      const perMonth = Math.round(plan.price / 12);
      const pct = Math.round(((monthly.price * 12 - plan.price) / (monthly.price * 12)) * 100);
      facts.push(
        `Billed yearly — about ${formatPrice(perMonth)}/month instead of ${formatPrice(
          monthly.price
        )}/month (save ${pct}%)`
      );
    } else {
      facts.push(`Billed ${formatPrice(plan.price)} per year`);
    }
  } else {
    facts.push(`Billed ${formatPrice(plan.price)} per month`);
  }

  return facts;
}

export default function SubscriptionsScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const role = user?.role ?? "CUSTOMER";

  const [interval, setInterval] = useState<IntervalFilter>("MONTHLY");
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [activeSub, setActiveSub] = useState<Subscription | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedPlanForCheckout, setSelectedPlanForCheckout] = useState<SubscriptionPlan | null>(null);
  const [initiatingOrder, setInitiatingOrder] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [allPlans, mySub] = await Promise.all([
        subscriptionsApi.listPlans(role),
        subscriptionsApi.getMySubscription(),
      ]);
      setPlans(allPlans);
      setActiveSub(mySub);
      setNow(Date.now());
    } catch (err: any) {
      console.error("Failed to load subscription data", err);
    }
  }, [role]);

  // Block admin users — admins don't take memberships
  useEffect(() => {
    if (role === "ADMIN") {
      Alert.alert(
        "Not available",
        "Membership & Plans are not applicable for admin accounts.",
        [{ text: "Go Back", onPress: () => router.back() }]
      );
      return;
    }
    setLoading(true);
    loadData().finally(() => setLoading(false));
  }, [loadData, role]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  // Real Razorpay Subscription Checkout
  async function handleSelectPlan(plan: SubscriptionPlan, opts: { renew?: boolean } = {}) {
    if (!opts.renew && activeSub?.planId === plan.id && activeSub.status === "ACTIVE") {
      Alert.alert(
        "Already active",
        plan.price > 0 && activeSub.endDate
          ? `You're on this plan until ${formatDate(activeSub.endDate)}. You can renew from 7 days before it ends.`
          : "You are already on this plan."
      );
      return;
    }

    setInitiatingOrder(true);
    setSelectedPlanForCheckout(plan);

    try {
      const order = await subscriptionsApi.createOrder(plan.id);

      if (order.free) {
        Alert.alert("Plan activated", "Your free plan is now active.");
        await loadData();
        return;
      }

      // Open official Razorpay Checkout via authenticated in-app browser session
      const checkoutUrl = `${BASE_URL}/api/subscriptions/checkout?orderId=${encodeURIComponent(order.orderId!)}`;

      const result = await WebBrowser.openAuthSessionAsync(
        checkoutUrl,
        "celebratehub://payment-success"
      );

      if (result.type === "success" && result.url) {
        const queryString = result.url.split("?")[1] || "";
        const params = new URLSearchParams(queryString);
        const paymentId = params.get("razorpay_payment_id");
        const orderId = params.get("razorpay_order_id") || order.orderId!;
        const signature = params.get("razorpay_signature");

        if (paymentId && signature) {
          setProcessingPayment(true);
          await subscriptionsApi.verifyPayment({
            planId: plan.id,
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: signature,
          });

          Alert.alert(
            "Payment successful",
            opts.renew ? `${plan.name} has been renewed.` : `${plan.name} is now active.`,
            [{ text: "Done", onPress: () => loadData() }]
          );
        } else {
          Alert.alert("Payment Cancelled", "Payment was not completed.");
        }
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err.message || "Could not complete Razorpay checkout.";
      Alert.alert(err?.response ? "Plans & billing" : "Payment error", msg);
    } finally {
      setInitiatingOrder(false);
      setProcessingPayment(false);
      setSelectedPlanForCheckout(null);
    }
  }

  const isPaid = !!activeSub && activeSub.plan.price > 0;
  const daysLeft =
    isPaid && activeSub!.endDate
      ? Math.ceil((new Date(activeSub!.endDate).getTime() - now) / (24 * 60 * 60 * 1000))
      : null;
  const canRenew = isPaid && daysLeft !== null && daysLeft <= 7;

  async function handleContactConcierge() {
    try {
      const cfg = await getPublicConfig();
      if (cfg.support.whatsapp) {
        const text = encodeURIComponent("Hi! I'm a Celebrate Club member and would like help planning my event.");
        await Linking.openURL(`https://wa.me/${cfg.support.whatsapp}?text=${text}`);
      } else if (cfg.support.phone) {
        await Linking.openURL(`tel:${cfg.support.phone.replace(/\s/g, "")}`);
      } else if (cfg.support.email) {
        await Linking.openURL(`mailto:${cfg.support.email}`);
      } else {
        Alert.alert("Concierge", "Our concierge team will be available here soon.");
      }
    } catch {
      Alert.alert("Concierge", "Couldn't open the concierge contact. Please try again.");
    }
  }

  const filteredPlans = plans.filter((p) => p.price === 0 || p.interval === interval);
  const annualSavingsPct = bestYearlySavingsPct(plans);
  const recommendedPlanId = filteredPlans.find((p) => p.price > 0)?.id;

  if (role === "ADMIN") {
    return (
      <View className="flex-1 bg-[#F6F5F2] items-center justify-center p-6">
        <StatusBar style="dark" />
        <View className="w-16 h-16 rounded-3xl bg-[#FFFFFF] border border-[#E6E3DD] items-center justify-center mb-4">
          <AppIcon name="shield" size={28} color="#D23A5F" />
        </View>
        <Text className="text-[20px] font-bold text-ink text-center mb-2">
          Admin account
        </Text>
        <Text className="text-[14px] text-[#5F5C66] text-center mb-6 leading-relaxed max-w-xs">
          As the platform owner, you have full unrestricted access to all features. Personal subscriptions and memberships are not applicable.
        </Text>
        <TouchableOpacity
          onPress={() => router.back()}
          className="bg-[#D23A5F] px-6 py-3.5 rounded-2xl active:bg-[#B42E4F]"
        >
          <Text className="text-white font-bold text-[14px]">Back to home</Text>
        </TouchableOpacity>
      </View>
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
              className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E6E3DD] items-center justify-center active:bg-[#F1EFEB]"
            >
              <AppIcon name="arrow-left" size={18} color="#18171C" />
            </TouchableOpacity>
            <View>
              <Text className="text-[20px] font-bold text-ink tracking-tight">
                Plans & billing
              </Text>
              <Text className="text-[12px] text-[#5F5C66] mt-0.5">
                {role === "PROVIDER" ? "Get more enquiries and bookings" : "VIP celebration planning"}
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

        {loading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color="#D23A5F" />
            <Text className="text-[#5F5C66] text-[13px] mt-3">Loading membership plans...</Text>
          </View>
        ) : (
          <ScrollView
            className="flex-1 px-5"
            contentContainerStyle={{ paddingTop: 16, paddingBottom: 40 }}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#D23A5F" />
            }
          >
            {/* Active Subscription Banner */}
            {activeSub ? (
              <View className="bg-[#FFFFFF] border border-[#E6E3DD] rounded-3xl p-5 mb-6">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    <View className="w-8 h-8 rounded-full bg-[#E6F4EC] border border-[#1E7F55]/30 items-center justify-center">
                      <AppIcon name="check" size={16} color="#1E7F55" />
                    </View>
                    <View>
                      <Text className="text-[#5F5C66] text-[12px] font-semibold">
                        Current plan
                      </Text>
                      <Text className="text-ink text-[17px] font-bold">
                        {activeSub.plan.name}
                      </Text>
                    </View>
                  </View>
                  <View className="bg-[#E6F4EC] border border-[#1E7F55]/40 px-2.5 py-1 rounded-full">
                    <Text className="text-[#1E7F55] text-[12px] font-bold">
                      {activeSub.status}
                    </Text>
                  </View>
                </View>

                <View className="mt-4 pt-3.5 border-t border-[#E6E3DD] flex-row items-center justify-between">
                  <View>
                    <Text className="text-[#5F5C66] text-[12px]">
                      {activeSub.endDate ? "Valid until" : "Valid"}
                    </Text>
                    <Text className="text-ink text-[13px] font-semibold mt-0.5">
                      {activeSub.endDate ? formatDate(activeSub.endDate) : "No expiry"}
                    </Text>
                  </View>
                  <View>
                    <Text className="text-[#5F5C66] text-[12px]">Billing</Text>
                    <Text className="text-ink text-[13px] font-semibold mt-0.5">
                      {formatPrice(activeSub.plan.price)} / {activeSub.plan.interval.toLowerCase()}
                    </Text>
                  </View>
                  {canRenew && (
                    <TouchableOpacity
                      onPress={() => handleSelectPlan(activeSub.plan, { renew: true })}
                      disabled={initiatingOrder || processingPayment}
                      className="bg-[#D23A5F] px-3 py-1.5 rounded-xl active:bg-[#B42E4F]"
                    >
                      <Text className="text-white text-[12px] font-bold">Renew</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {isPaid && daysLeft !== null && (
                  <Text className={`text-[12px] mt-3 ${daysLeft <= 7 ? "text-[#A86E00] font-semibold" : "text-[#5F5C66]"}`}>
                    {daysLeft <= 0
                      ? "Your plan ends today."
                      : daysLeft <= 7
                      ? `Ends in ${daysLeft} day${daysLeft === 1 ? "" : "s"}. Renew now; your remaining days are added on.`
                      : "Plans don't renew automatically. We'll remind you a week before it ends."}
                  </Text>
                )}

                {isPaid && role === "CUSTOMER" && (
                  <TouchableOpacity
                    onPress={handleContactConcierge}
                    className="mt-3 flex-row items-center justify-center gap-2 py-3 rounded-xl bg-[#E6F4EC] border border-[#1E7F55]/30"
                  >
                    <AppIcon name="message-circle" size={15} color="#1E7F55" />
                    <Text className="text-[#1E7F55] text-[13px] font-bold">Contact your concierge</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : null}

            {/* Monthly / Annual Toggle */}
            <View className="flex-row items-center justify-center mb-6">
              <View className="flex-row bg-[#ECEAE6] p-1 rounded-2xl w-full max-w-xs">
                <TouchableOpacity
                  onPress={() => setInterval("MONTHLY")}
                  className={`flex-1 py-2.5 rounded-xl items-center justify-center ${
                    interval === "MONTHLY" ? "bg-[#FFFFFF]" : ""
                  }`}
                >
                  <Text
                    className={`text-[13px] font-semibold ${
                      interval === "MONTHLY" ? "text-ink" : "text-[#5F5C66]"
                    }`}
                  >
                    Monthly
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setInterval("YEARLY")}
                  className={`flex-1 py-2.5 rounded-xl items-center justify-center flex-row gap-1.5 ${
                    interval === "YEARLY" ? "bg-[#FFFFFF]" : ""
                  }`}
                >
                  <Text
                    className={`text-[13px] font-semibold ${
                      interval === "YEARLY" ? "text-ink" : "text-[#5F5C66]"
                    }`}
                  >
                    Annual
                  </Text>
                  {annualSavingsPct !== null && annualSavingsPct > 0 && (
                    <View className="bg-[#A86E00] px-1.5 py-0.5 rounded-md">
                      <Text className="text-white text-[12px] font-bold">
                        Save {annualSavingsPct}%
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* Plans List */}
            <View className="gap-4">
              {filteredPlans.map((plan) => {
                const isCurrent = activeSub
                  ? activeSub.planId === plan.id && activeSub.status === "ACTIVE"
                  : plan.price === 0;
                const isPaid = plan.price > 0;

                // Facts derived from the real plan record (description + pricing)
                const features = planFacts(plan, plans);
                const isRecommended = plan.id === recommendedPlanId;

                return (
                  <View
                    key={plan.id}
                    className={`bg-[#FFFFFF] rounded-3xl p-5 border ${
                      isCurrent
                        ? "border-[#1E7F55]"
                        : isPaid
                        ? "border-[#D23A5F]"
                        : "border-[#E6E3DD]"
                    }`}
                  >
                    {isCurrent ? (
                      <View className="self-start bg-[#E6F4EC] border border-[#1E7F55]/40 px-3 py-1 rounded-full mb-3 flex-row items-center gap-1.5">
                        <AppIcon name="check" size={11} color="#1E7F55" />
                        <Text className="text-[#1E7F55] text-[12px] font-bold">
                          Current plan
                        </Text>
                      </View>
                    ) : isRecommended ? (
                      <View className="self-start bg-[#D23A5F] px-3 py-1 rounded-full mb-3">
                        <Text className="text-white text-[12px] font-bold">
                          Recommended
                        </Text>
                      </View>
                    ) : null}

                    <View className="flex-row items-baseline justify-between">
                      <View>
                        <Text className="text-[18px] font-bold text-ink">
                          {plan.name}
                        </Text>
                        <Text className="text-[12px] text-[#5F5C66] mt-0.5 leading-relaxed max-w-[240px]">
                          {plan.description}
                        </Text>
                      </View>

                      <View className="items-end">
                        <Text className="text-[24px] font-bold text-ink">
                          {formatPrice(plan.price)}
                        </Text>
                        {isPaid && (
                          <Text className="text-[12px] text-[#5F5C66]">
                            /{plan.interval === "YEARLY" ? "year" : "month"}
                          </Text>
                        )}
                      </View>
                    </View>

                    {/* Features List */}
                    <View className="mt-4 pt-4 border-t border-[#E6E3DD] gap-2.5">
                      {features.map((f, i) => (
                        <View key={i} className="flex-row items-center gap-2.5">
                          <View
                            className={`w-5 h-5 rounded-full items-center justify-center ${
                              isCurrent || isPaid
                                ? "bg-[#E6F4EC] border border-[#1E7F55]/30"
                                : "bg-[#F1EFEB] border border-[#E6E3DD]"
                            }`}
                          >
                            <AppIcon
                              name="check"
                              size={12}
                              color={isCurrent || isPaid ? "#1E7F55" : "#5F5C66"}
                            />
                          </View>
                          <Text className="text-[13px] text-[#5F5C66] font-medium flex-1">
                            {f}
                          </Text>
                        </View>
                      ))}
                    </View>

                    {/* Action Button */}
                    <TouchableOpacity
                      disabled={isCurrent || initiatingOrder}
                      onPress={() => handleSelectPlan(plan)}
                      className={`mt-5 py-3.5 rounded-2xl items-center justify-center flex-row gap-2 ${
                        isCurrent
                          ? "bg-[#F1EFEB] border border-[#E6E3DD]"
                          : isPaid
                          ? "bg-[#D23A5F] active:bg-[#B42E4F]"
                          : "bg-[#F1EFEB] border border-[#E6E3DD] active:bg-[#E6E3DD]"
                      }`}
                    >
                      {initiatingOrder && selectedPlanForCheckout?.id === plan.id ? (
                        <ActivityIndicator
                          size="small"
                          color="#FFFFFF"
                        />
                      ) : (
                        <>
                          {isPaid && !isCurrent && (
                            <AppIcon name="credit-card" size={15} color="#FFFFFF" />
                          )}
                          <Text
                            className={`text-[14px] font-bold ${
                              isCurrent
                                ? "text-[#5F5C66]"
                                : "text-ink"
                            }`}
                          >
                            {isCurrent
                              ? "Current Plan"
                              : isPaid
                              ? "Upgrade with Razorpay"
                              : "Downgrade to Free Plan"}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>

            {/* Razorpay Trust Badge */}
            <View className="mt-8 items-center justify-center flex-row gap-2">
              <AppIcon name="shield" size={16} color="#D23A5F" />
              <Text className="text-[12px] text-[#5F5C66] font-medium">
                Encrypted 256-bit payments powered by Razorpay
              </Text>
            </View>
          </ScrollView>
        )}
      </SafeAreaView>
    </View>
  );
}
