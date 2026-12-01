import bcrypt from "bcryptjs";
import { prisma } from "../../lib/prisma.js";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../../lib/jwt.js";
import { getActivePaidSubscription } from "../subscriptions/entitlements.js";
import type {
  RegisterDto,
  RegisterProviderDto,
  LoginDto,
  CreateUserDto,
  IdentifyDto,
  BecomeProviderDto,
} from "./auth.schema.js";

const SALT_ROUNDS = 12;
const REFRESH_TOKEN_EXPIRY_DAYS = 7;

// ─── Helpers ────────────────────────────────────────────────────────────────

function refreshTokenExpiresAt(): Date {
  const d = new Date();
  d.setDate(d.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);
  return d;
}

export function buildTokenPair(userId: string, role: string) {
  const accessToken = signAccessToken({ userId, role });
  const refreshToken = signRefreshToken({ userId, role });
  return { accessToken, refreshToken };
}

export async function persistSession(
  userId: string,
  refreshToken: string,
  ipAddress?: string,
  userAgent?: string
) {
  await prisma.userSession.create({
    data: {
      userId,
      refreshToken,
      expiresAt: refreshTokenExpiresAt(),
      ipAddress,
      userAgent,
    },
  });
}

export async function assignDefaultFreePlan(userId: string, role: string, tx: any = prisma) {
  if (role === "ADMIN") return;
  try {
    const slug = role === "PROVIDER" ? "provider-starter" : "customer-standard";
    let freePlan = await tx.subscriptionPlan.findUnique({ where: { slug } });
    if (!freePlan) {
      freePlan = await tx.subscriptionPlan.findFirst({
        where: {
          slug: { startsWith: role === "PROVIDER" ? "provider-" : "customer-" },
          price: 0,
          isActive: true,
        },
      });
    }
    if (freePlan) {
      await tx.subscription.create({
        data: {
          userId,
          planId: freePlan.id,
          status: "ACTIVE",
          startDate: new Date(),
          endDate: null,
          autoRenew: true,
          paymentProvider: "FREE",
          externalId: `free_init_${userId.slice(0, 8)}_${Date.now()}`,
        },
      });
    }
  } catch (err) {
    console.warn("Could not assign default free plan:", err);
  }
}

// ─── Public: Customer self-registration ──────────────────────────────────────

export async function register(
  dto: RegisterDto,
  meta?: { ipAddress?: string; userAgent?: string }
) {
  // Check uniqueness
  if (dto.email) {
    const existing = await prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) throw new Error("An account with this email already exists");
  }
  if (dto.phone) {
    const existing = await prisma.user.findUnique({ where: { phone: dto.phone } });
    if (existing) throw new Error("An account with this phone number already exists");
  }

  const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

  const user = await prisma.user.create({
    data: {
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      passwordHash,
      role: "CUSTOMER",
    },
  });

  await assignDefaultFreePlan(user.id, "CUSTOMER");

  const { accessToken, refreshToken } = buildTokenPair(user.id, user.role);
  await persistSession(user.id, refreshToken, meta?.ipAddress, meta?.userAgent);

  return {
    user: sanitizeUser(user),
    accessToken,
    refreshToken,
  };
}

// ─── Public: Provider self-registration & onboarding ──────────────────────────

export async function registerProvider(
  dto: RegisterProviderDto,
  meta?: { ipAddress?: string; userAgent?: string }
) {
  // Check uniqueness
  if (dto.email) {
    const existing = await prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) throw new Error("An account with this email already exists");
  }
  if (dto.phone) {
    const existing = await prisma.user.findUnique({ where: { phone: dto.phone } });
    if (existing) throw new Error("An account with this phone number already exists");
  }

  const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

  // Create User + Provider in a transaction
  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        passwordHash,
        role: "PROVIDER",
      },
    });

    const provider = await createProviderRecords(tx, user.id, dto);

    await assignDefaultFreePlan(user.id, "PROVIDER", tx);

    return { user, provider };
  });

  const { accessToken, refreshToken } = buildTokenPair(result.user.id, result.user.role);
  await persistSession(result.user.id, refreshToken, meta?.ipAddress, meta?.userAgent);

  return {
    user: sanitizeUser(result.user),
    provider: result.provider,
    accessToken,
    refreshToken,
  };
}

