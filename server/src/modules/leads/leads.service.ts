import { prisma } from "../../lib/prisma.js";
import type { AcceptLeadDto, DeclineLeadDto } from "./leads.schema.js";
import {
  getLimit,
  hasPaidPlan,
  paidUserIds,
  planLimitError,
  startOfMonth,
  vendorPlanStatus,
} from "../subscriptions/entitlements.js";

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Helper to get or verify a provider for a given user
async function getProviderForUser(userId: string) {
  let provider = await prisma.provider.findUnique({
    where: { userId },
  });

  if (!provider) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.role !== "PROVIDER") {
      throw Object.assign(new Error("Provider profile not found"), { statusCode: 404 });
    }
    provider = await prisma.provider.create({
      data: {
        userId,
        businessName: user.name || "My Business",
        isAvailable: true,
      },
    });
  }

  return provider;
}

// Only admin-verified vendors take part in lead matching. Vendors that are
// still in review (PENDING), REJECTED or SUSPENDED receive no enquiries.
export function canReceiveLeads(provider: { verificationStatus: string }) {
  return provider.verificationStatus === "VERIFIED";
}

// An enquiry is only "open" while its event is still upcoming and active.
export function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

// A function (not a constant) so "today" is evaluated on every query
export function openEventFilter() {
  return {
    status: { notIn: ["CANCELLED", "COMPLETED"] as ("CANCELLED" | "COMPLETED")[] },
    eventDate: { gte: startOfToday() },
  };
}

function isEventOpen(event: { status: string; eventDate: Date }) {
  return (
    event.status !== "CANCELLED" &&
    event.status !== "COMPLETED" &&
    new Date(event.eventDate).getTime() >= startOfToday().getTime()
  );
}

const WEEKDAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

// Day of the week the event falls on, in the event's own timezone
function eventWeekday(eventDate: Date, timezone?: string | null): string {
  try {
    return new Date(eventDate)
      .toLocaleDateString("en-US", { weekday: "long", timeZone: timezone || "Asia/Kolkata" })
      .toUpperCase();
  } catch {
    return WEEKDAYS[new Date(eventDate).getDay()];
  }
}

// ─── Lead Generation & Matching ───────────────────────────────────────────────

// INSTANT_LEAD_MATCHING setting — when disabled, leads are not pushed out at
// creation time; they are matched on-demand the next time a provider opens
// their leads feed (see getProviderLeads).
export async function isInstantLeadMatchingEnabled(): Promise<boolean> {
  try {
    const setting = await prisma.platformSetting.findUnique({
      where: { key: "INSTANT_LEAD_MATCHING" },
    });
    if (!setting) return true;
    return setting.value !== "false";
  } catch {
    return true;
  }
}

