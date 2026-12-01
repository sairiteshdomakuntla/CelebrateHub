import Razorpay from "razorpay";
import { getActivePaidSubscription } from "./entitlements.js";
import crypto from "crypto";
import { prisma } from "../../lib/prisma.js";
import type { VerifyPaymentDto } from "./subscriptions.schema.js";

function getRazorpayInstance(): Razorpay {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;

  if (!key_id || !key_secret) {
    throw Object.assign(
      new Error(
        "Razorpay API credentials not configured. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server/.env"
      ),
      { statusCode: 500 }
    );
  }

  return new Razorpay({ key_id, key_secret });
}

function planMatchesRole(slug: string, role: string) {
  if (role === "PROVIDER") return slug.startsWith("provider-");
  if (role === "CUSTOMER") return slug.startsWith("customer-");
  return false;
}

// ─── List Plans ───────────────────────────────────────────────────────────────

export async function listPlans(role?: string) {
  if (role === "ADMIN") {
    return [];
  }

  let where: any = { isActive: true };

  if (role === "PROVIDER") {
    where.slug = { startsWith: "provider-" };
  } else if (role === "CUSTOMER") {
    where.slug = { startsWith: "customer-" };
  }

  return prisma.subscriptionPlan.findMany({
    where,
    orderBy: { price: "asc" },
  });
}

// ─── Get User's Active Subscription ───────────────────────────────────────────

export async function getMySubscription(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });

  // Admin accounts are platform owners and never have personal subscriptions
  if (!user || user.role === "ADMIN") {
    return null;
  }

  let subscription = await prisma.subscription.findFirst({
    where: {
      userId,
      status: "ACTIVE",
    },
    orderBy: { createdAt: "desc" },
    include: {
      plan: true,
    },
  });

  if (subscription && subscription.endDate && new Date(subscription.endDate) < new Date()) {
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: "EXPIRED" },
    });
    subscription = null;
  }

  // If no active subscription exists, automatically assign the default Free plan for their role
  if (!subscription) {
    const freePlanSlug = user.role === "PROVIDER" ? "provider-starter" : "customer-standard";
    let freePlan = await prisma.subscriptionPlan.findUnique({
      where: { slug: freePlanSlug },
    });

    if (!freePlan) {
      freePlan = await prisma.subscriptionPlan.findFirst({
        where: {
          slug: { startsWith: user.role === "PROVIDER" ? "provider-" : "customer-" },
          price: 0,
          isActive: true,
        },
      });
    }

    if (freePlan) {
      subscription = await prisma.subscription.create({
        data: {
          userId: user.id,
          planId: freePlan.id,
          status: "ACTIVE",
          startDate: new Date(),
          endDate: null, // Free tier never expires
          autoRenew: true,
          paymentProvider: "FREE",
          externalId: `free_default_${user.id.slice(0, 8)}_${Date.now()}`,
        },
        include: { plan: true },
      });
    }
  }

  return subscription;
}

// ─── Create Razorpay Order ────────────────────────────────────────────────────