// ─── Public: Login (all roles) ───────────────────────────────────────────────

export async function login(
  dto: LoginDto,
  meta?: { ipAddress?: string; userAgent?: string }
) {
  const user = dto.email
    ? await prisma.user.findUnique({ where: { email: dto.email } })
    : await prisma.user.findUnique({ where: { phone: dto.phone } });

  if (!user || !user.passwordHash) {
    throw new Error("Invalid credentials");
  }

  if (user.status !== "ACTIVE") {
    throw new Error("Your account has been suspended or deactivated");
  }

  const valid = await bcrypt.compare(dto.password, user.passwordHash);
  if (!valid) throw new Error("Invalid credentials");

  // Update last login
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const { accessToken, refreshToken } = buildTokenPair(user.id, user.role);
  await persistSession(user.id, refreshToken, meta?.ipAddress, meta?.userAgent);

  return {
    user: sanitizeUser(user),
    accessToken,
    refreshToken,
  };
}

// ─── Refresh token rotation ───────────────────────────────────────────────────

export async function refreshToken(
  token: string,
  meta?: { ipAddress?: string; userAgent?: string }
) {
  // Verify the JWT signature first
  const payload = verifyRefreshToken(token);

  // Find matching session
  const session = await prisma.userSession.findUnique({
    where: { refreshToken: token },
    include: { user: true },
  });

  if (!session || session.revokedAt || session.expiresAt < new Date()) {
    throw new Error("Invalid or expired refresh token");
  }

  if (session.userId !== payload.userId) {
    throw new Error("Token mismatch");
  }

  if (session.user.status !== "ACTIVE") {
    await prisma.userSession.updateMany({
      where: { userId: session.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw new Error("Your account has been suspended or deactivated");
  }

  // Revoke old session
  await prisma.userSession.update({
    where: { id: session.id },
    data: { revokedAt: new Date() },
  });

  // Issue new pair
  const { accessToken, refreshToken: newRefreshToken } = buildTokenPair(
    session.user.id,
    session.user.role
  );
  await persistSession(session.user.id, newRefreshToken, meta?.ipAddress, meta?.userAgent);

  return {
    user: sanitizeUser(session.user),
    accessToken,
    refreshToken: newRefreshToken,
  };
}

// ─── Logout ───────────────────────────────────────────────────────────────────

export async function logout(token: string) {
  await prisma.userSession.updateMany({
    where: { refreshToken: token, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// ─── Admin: Create any user ───────────────────────────────────────────────────

export async function adminCreateUser(dto: CreateUserDto) {
  if (dto.email) {
    const existing = await prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) throw new Error("An account with this email already exists");
  }
  if (dto.phone) {
    const existing = await prisma.user.findUnique({ where: { phone: dto.phone } });
    if (existing) throw new Error("An account with this phone number already exists");
  }

  const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

  const user = await prisma.user.create({
    data: {
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      passwordHash,
      role: dto.role,
    },
  });

  // If provider role, create the Provider record
  if (dto.role === "PROVIDER") {
    await prisma.provider.create({
      data: {
        userId: user.id,
        businessName: dto.businessName!,
        description: dto.description,
        serviceArea: dto.serviceArea,
      },
    });
  }

  await assignDefaultFreePlan(user.id, dto.role);

  return { user: sanitizeUser(user) };
}

// ─── Sanitize ─────────────────────────────────────────────────────────────────

export function sanitizeUser(user: {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  status: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: Date;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    createdAt: user.createdAt,
  };
}

// ─── Unified sign-in: does an account exist for this email / phone? ─────────
// Lets the app show one entry screen and branch to "enter password",
// "continue with Google" or "create account" without asking the user to pick.

export async function identify(dto: IdentifyDto) {
  const user = dto.email
    ? await prisma.user.findUnique({ where: { email: dto.email } })
    : await prisma.user.findUnique({ where: { phone: dto.phone } });

  if (!user) {
    return { exists: false, hasPassword: false, hasGoogle: false, firstName: null };
  }

  return {
    exists: true,
    hasPassword: !!user.passwordHash,
    hasGoogle: !!user.googleId,
    firstName: user.name.split(" ")[0] ?? null,
  };
}

// ─── Shared provider onboarding writes ───────────────────────────────────────

const ALL_DAYS = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
] as const;

async function createProviderRecords(
  tx: any,
  userId: string,
  dto: Pick<
    BecomeProviderDto,
    | "businessName"
    | "description"
    | "serviceArea"
    | "serviceRadiusKm"
    | "latitude"
    | "longitude"
    | "pricingMin"
    | "pricingMax"
  > & { categoryIds?: string[] }
) {
  const provider = await tx.provider.create({
    data: {
      userId,
      businessName: dto.businessName.trim(),
      description: dto.description?.trim() || null,
      serviceArea: dto.serviceArea.trim(),
      serviceRadiusKm: dto.serviceRadiusKm || 25,
      latitude: dto.latitude != null ? String(dto.latitude) : null,
      longitude: dto.longitude != null ? String(dto.longitude) : null,
      pricingMin: dto.pricingMin || null,
      pricingMax: dto.pricingMax || null,
      verificationStatus: "PENDING",
    },
  });

  if (dto.categoryIds && dto.categoryIds.length > 0) {
    await tx.providerCategory.createMany({
      data: dto.categoryIds.map((categoryId) => ({ providerId: provider.id, categoryId })),
      skipDuplicates: true,
    });
  }

  await tx.providerAvailability.createMany({
    data: ALL_DAYS.map((dayOfWeek) => ({
      providerId: provider.id,
      dayOfWeek,
      startTime: "09:00",
      endTime: "21:00",
      isAvailable: true,
    })),
    skipDuplicates: true,
  });

  return provider;
}

// ─── Authenticated: convert a customer account into a provider account ───────

export async function becomeProvider(
  userId: string,
  dto: BecomeProviderDto,
  meta?: { ipAddress?: string; userAgent?: string }
) {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    include: { provider: true },
  });
  if (!existing) throw new Error("User not found");
  if (existing.status !== "ACTIVE") {
    throw new Error("Your account has been suspended or deactivated");
  }
  if (existing.role === "ADMIN") throw new Error("Admin accounts cannot become providers");
  if (existing.role === "PROVIDER" || existing.provider) {
    throw new Error("This account is already registered as a provider");
  }

  if (dto.phone && dto.phone !== existing.phone) {
    const taken = await prisma.user.findUnique({ where: { phone: dto.phone } });
    if (taken && taken.id !== userId) {
      throw new Error("An account with this phone number already exists");
    }
  }
  if (!existing.phone && !dto.phone) {
    throw new Error("A phone number is required so customers can reach you");
  }

  // A paid customer plan doesn't carry over to a vendor account: make sure the
  // user has explicitly confirmed before it's ended.
  if (!dto.acknowledgePlanLoss) {
    const paid = await getActivePaidSubscription(userId);
    if (paid) {
      throw Object.assign(
        new Error(
          `Your ${paid.plan.name} membership (valid until ${paid.endDate ? new Date(paid.endDate).toLocaleDateString("en-IN") : "—"}) will end when you switch to a business account, and it isn't refundable.`
        ),
        { statusCode: 409, code: "PAID_PLAN_ACTIVE" }
      );
    }
  }

  const user = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: userId },
      data: {
        role: "PROVIDER",
        ...(dto.phone && !existing.phone ? { phone: dto.phone } : {}),
      },
    });

    await createProviderRecords(tx, userId, dto);

    // Swap the customer plan for the provider starter plan
    await tx.subscription.updateMany({
      where: { userId, status: "ACTIVE" },
      data: { status: "CANCELLED" },
    });
    await assignDefaultFreePlan(userId, "PROVIDER", tx);

    return updated;
  });

  // The role lives inside the JWT, so old tokens must be replaced
  await prisma.userSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  const { accessToken, refreshToken } = buildTokenPair(user.id, user.role);
  await persistSession(user.id, refreshToken, meta?.ipAddress, meta?.userAgent);

  return { user: sanitizeUser(user), accessToken, refreshToken };
}