export async function distributeLeadsForService(eventServiceId: string) {
  const service = await prisma.eventService.findUnique({
    where: { id: eventServiceId },
    include: {
      event: {
        include: { customer: { select: { id: true, name: true, phone: true } } },
      },
      category: { select: { id: true, name: true, slug: true, icon: true } },
    },
  });

  if (!service) return null;

  // 1. Ensure Lead record exists
  const lead = await prisma.lead.upsert({
    where: { eventServiceId: service.id },
    create: {
      eventServiceId: service.id,
      status: "PENDING",
      expiresAt: service.event.eventDate || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    },
    update: {},
  });

  if (lead.status !== "PENDING") {
    return lead; // Already accepted, expired or cancelled
  }

  // Never send enquiries for past, cancelled or completed events
  if (!isEventOpen(service.event)) {
    return prisma.lead.update({ where: { id: lead.id }, data: { status: "EXPIRED" } });
  }

  // 2. Find eligible providers offering this category. Vendors must have set
  //    their base location on the map so distance can be checked.
  const eligibleProviders = await prisma.provider.findMany({
    where: {
      isAvailable: true,
      // Only admin-verified vendors receive enquiries
      verificationStatus: "VERIFIED",
      user: { status: "ACTIVE" },
      latitude: { not: null },
      longitude: { not: null },
      categories: {
        some: { categoryId: service.categoryId },
      },
    },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      availability: true,
    },
  });

  // 3. How many vendors receive each enquiry (Club members reach a few more)
  let maxProviders = 5;
  try {
    const setting = await prisma.platformSetting.findUnique({
      where: { key: "MAX_PROVIDERS_PER_LEAD" },
    });
    if (setting?.value) {
      const parsed = parseInt(setting.value, 10);
      if (!isNaN(parsed) && parsed > 0) maxProviders = parsed;
    }
  } catch {
    // fallback to 5
  }
  const customerIsClub = await hasPaidPlan(service.event.customerId);
  if (customerIsClub) maxProviders += await getLimit("CLUB_EXTRA_VENDORS_PER_LEAD");

  // 4. Weekly availability: if a vendor has set a schedule, they must be working that day
  const weekday = eventWeekday(service.event.eventDate, service.event.timezone);
  let candidates = eligibleProviders.filter((p) => {
    if (!p.availability || p.availability.length === 0) return true;
    return p.availability.some((slot) => slot.dayOfWeek === weekday && slot.isAvailable);
  });

  // 5. Distance: only vendors whose service radius covers the venue
  const eventLat = service.event.latitude ? parseFloat(String(service.event.latitude)) : null;
  const eventLng = service.event.longitude ? parseFloat(String(service.event.longitude)) : null;
  const eventHasPin = eventLat !== null && eventLng !== null && !isNaN(eventLat) && !isNaN(eventLng);
  const distanceKm = new Map<string, number>();
  if (eventHasPin) {
    candidates = candidates.filter((p) => {
      const d = haversineKm(eventLat!, eventLng!, parseFloat(String(p.latitude)), parseFloat(String(p.longitude)));
      distanceKm.set(p.id, d);
      return d <= (p.serviceRadiusKm || 25);
    });
  }

  // 6. Free vendors who have used this month's allowance aren't offered new
  //    enquiries (it would take a slot from a vendor who can actually accept)
  const proUserIds = await paidUserIds(candidates.map((p) => p.userId));
  const freeLimit = await getLimit("FREE_VENDOR_MONTHLY_LEADS");
  const freeIds = candidates.filter((p) => !proUserIds.has(p.userId)).map((p) => p.id);
  if (freeIds.length > 0) {
    const usage = await prisma.booking.groupBy({
      by: ["providerId"],
      where: { providerId: { in: freeIds }, createdAt: { gte: startOfMonth() }, status: { not: "CANCELLED" } },
      _count: { _all: true },
    });
    const atLimit = new Set(usage.filter((u) => u._count._all >= freeLimit).map((u) => u.providerId));
    candidates = candidates.filter((p) => !atLimit.has(p.id));
  }

  // 7. Ranking: Pro vendors first, then nearest first
  const sortedProviders = [...candidates].sort((a, b) => {
    const aPro = proUserIds.has(a.userId) ? 0 : 1;
    const bPro = proUserIds.has(b.userId) ? 0 : 1;
    if (aPro !== bPro) return aPro - bPro;
    return (distanceKm.get(a.id) ?? 0) - (distanceKm.get(b.id) ?? 0);
  });

  const targetedProviders = sortedProviders.slice(0, maxProviders);

  await Promise.all(
    targetedProviders.map(async (provider) => {
      try {
        const existingLp = await prisma.leadProvider.findUnique({
          where: {
            leadId_providerId: {
              leadId: lead.id,
              providerId: provider.id,
            },
          },
        });

        if (!existingLp) {
          await prisma.leadProvider.create({
            data: {
              leadId: lead.id,
              providerId: provider.id,
              status: "PENDING",
              notifiedAt: new Date(),
            },
          });

          // Send in-app notification to provider
          try {
            await prisma.notification.create({
              data: {
                userId: provider.userId,
                type: "LEAD",
                title: `New Lead: ${service.category.name}`,
                body: `Celebration request for ${service.event.title || service.event.type} in ${service.event.location}. Tap to review and accept!`,
              },
            });
          } catch (err) {
            console.warn("Could not create lead notification:", err);
          }
        }
      } catch (err) {
        console.warn("Error matching provider to lead:", err);
      }
    })
  );

  return lead;
}

export async function distributeLeadsForEvent(eventId: string) {
  const services = await prisma.eventService.findMany({
    where: { eventId },
    select: { id: true },
  });

  return Promise.all(services.map((svc) => distributeLeadsForService(svc.id)));
}

// Ensure all existing event services in DB have leads generated & distributed
export async function syncAllPendingLeads() {
  const services = await prisma.eventService.findMany({
    where: {
      lead: null,
    },
    select: { id: true },
  });

  for (const s of services) {
    await distributeLeadsForService(s.id);
  }
}

