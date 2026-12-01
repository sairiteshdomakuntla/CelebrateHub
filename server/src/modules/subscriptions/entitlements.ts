import { prisma } from "../../lib/prisma.js";

// ─── What each plan unlocks ──────────────────────────────────────────────────
//
// Vendors
//   Free (Starter): can accept up to FREE_VENDOR_MONTHLY_LEADS enquiries per calendar month.
//   Pro (any paid vendor plan): unlimited, offered new enquiries before free vendors, Pro badge.
//
// Customers
//   Free (Standard): up to FREE_CUSTOMER_GUEST_LIMIT guests per event.
//   Club (any paid customer plan): unlimited guests, priority matching (enquiries reach
//   extra vendors and are shown first in vendors' feeds), concierge contact.
//
// Limits can be tuned without a deploy through PlatformSetting rows with these keys.

const DEFAULTS = {
  FREE_VENDOR_MONTHLY_LEADS: 5,
  FREE_CUSTOMER_GUEST_LIMIT: 50,
  CLUB_EXTRA_VENDORS_PER_LEAD: 3,
};

export async function getLimit(key: keyof typeof DEFAULTS): Promise<number> {
  try {
    const setting = await prisma.platformSetting.findUnique({ where: { key } });
    const parsed = setting ? parseInt(setting.value, 10) : NaN;
    return !isNaN(parsed) && parsed >= 0 ? parsed : DEFAULTS[key];
  } catch {
    return DEFAULTS[key];
  }
}

export function planLimitError(message: string) {
  return Object.assign(new Error(message), { statusCode: 403, code: "PLAN_LIMIT_REACHED" });
}

/** Active, unexpired, paid subscription for a user (or null if on the free plan). */
export async function getActivePaidSubscription(userId: string) {
  return prisma.subscription.findFirst({
    where: {
      userId,
      status: "ACTIVE",
      plan: { price: { gt: 0 } },
      OR: [{ endDate: null }, { endDate: { gt: new Date() } }],
    },
    orderBy: { endDate: "desc" },
    include: { plan: true },
  });
}

export async function hasPaidPlan(userId: string): Promise<boolean> {
  return !!(await getActivePaidSubscription(userId));
}

/** Which of these users currently have a paid plan (one query, for ranking lists). */
export async function paidUserIds(userIds: string[]): Promise<Set<string>> {
  if (userIds.length === 0) return new Set();
  const subs = await prisma.subscription.findMany({
    where: {
      userId: { in: userIds },
      status: "ACTIVE",
      plan: { price: { gt: 0 } },
      OR: [{ endDate: null }, { endDate: { gt: new Date() } }],
    },
    select: { userId: true },
  });
  return new Set(subs.map((s) => s.userId));
}

export function startOfMonth(d = new Date()): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** Enquiries a vendor has accepted this calendar month (cancelled bookings don't count). */
export async function acceptedThisMonth(providerId: string): Promise<number> {
  return prisma.booking.count({
    where: { providerId, createdAt: { gte: startOfMonth() }, status: { not: "CANCELLED" } },
  });
}

/** Plan summary for a vendor, shown in the app. */
export async function vendorPlanStatus(providerId: string, userId: string) {
  const [isPro, used, limit] = await Promise.all([
    hasPaidPlan(userId),
    acceptedThisMonth(providerId),
    getLimit("FREE_VENDOR_MONTHLY_LEADS"),
  ]);
  return {
    isPro,
    monthlyAccepted: used,
    monthlyLimit: isPro ? null : limit,
    limitReached: !isPro && used >= limit,
  };
}
