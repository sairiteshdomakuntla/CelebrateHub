import { prisma } from "../lib/prisma.js";
import { assignDefaultFreePlan } from "../modules/auth/auth.service.js";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function formatDate(d: Date) {
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

async function notify(userId: string, title: string, body: string) {
  try {
    await prisma.notification.create({ data: { userId, type: "SUBSCRIPTION", title, body } });
  } catch (err) {
    console.warn("[subscriptions job] notification failed:", err);
  }
}

// Paid plans are one-time payments, so instead of silently lapsing we remind
// the user 7 days and 1 day before the end date, then move them to the free plan.
export async function runSubscriptionJob() {
  const now = new Date();

  // 1. Reminder: 7 days before
  const sevenDay = await prisma.subscription.findMany({
    where: {
      status: "ACTIVE",
      reminder7SentAt: null,
      plan: { price: { gt: 0 } },
      endDate: { gt: new Date(now.getTime() + DAY), lte: new Date(now.getTime() + 7 * DAY) },
    },
    include: { plan: true },
  });
  for (const sub of sevenDay) {
    // Claim the reminder first so it is never sent twice
    const claimed = await prisma.subscription.updateMany({
      where: { id: sub.id, reminder7SentAt: null },
      data: { reminder7SentAt: now },
    });
    if (claimed.count === 0) continue;
    await notify(
      sub.userId,
      `Your ${sub.plan.name} plan ends soon`,
      `Your plan is active until ${formatDate(sub.endDate!)}. Renew from Plans & billing to keep your benefits; any days left are added on.`
    );
  }

  // 2. Reminder: 1 day before
  const oneDay = await prisma.subscription.findMany({
    where: {
      status: "ACTIVE",
      reminder1SentAt: null,
      plan: { price: { gt: 0 } },
      endDate: { gt: now, lte: new Date(now.getTime() + DAY) },
    },
    include: { plan: true },
  });
  for (const sub of oneDay) {
    const claimed = await prisma.subscription.updateMany({
      where: { id: sub.id, reminder1SentAt: null },
      data: { reminder1SentAt: now, reminder7SentAt: sub.reminder7SentAt ?? now },
    });
    if (claimed.count === 0) continue;
    await notify(
      sub.userId,
      `Your ${sub.plan.name} plan ends tomorrow`,
      `Renew today from Plans & billing so you don't lose your benefits.`
    );
  }

  // 3. Expire ended plans and move the user to the free plan
  const expired = await prisma.subscription.findMany({
    where: { status: "ACTIVE", endDate: { lte: now } },
    include: { plan: true, user: { select: { role: true } } },
  });
  for (const sub of expired) {
    const claimed = await prisma.subscription.updateMany({
      where: { id: sub.id, status: "ACTIVE" },
      data: { status: "EXPIRED" },
    });
    if (claimed.count === 0) continue;

    const stillActive = await prisma.subscription.count({ where: { userId: sub.userId, status: "ACTIVE" } });
    if (stillActive === 0) {
      await assignDefaultFreePlan(sub.userId, sub.user.role);
    }
    if (sub.plan.price > 0) {
      await notify(
        sub.userId,
        `Your ${sub.plan.name} plan has ended`,
        "You're now on the free plan. You can renew any time from Plans & billing."
      );
    }
  }
}

export function startSubscriptionJob() {
  const run = () =>
    runSubscriptionJob().catch((err) => console.error("[subscriptions job] failed:", err));
  setTimeout(run, 30_000); // shortly after boot
  setInterval(run, HOUR);
}