// ─── Provider Lead Endpoints ──────────────────────────────────────────────────

export async function getProviderLeads(
  userId: string,
  tab: "available" | "accepted" | "history" = "available"
) {
  const provider = await getProviderForUser(userId);
  const eligible = canReceiveLeads(provider);

  // Vendors in review / rejected / suspended have no available enquiries
  if (tab === "available" && !eligible) return [];

  // Sync any orphaned services so provider gets latest available leads
  await syncAllPendingLeads();

  // If provider has categories, make sure any existing leads for those categories are distributed to them
  const providerCategories = !eligible ? [] : await prisma.providerCategory.findMany({
    where: { providerId: provider.id },
    select: { categoryId: true },
  });

  if (providerCategories.length > 0) {
    const categoryIds = providerCategories.map((c) => c.categoryId);
    const unlinkedServices = await prisma.eventService.findMany({
      where: {
        categoryId: { in: categoryIds },
        lead: {
          status: "PENDING",
          providers: {
            none: { providerId: provider.id },
          },
        },
      },
      select: { id: true },
    });

    for (const svc of unlinkedServices) {
      await distributeLeadsForService(svc.id);
    }
  }

  let statusFilter: any;
  if (tab === "available") {
    statusFilter = {
      providerId: provider.id,
      status: { in: ["PENDING", "VIEWED"] },
      lead: { status: "PENDING", eventService: { event: openEventFilter() } },
    };
  } else if (tab === "accepted") {
    statusFilter = {
      providerId: provider.id,
      status: "ACCEPTED",
      lead: { booking: { status: { not: "CANCELLED" } } },
    };
  } else {
    // history: declined, expired, lead accepted by someone else,
    // enquiries for events that have passed or were cancelled, and cancelled bookings
    statusFilter = {
      providerId: provider.id,
      OR: [
        { status: { in: ["DECLINED", "EXPIRED"] } },
        {
          lead: {
            status: { in: ["ACCEPTED", "EXPIRED", "CANCELLED"] },
            acceptedProviderId: { not: provider.id },
          },
        },
        {
          status: { in: ["PENDING", "VIEWED"] },
          lead: { status: "PENDING", eventService: { event: { NOT: openEventFilter() } } },
        },
        { status: "ACCEPTED", lead: { booking: { status: "CANCELLED" } } },
      ],
    };
  }

  const leadProviders = await prisma.leadProvider.findMany({
    where: statusFilter,
    orderBy: { createdAt: "desc" },
    include: {
      lead: {
        include: {
          booking: {
            include: {
              customer: {
                select: { id: true, name: true, phone: true, email: true },
              },
            },
          },
          eventService: {
            include: {
              category: { select: { id: true, name: true, slug: true, icon: true } },
              event: {
                include: {
                  customer: { select: { id: true, name: true, phone: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  // Club members' enquiries are flagged as priority and listed first
  const clubCustomers = await paidUserIds([
    ...new Set(leadProviders.map((lp) => lp.lead.eventService.event.customerId)),
  ]);

  const items = leadProviders.map((lp) => {
    const event = lp.lead.eventService.event;
    const category = lp.lead.eventService.category;
    const isAcceptedByMe = lp.status === "ACCEPTED";

    return {
      leadProviderId: lp.id,
      leadId: lp.lead.id,
      leadStatus: lp.lead.status,
      myStatus: lp.status,
      notifiedAt: lp.notifiedAt,
      viewedAt: lp.viewedAt,
      respondedAt: lp.respondedAt,
      createdAt: lp.createdAt,
      service: {
        id: lp.lead.eventService.id,
        category: category,
        requirements: lp.lead.eventService.requirements,
      },
      event: {
        id: event.id,
        title: event.title,
        type: event.type,
        eventDate: event.eventDate,
        startTime: event.startTime,
        endTime: event.endTime,
        location: event.location,
        guestCount: event.guestCount,
        budgetMin: event.budgetMin,
        budgetMax: event.budgetMax,
        requirements: event.requirements,
        status: event.status,
        customer: isAcceptedByMe
          ? event.customer
          : { id: event.customer.id, name: event.customer.name, phone: null },
      },
      booking: lp.lead.booking
        ? {
            id: lp.lead.booking.id,
            status: lp.lead.booking.status,
            agreedPrice: lp.lead.booking.agreedPrice,
            currency: lp.lead.booking.currency,
            confirmedAt: lp.lead.booking.confirmedAt,
            customer: lp.lead.booking.customer,
          }
        : null,
      priority: clubCustomers.has(event.customerId),
    };
  });

  if (tab === "available") {
    items.sort((a, b) => Number(b.priority) - Number(a.priority));
  }
  return items;
}

// ─── Provider Lead Stats (Badge counts) ───────────────────────────────────────

export async function getProviderLeadStats(userId: string) {
  const provider = await getProviderForUser(userId);
  const eligible = canReceiveLeads(provider);

  const [availableCount, acceptedCount] = await Promise.all([
    !eligible ? Promise.resolve(0) : prisma.leadProvider.count({
      where: {
        providerId: provider.id,
        status: { in: ["PENDING", "VIEWED"] },
        lead: { status: "PENDING", eventService: { event: openEventFilter() } },
      },
    }),
    prisma.leadProvider.count({
      where: {
        providerId: provider.id,
        status: "ACCEPTED",
        lead: { booking: { status: { not: "CANCELLED" } } },
      },
    }),
  ]);

  const plan = await vendorPlanStatus(provider.id, userId);
  return { availableCount, acceptedCount, plan, hasLocation: provider.latitude != null && provider.longitude != null };
}

// ─── Single Lead Detail (and mark as viewed) ──────────────────────────────────

export async function getLeadDetail(leadId: string, userId: string) {
  const provider = await getProviderForUser(userId);

  const lp = await prisma.leadProvider.findUnique({
    where: {
      leadId_providerId: {
        leadId,
        providerId: provider.id,
      },
    },
    include: {
      lead: {
        include: {
          booking: {
            include: {
              customer: { select: { id: true, name: true, phone: true, email: true } },
            },
          },
          eventService: {
            include: {
              category: true,
              event: {
                include: {
                  customer: { select: { id: true, name: true, phone: true, email: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!lp) {
    throw Object.assign(new Error("Lead not found or not distributed to you"), { statusCode: 404 });
  }

  // Mark as VIEWED if pending
  if (lp.status === "PENDING") {
    await prisma.leadProvider.update({
      where: { id: lp.id },
      data: { status: "VIEWED", viewedAt: new Date() },
    });
    lp.status = "VIEWED";
    lp.viewedAt = new Date();
  }

  const isAccepted = lp.status === "ACCEPTED";
  const event = lp.lead.eventService.event;

  return {
    leadProviderId: lp.id,
    leadId: lp.lead.id,
    leadStatus: lp.lead.status,
    myStatus: lp.status,
    createdAt: lp.createdAt,
    service: {
      id: lp.lead.eventService.id,
      category: lp.lead.eventService.category,
      requirements: lp.lead.eventService.requirements,
    },
    event: {
      id: event.id,
      title: event.title,
      type: event.type,
      eventDate: event.eventDate,
      startTime: event.startTime,
      endTime: event.endTime,
      location: event.location,
      guestCount: event.guestCount,
      budgetMin: event.budgetMin,
      budgetMax: event.budgetMax,
      requirements: event.requirements,
      status: event.status,
      customer: isAccepted
        ? event.customer
        : { id: event.customer.id, name: event.customer.name, phone: null, email: null },
    },
    // Booking (with the customer's contact details) is only for the vendor who won it
    booking: isAccepted ? lp.lead.booking : null,
  };
}

// ─── Accept Lead (First-come, first-served) ────────────────────────────────────

export async function acceptLead(leadId: string, userId: string, dto?: AcceptLeadDto) {
  const provider = await getProviderForUser(userId);

  if (!canReceiveLeads(provider)) {
    throw Object.assign(
      new Error(
        provider.verificationStatus === "PENDING"
          ? "Your business is still in review. You can accept enquiries once it is verified."
          : "Your business is not verified, so you can't accept enquiries right now. Please contact support."
      ),
      { statusCode: 403 }
    );
  }

  // Free plan: limited number of accepted enquiries per month
  const plan = await vendorPlanStatus(provider.id, userId);
  if (plan.limitReached) {
    throw planLimitError(
      `You've accepted ${plan.monthlyAccepted} of ${plan.monthlyLimit} enquiries included in the free plan this month. Upgrade to Growth Pro for unlimited enquiries.`
    );
  }

  return prisma.$transaction(async (tx) => {
    // 1. Check lead status
    const lead = await tx.lead.findUnique({
      where: { id: leadId },
      include: {
        eventService: {
          include: {
            category: true,
            event: {
              include: { customer: { select: { id: true, name: true, phone: true } } },
            },
          },
        },
      },
    });

    if (!lead) {
      throw Object.assign(new Error("Lead not found"), { statusCode: 404 });
    }

    if (lead.status !== "PENDING") {
      throw Object.assign(
        new Error("This lead is no longer available. It has already been accepted by another provider."),
        { statusCode: 409 }
      );
    }

    if (!isEventOpen(lead.eventService.event)) {
      throw Object.assign(
        new Error("This enquiry has closed because the event has passed or was cancelled."),
        { statusCode: 409 }
      );
    }

    // 2. Check provider's leadProvider record
    const lp = await tx.leadProvider.findUnique({
      where: {
        leadId_providerId: {
          leadId,
          providerId: provider.id,
        },
      },
    });

    if (!lp) {
      throw Object.assign(new Error("You were not invited to this lead"), { statusCode: 403 });
    }

    if (lp.status !== "PENDING" && lp.status !== "VIEWED") {
      throw Object.assign(new Error("This enquiry is no longer open for you."), { statusCode: 409 });
    }

    const now = new Date();

    // 3. Claim the lead atomically so two vendors can't both win it
    const claimed = await tx.lead.updateMany({
      where: { id: leadId, status: "PENDING" },
      data: {
        status: "ACCEPTED",
        acceptedProviderId: provider.id,
        acceptedAt: now,
      },
    });
    if (claimed.count === 0) {
      throw Object.assign(
        new Error("This lead is no longer available. It has already been accepted by another provider."),
        { statusCode: 409 }
      );
    }
    const updatedLead = await tx.lead.findUniqueOrThrow({ where: { id: leadId } });

    // 4. Update this LeadProvider to ACCEPTED
    await tx.leadProvider.update({
      where: { id: lp.id },
      data: {
        status: "ACCEPTED",
        respondedAt: now,
      },
    });

    // 5. Expire all other providers who received this lead
    await tx.leadProvider.updateMany({
      where: {
        leadId,
        providerId: { not: provider.id },
        status: { in: ["PENDING", "VIEWED"] },
      },
      data: {
        status: "EXPIRED",
      },
    });

    // 6. Calculate Platform Commission & Create Booking
    let commissionRate = 10.0;
    try {
      const commSetting = await tx.platformSetting.findUnique({
        where: { key: "PLATFORM_COMMISSION_PCT" },
      });
      if (commSetting?.value) {
        const parsedRate = parseFloat(commSetting.value);
        if (!isNaN(parsedRate) && parsedRate >= 0) commissionRate = parsedRate;
      }
    } catch {
      // fallback to 10%
    }

    const agreedPrice = dto?.agreedPrice ?? provider.pricingMin ?? null;
    let commissionAmount: number | null = null;
    let payoutAmount: number | null = null;
    if (agreedPrice !== null) {
      commissionAmount = Math.round((agreedPrice * commissionRate) / 100);
      payoutAmount = agreedPrice - commissionAmount;
    }

    const booking = await tx.booking.create({
      data: {
        leadId: lead.id,
        customerId: lead.eventService.event.customerId,
        providerId: provider.id,
        status: "CONFIRMED",
        paymentStatus: "NOT_REQUIRED",
        agreedPrice,
        commissionRate,
        commissionAmount,
        payoutAmount,
        notes: dto?.notes,
        confirmedAt: now,
      },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true } },
      },
    });

    // 7. Create notification for customer
    try {
      await tx.notification.create({
        data: {
          userId: lead.eventService.event.customerId,
          type: "BOOKING",
          title: "Service Provider Confirmed!",
          body: `${provider.businessName} has accepted your request for ${lead.eventService.category.name} on ${lead.eventService.event.title || "your celebration"}.`,
        },
      });
    } catch (nErr) {
      console.warn("Customer notification failed:", nErr);
    }

    return {
      message: "Lead accepted successfully!",
      lead: updatedLead,
      booking,
    };
  });
}

// ─── Decline Lead ─────────────────────────────────────────────────────────────

export async function declineLead(leadId: string, userId: string, dto?: DeclineLeadDto) {
  const provider = await getProviderForUser(userId);

  const lp = await prisma.leadProvider.findUnique({
    where: {
      leadId_providerId: {
        leadId,
        providerId: provider.id,
      },
    },
  });

  if (!lp) {
    throw Object.assign(new Error("Lead not found or not distributed to you"), { statusCode: 404 });
  }

  if (lp.status !== "PENDING" && lp.status !== "VIEWED") {
    throw Object.assign(
      new Error(
        lp.status === "ACCEPTED"
          ? "You have already accepted this enquiry. Contact the customer if you can no longer do it."
          : "This enquiry is no longer open."
      ),
      { statusCode: 409 }
    );
  }

  await prisma.leadProvider.update({
    where: { id: lp.id },
    data: {
      status: "DECLINED",
      respondedAt: new Date(),
    },
  });

  return { message: "Lead declined" };
}

// ─── Customer: Get Leads & Booking Status for an Event ─────────────────────────

export async function getEventLeadsForCustomer(
  eventId: string,
  callerId: string,
  callerRole: string
) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      services: {
        include: {
          category: true,
          lead: {
            include: {
              booking: {
                include: {
                  provider: {
                    select: {
                      id: true,
                      userId: true,
                      businessName: true,
                      serviceArea: true,
                      pricingMin: true,
                      pricingMax: true,
                      ratingAvg: true,
                      ratingCount: true,
                      user: { select: { name: true, phone: true, email: true } },
                    },
                  },
                },
              },
              providers: {
                select: { id: true, status: true },
              },
            },
          },
        },
      },
    },
  });

  if (!event) throw Object.assign(new Error("Event not found"), { statusCode: 404 });
  if (callerRole !== "ADMIN" && event.customerId !== callerId) {
    throw Object.assign(new Error("Forbidden"), { statusCode: 403 });
  }

  const proVendors = await paidUserIds(
    event.services.map((s) => s.lead?.booking?.provider.userId).filter((id): id is string => !!id)
  );

  return event.services.map((svc) => {
    const lead = svc.lead;
    const acceptedBooking = lead?.booking;
    return {
      serviceId: svc.id,
      category: svc.category,
      requirements: svc.requirements,
      leadStatus: lead?.status ?? "PENDING",
      matchedProvidersCount: lead?.providers.length ?? 0,
      booking: acceptedBooking
        ? {
            id: acceptedBooking.id,
            status: acceptedBooking.status,
            agreedPrice: acceptedBooking.agreedPrice,
            confirmedAt: acceptedBooking.confirmedAt,
            provider: {
              id: acceptedBooking.provider.id,
              businessName: acceptedBooking.provider.businessName,
              serviceArea: acceptedBooking.provider.serviceArea,
              phone: acceptedBooking.provider.user.phone,
              email: acceptedBooking.provider.user.email,
              ratingAvg: acceptedBooking.provider.ratingAvg,
              ratingCount: acceptedBooking.provider.ratingCount,
              isPro: proVendors.has(acceptedBooking.provider.userId),
            },
          }
        : null,
    };
  });
}

// ─── Admin: List all leads across platform ────────────────────────────────────

export async function adminListLeads() {
  const leads = await prisma.lead.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      eventService: {
        include: {
          category: true,
          event: {
            select: { id: true, title: true, type: true, eventDate: true, location: true },
          },
        },
      },
      booking: {
        include: {
          provider: { select: { id: true, businessName: true } },
          customer: { select: { id: true, name: true, email: true } },
        },
      },
      providers: {
        select: { id: true, providerId: true, status: true },
      },
    },
  });

  return leads;
}

// ─── Verification changes ────────────────────────────────────────────────────

// Called when a vendor stops being VERIFIED (rejected, suspended or sent back
// to review). Their unanswered enquiries are withdrawn and each affected lead is
// re-matched so the customer still reaches the usual number of vendors.
export async function withdrawOpenLeadsForProvider(providerId: string) {
  const open = await prisma.leadProvider.findMany({
    where: {
      providerId,
      status: { in: ["PENDING", "VIEWED"] },
      lead: { status: "PENDING" },
    },
    select: { id: true, lead: { select: { eventServiceId: true } } },
  });
  if (open.length === 0) return 0;

  await prisma.leadProvider.updateMany({
    where: { id: { in: open.map((o) => o.id) } },
    data: { status: "EXPIRED" },
  });

  for (const o of open) {
    try {
      await distributeLeadsForService(o.lead.eventServiceId);
    } catch (err) {
      console.warn("Could not re-match lead after vendor withdrawal:", err);
    }
  }
  return open.length;
}

// Called when a vendor becomes VERIFIED: offer them the open enquiries in
// their categories straight away instead of waiting for new events.
export async function offerOpenLeadsToProvider(providerId: string) {
  const categories = await prisma.providerCategory.findMany({
    where: { providerId },
    select: { categoryId: true },
  });
  if (categories.length === 0) return;

  const services = await prisma.eventService.findMany({
    where: {
      categoryId: { in: categories.map((c) => c.categoryId) },
      lead: { status: "PENDING", providers: { none: { providerId } } },
    },
    select: { id: true },
  });
  for (const svc of services) {
    try {
      await distributeLeadsForService(svc.id);
    } catch (err) {
      console.warn("Could not offer lead to newly verified vendor:", err);
    }
  }
}

// ─── Event lifecycle ─────────────────────────────────────────────────────────

// Event cancelled: close open enquiries, cancel confirmed bookings and tell the vendors.
export async function cancelLeadsForEvent(eventId: string) {
  const services = await prisma.eventService.findMany({
    where: { eventId },
    include: {
      category: { select: { name: true } },
      event: { select: { title: true, type: true, eventDate: true } },
      lead: { include: { booking: { include: { provider: { select: { userId: true } } } } } },
    },
  });
  const now = new Date();

  for (const svc of services) {
    const lead = svc.lead;
    if (!lead) continue;

    if (lead.status === "PENDING") {
      await prisma.$transaction([
        prisma.lead.update({ where: { id: lead.id }, data: { status: "CANCELLED" } }),
        prisma.leadProvider.updateMany({
          where: { leadId: lead.id, status: { in: ["PENDING", "VIEWED"] } },
          data: { status: "EXPIRED" },
        }),
      ]);
    }

    const booking = lead.booking;
    if (booking && booking.status !== "CANCELLED" && booking.status !== "COMPLETED") {
      await prisma.booking.update({
        where: { id: booking.id },
        data: { status: "CANCELLED", cancelledAt: now, cancellationReason: "Event cancelled by customer" },
      });
      try {
        await prisma.notification.create({
          data: {
            userId: booking.provider.userId,
            type: "BOOKING",
            title: "Booking cancelled",
            body: `The customer cancelled ${svc.event.title || "their " + svc.event.type.toLowerCase() + " event"} on ${new Date(svc.event.eventDate).toLocaleDateString("en-IN")}. Your ${svc.category.name} booking is cancelled.`,
          },
        });
      } catch (err) {
        console.warn("Could not notify vendor about cancellation:", err);
      }
    }
  }
}

// Event marked completed: close open enquiries and mark confirmed bookings completed.
export async function completeLeadsForEvent(eventId: string) {
  const now = new Date();
  const services = await prisma.eventService.findMany({
    where: { eventId },
    select: { lead: { select: { id: true, status: true, booking: { select: { id: true, status: true } } } } },
  });
  for (const svc of services) {
    const lead = svc.lead;
    if (!lead) continue;
    if (lead.status === "PENDING") {
      await prisma.$transaction([
        prisma.lead.update({ where: { id: lead.id }, data: { status: "EXPIRED" } }),
        prisma.leadProvider.updateMany({
          where: { leadId: lead.id, status: { in: ["PENDING", "VIEWED"] } },
          data: { status: "EXPIRED" },
        }),
      ]);
    }
    if (lead.booking && (lead.booking.status === "CONFIRMED" || lead.booking.status === "IN_PROGRESS")) {
      await prisma.booking.update({
        where: { id: lead.booking.id },
        data: { status: "COMPLETED", completedAt: now },
      });
    }
  }
}

// Event re-activated after being cancelled/completed: re-open enquiries that
// never got a vendor and match them again.
export async function reopenLeadsForEvent(eventId: string) {
  const services = await prisma.eventService.findMany({
    where: { eventId, lead: { status: { in: ["CANCELLED", "EXPIRED"] }, booking: null } },
    select: { id: true, lead: { select: { id: true } } },
  });
  for (const svc of services) {
    await prisma.lead.update({ where: { id: svc.lead!.id }, data: { status: "PENDING" } });
    try {
      await distributeLeadsForService(svc.id);
    } catch (err) {
      console.warn("Could not re-match re-opened lead:", err);
    }
  }
}