export async function createRazorpayOrder(userId: string, planId: string) {
  const plan = await prisma.subscriptionPlan.findUnique({
    where: { id: planId },
  });

  if (!plan || !plan.isActive) {
    throw Object.assign(new Error("Subscription plan not found or inactive"), { statusCode: 404 });
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw Object.assign(new Error("User not found"), { statusCode: 404 });
  }

  if (user.role === "ADMIN") {
    throw Object.assign(
      new Error("Admin accounts are platform owners and do not require subscriptions."),
      { statusCode: 403 }
    );
  }

  if (!planMatchesRole(plan.slug, user.role)) {
    throw Object.assign(new Error("This plan isn't available for your account type."), { statusCode: 400 });
  }

  // 1. Free plan activation
  if (plan.price === 0) {
    const existingActive = await prisma.subscription.findFirst({
      where: { userId, status: "ACTIVE", planId: plan.id },
      include: { plan: true },
    });
    if (existingActive) {
      return {
        free: true,
        message: "You are already active on this free plan",
        subscription: existingActive,
      };
    }

    // Never throw away a paid plan the user still has time left on
    const paid = await getActivePaidSubscription(userId);
    if (paid) {
      throw Object.assign(
        new Error(
          `You're on ${paid.plan.name} until ${paid.endDate ? new Date(paid.endDate).toLocaleDateString("en-IN") : "further notice"}. You'll move to the free plan automatically after that.`
        ),
        { statusCode: 409 }
      );
    }

    await prisma.subscription.updateMany({
      where: { userId, status: "ACTIVE" },
      data: { status: "CANCELLED" },
    });

    const now = new Date();
    const subscription = await prisma.subscription.create({
      data: {
        userId,
        planId: plan.id,
        status: "ACTIVE",
        startDate: now,
        endDate: null, // Free plan never expires
        autoRenew: true,
        paymentProvider: "FREE",
        externalId: `free_${userId.slice(0, 8)}_${Date.now()}`,
      },
      include: { plan: true },
    });

    return {
      free: true,
      message: "Free plan activated successfully",
      subscription,
    };
  }

  // 2. Real Razorpay Order Creation via official SDK
  const razorpay = getRazorpayInstance();
  const amountPaise = plan.price * 100;
  const receipt = `sub_${userId.slice(0, 8)}_${Date.now()}`;

  const order = await razorpay.orders.create({
    amount: amountPaise,
    currency: "INR",
    receipt,
    notes: {
      userId,
      planId: plan.id,
      planName: plan.name,
    },
  });

  return {
    free: false,
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: process.env.RAZORPAY_KEY_ID!,
    plan: {
      id: plan.id,
      name: plan.name,
      description: plan.description,
      price: plan.price,
      currency: plan.currency,
      interval: plan.interval,
    },
    user: {
      name: user.name,
      email: user.email,
      phone: user.phone,
    },
  };
}

// ─── Render Razorpay Checkout HTML ────────────────────────────────────────────

export async function getCheckoutHtml(orderId: string) {
  // This page is opened in a browser without the app's login, so nothing from
  // the URL except the order ID is trusted: the user and plan come from the
  // Razorpay order that was created for them by an authenticated request.
  let order: any;
  try {
    order = await getRazorpayInstance().orders.fetch(orderId);
  } catch {
    throw Object.assign(new Error("Checkout link is invalid or has expired."), { statusCode: 404 });
  }
  if (!order || order.status === "paid") {
    throw Object.assign(new Error("This order has already been paid or is no longer valid."), { statusCode: 410 });
  }
  const notes = (order.notes ?? {}) as Record<string, unknown>;
  const planId = String(notes.planId ?? "");
  const userId = String(notes.userId ?? "");

  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
  if (!plan) throw Object.assign(new Error("Plan not found"), { statusCode: 404 });

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw Object.assign(new Error("User not found"), { statusCode: 404 });

  // Safe embedding of values inside the inline <script>
  const js = (v: unknown) => JSON.stringify(v ?? "").replace(/</g, "\\u003c");
  const html = (v: unknown) =>
    String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c]!);

  if (user.role === "ADMIN") {
    throw Object.assign(
      new Error("Admin accounts are platform owners and do not require subscriptions."),
      { statusCode: 403 }
    );
  }

  const keyId = process.env.RAZORPAY_KEY_ID;
  const amountPaise = plan.price * 100;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Razorpay Checkout · CelebrateHub</title>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      background: #F7F7F5;
      color: #1C1C1E;
      text-align: center;
      padding: 20px;
    }
    .card {
      background: #FFFFFF;
      border: 1px solid #E5E4E0;
      border-radius: 20px;
      padding: 32px 24px;
      max-width: 360px;
      width: 100%;
      box-shadow: 0 4px 20px rgba(0,0,0,0.06);
    }
    .spinner {
      border: 3px solid #F0EEEA;
      border-top: 3px solid #1C1C1E;
      border-radius: 50%;
      width: 36px;
      height: 36px;
      animation: spin 0.8s linear infinite;
      margin: 0 auto 16px;
    }
    @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
    .btn {
      background: #1C1C1E;
      color: #FFFFFF;
      border: none;
      padding: 14px 24px;
      border-radius: 14px;
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
      width: 100%;
      margin-top: 20px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="spinner"></div>
    <h2 style="font-size: 18px; margin: 0 0 8px;">Opening Razorpay Checkout</h2>
    <p style="color: #6E6E73; font-size: 14px; margin: 0;">${html(plan.name)} · ₹${plan.price}</p>
    <button class="btn" id="rzp-btn" onclick="openRzp()">Tap to Open Razorpay</button>
  </div>

  <script>
    var options = {
      "key": ${js(keyId)},
      "amount": ${js(String(amountPaise))},
      "currency": "INR",
      "name": "CelebrateHub",
      "description": ${js(`${plan.name} (${plan.interval})`)},
      "order_id": ${js(orderId)},
      "prefill": {
        "name": ${js(user.name)},
        "email": ${js(user.email)},
        "contact": ${js(user.phone)}
      },
      "theme": {
        "color": "#1C1C1E"
      },
      "handler": function (response) {
        var url = "celebratehub://payment-success?" +
          "razorpay_payment_id=" + encodeURIComponent(response.razorpay_payment_id) +
          "&razorpay_order_id=" + encodeURIComponent(response.razorpay_order_id) +
          "&razorpay_signature=" + encodeURIComponent(response.razorpay_signature) +
          "&plan_id=" + encodeURIComponent(${js(planId)});
        window.location.href = url;
      },
      "modal": {
        "ondismiss": function() {
          window.location.href = "celebratehub://payment-cancelled";
        }
      }
    };

    var rzp = new Razorpay(options);
    function openRzp() {
      rzp.open();
    }
    window.onload = function() {
      setTimeout(openRzp, 300);
    };
  </script>
</body>
</html>`;
}

// ─── Verify Payment with Razorpay SDK & Signature ─────────────────────────────

export async function verifyRazorpayPayment(userId: string, dto: VerifyPaymentDto) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (user?.role === "ADMIN") {
    throw Object.assign(
      new Error("Admin accounts are platform owners and do not require subscriptions."),
      { statusCode: 403 }
    );
  }

  const plan = await prisma.subscriptionPlan.findUnique({
    where: { id: dto.planId },
  });

  if (!plan) {
    throw Object.assign(new Error("Plan not found"), { statusCode: 404 });
  }

  // Idempotent: the same payment can only ever activate one subscription
  const alreadyActivated = await prisma.subscription.findFirst({
    where: { paymentProvider: "RAZORPAY", externalId: dto.razorpay_payment_id },
    include: { plan: true },
  });
  if (alreadyActivated) {
    if (alreadyActivated.userId !== userId) {
      throw Object.assign(new Error("This payment belongs to another account."), { statusCode: 403 });
    }
    return { message: "Subscription already active.", subscription: alreadyActivated };
  }

  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) {
    throw Object.assign(
      new Error("RAZORPAY_KEY_SECRET is not configured on the server"),
      { statusCode: 500 }
    );
  }

  // 1. Strict HMAC SHA256 Signature Verification
  const text = `${dto.razorpay_order_id}|${dto.razorpay_payment_id}`;
  const generatedSignature = crypto
    .createHmac("sha256", keySecret)
    .update(text)
    .digest("hex");

  if (generatedSignature !== dto.razorpay_signature) {
    throw Object.assign(
      new Error("Invalid Razorpay payment signature. Payment cannot be verified."),
      { statusCode: 400 }
    );
  }

  // 2. Fetch Payment + Order from Razorpay and make sure they match this user & plan.
  //    (The signature only proves the payment belongs to the order; the order's
  //    notes and amount prove which plan was actually paid for.)
  const razorpay = getRazorpayInstance();
  try {
    const [payment, order] = await Promise.all([
      razorpay.payments.fetch(dto.razorpay_payment_id),
      razorpay.orders.fetch(dto.razorpay_order_id),
    ]);
    if (!payment || (payment.status !== "captured" && payment.status !== "authorized")) {
      throw Object.assign(
        new Error(`Payment has not been captured yet. Razorpay status: ${payment?.status}`),
        { statusCode: 400 }
      );
    }
    const notes = (order?.notes ?? {}) as Record<string, unknown>;
    const paidAmount = Number(payment.amount);
    if (
      payment.order_id !== dto.razorpay_order_id ||
      String(notes.userId) !== userId ||
      String(notes.planId) !== plan.id ||
      Number(order.amount) !== plan.price * 100 ||
      paidAmount !== Number(order.amount)
    ) {
      throw Object.assign(
        new Error("This payment doesn't match the selected plan. Please contact support."),
        { statusCode: 400 }
      );
    }
  } catch (err: any) {
    if (err.statusCode) throw err;
    throw Object.assign(
      new Error(`Failed to fetch payment details from Razorpay: ${err.message}`),
      { statusCode: 400 }
    );
  }

  // 3. Renewing or switching early never loses paid days: the new period
  //    starts when the current paid one ends.
  const now = new Date();
  const currentPaid = await getActivePaidSubscription(userId);
  const periodStart =
    currentPaid?.endDate && new Date(currentPaid.endDate) > now ? new Date(currentPaid.endDate) : now;
  const DAY = 24 * 60 * 60 * 1000;
  const endDate = new Date(periodStart.getTime() + (plan.interval === "YEARLY" ? 365 : 30) * DAY);

  // The new subscription replaces whatever is active now
  await prisma.subscription.updateMany({
    where: { userId, status: "ACTIVE" },
    data: { status: "CANCELLED" },
  });

  const subscription = await prisma.subscription.create({
    data: {
      userId,
      planId: plan.id,
      status: "ACTIVE",
      startDate: now,
      endDate,
      // One-time payments: the plan does not renew by itself; the user is
      // reminded before it ends and renews with one tap.
      autoRenew: false,
      paymentProvider: "RAZORPAY",
      externalId: dto.razorpay_payment_id,
    },
    include: { plan: true },
  });

  // 5. Create in-app Notification
  try {
    await prisma.notification.create({
      data: {
        userId,
        type: "SUBSCRIPTION",
        title: "Subscription Activated! 🎉",
        body: `Your payment was verified. You are now active on the ${plan.name} plan until ${endDate.toLocaleDateString("en-IN")}.`,
      },
    });
  } catch (nErr) {
    console.warn("Could not create subscription notification:", nErr);
  }

  return {
    message: "Subscription activated successfully!",
    subscription,
  };
}

// ─── Cancel Subscription ──────────────────────────────────────────────────────

export async function cancelSubscription(userId: string) {
  const activeSub = await prisma.subscription.findFirst({
    where: { userId, status: "ACTIVE" },
    include: { plan: true },
  });

  if (!activeSub) {
    throw Object.assign(new Error("No active subscription found"), { statusCode: 404 });
  }

  if (activeSub.plan.price === 0) {
    throw Object.assign(new Error("The Free tier is always active and does not need to be cancelled."), {
      statusCode: 400,
    });
  }

  // The user has already paid for this period, so they keep the plan until it
  // ends; it simply won't renew. getMySubscription() moves them to the free
  // plan once endDate has passed.
  const updated = await prisma.subscription.update({
    where: { id: activeSub.id },
    data: { autoRenew: false },
    include: { plan: true },
  });

  const until = updated.endDate ? new Date(updated.endDate).toLocaleDateString("en-IN") : null;
  return {
    message: until
      ? `Auto-renew turned off. You keep ${updated.plan.name} until ${until}.`
      : "Auto-renew turned off.",
    subscription: updated,
  };
}

// ─── Admin: List All Subscriptions ────────────────────────────────────────────

export async function adminListSubscriptions() {
  return prisma.subscription.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
      plan: true,
    },
  });
}
