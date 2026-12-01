import { prisma } from "../../lib/prisma.js";
import type { CreateEventDto, UpdateEventDto, AddServiceDto } from "./events.schema.js";
import {
  distributeLeadsForEvent,
  distributeLeadsForService,
  isInstantLeadMatchingEnabled,
  cancelLeadsForEvent,
  completeLeadsForEvent,
  reopenLeadsForEvent,
} from "../leads/leads.service.js";

import { paidUserIds } from "../subscriptions/entitlements.js";

function conflict(message: string) {
  return Object.assign(new Error(message), { statusCode: 409 });
}

// ─── List customer's own events ───────────────────────────────────────────────

export async function listEvents(customerId: string) {
  const events = await prisma.event.findMany({
    where: { customerId },
    orderBy: { eventDate: "asc" },
    include: {
      services: {
        include: {
          category: { select: { id: true, name: true, slug: true, icon: true } },
          lead: {
            select: {
              id: true,
              status: true,
              booking: { select: { id: true, status: true } },
            },
          },
        },
      },
      _count: { select: { guests: true } },
    },
  });
  return events;
}

// ─── Get single event (must belong to caller or be ADMIN) ─────────────────────

export async function getEvent(eventId: string, callerId: string, callerRole: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      services: {
        include: {
          category: { select: { id: true, name: true, slug: true, icon: true } },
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
                  review: true,
                },
              },
              providers: {
                select: { id: true, status: true },
              },
            },
          },
        },
      },
      guests: true,
      _count: { select: { guests: true } },
    },
  });

  if (!event) throw Object.assign(new Error("Event not found"), { statusCode: 404 });

  if (callerRole !== "ADMIN" && event.customerId !== callerId) {
    throw Object.assign(new Error("Forbidden"), { statusCode: 403 });
  }

  // Pro badge for booked vendors
  const vendorUserIds = event.services
    .map((s) => s.lead?.booking?.provider.userId)
    .filter((id): id is string => !!id);
  const pro = await paidUserIds(vendorUserIds);
  return {
    ...event,
    services: event.services.map((s) =>
      s.lead?.booking
        ? {
            ...s,
            lead: {
              ...s.lead,
              booking: {
                ...s.lead.booking,
                provider: { ...s.lead.booking.provider, isPro: pro.has(s.lead.booking.provider.userId) },
              },
            },
          }
        : s
    ),
  };
}

// ─── Create event ─────────────────────────────────────────────────────────────

export async function createEvent(customerId: string, dto: CreateEventDto) {
  const { serviceCategories, ...fields } = dto;

  const event = await prisma.event.create({
    data: {
      customerId,
      type: fields.type,
      title: fields.title,
      eventDate: new Date(fields.eventDate),
      startTime: fields.startTime,
      endTime: fields.endTime,
      timezone: fields.timezone,
      location: fields.location,
      latitude: fields.latitude != null ? String(fields.latitude) : undefined,
      longitude: fields.longitude != null ? String(fields.longitude) : undefined,
      guestCount: fields.guestCount,
      budgetMin: fields.budgetMin,
      budgetMax: fields.budgetMax,
      requirements: fields.requirements,
      status: "DRAFT",
      // attach services immediately if IDs provided
      services: serviceCategories?.length
        ? {
            create: serviceCategories.map((categoryId) => ({ categoryId })),
          }
        : undefined,
    },
    include: {
      services: {
        include: { category: { select: { id: true, name: true, slug: true, icon: true } } },
      },
      _count: { select: { guests: true } },
    },
  });

  // Automatically generate & match leads for requested services in the background
  // (does not block event creation response or cause mobile network timeouts)
  if (serviceCategories?.length) {
    isInstantLeadMatchingEnabled()
      .then((enabled) => {
        if (enabled) {
          return distributeLeadsForEvent(event.id);
        }
      })
      .catch((e) => {
        console.warn("Background lead distribution error:", e);
      });
  }

  return event;
}

// ─── Update event ─────────────────────────────────────────────────────────────

export async function updateEvent(
  eventId: string,
  callerId: string,
  callerRole: string,
  dto: UpdateEventDto
) {
  const existing = await prisma.event.findUnique({ where: { id: eventId } });
  if (!existing) throw Object.assign(new Error("Event not found"), { statusCode: 404 });
  if (callerRole !== "ADMIN" && existing.customerId !== callerId) {
    throw Object.assign(new Error("Forbidden"), { statusCode: 403 });
  }

  const { serviceCategories, ...fields } = dto;

  const updated = await prisma.event.update({
    where: { id: eventId },
    data: {
      ...(fields.type && { type: fields.type }),
      ...(fields.title !== undefined && { title: fields.title }),
      ...(fields.eventDate && { eventDate: new Date(fields.eventDate) }),
      ...(fields.startTime !== undefined && { startTime: fields.startTime }),
      ...(fields.endTime !== undefined && { endTime: fields.endTime }),
      ...(fields.timezone && { timezone: fields.timezone }),
      ...(fields.location !== undefined && { location: fields.location.trim() }),
      ...(fields.latitude !== undefined && { latitude: fields.latitude != null ? String(fields.latitude) : null }),
      ...(fields.longitude !== undefined && { longitude: fields.longitude != null ? String(fields.longitude) : null }),
      ...(fields.guestCount !== undefined && { guestCount: fields.guestCount }),
      ...(fields.budgetMin !== undefined && { budgetMin: fields.budgetMin }),
      ...(fields.budgetMax !== undefined && { budgetMax: fields.budgetMax }),
      ...(fields.requirements !== undefined && { requirements: fields.requirements }),
      ...(fields.status && { status: fields.status }),
    },
    include: {
      services: {
        include: { category: { select: { id: true, name: true, slug: true, icon: true } } },
      },
      _count: { select: { guests: true } },
    },
  });

  // Keep enquiries and bookings in step with the event's status
  if (fields.status && fields.status !== existing.status) {
    try {
      if (fields.status === "CANCELLED") {
        await cancelLeadsForEvent(eventId);
      } else if (fields.status === "COMPLETED") {
        await completeLeadsForEvent(eventId);
      } else if (existing.status === "CANCELLED" || existing.status === "COMPLETED") {
        await reopenLeadsForEvent(eventId);
      }
    } catch (err) {
      console.warn("Could not update enquiries after status change:", err);
    }
  }

  return updated;
}

// ─── Delete event ─────────────────────────────────────────────────────────────

export async function deleteEvent(eventId: string, callerId: string, callerRole: string) {
  const existing = await prisma.event.findUnique({ where: { id: eventId } });
  if (!existing) throw Object.assign(new Error("Event not found"), { statusCode: 404 });
  if (callerRole !== "ADMIN" && existing.customerId !== callerId) {
    throw Object.assign(new Error("Forbidden"), { statusCode: 403 });
  }

  const bookings = await prisma.booking.findMany({
    where: { lead: { eventService: { eventId } } },
    select: { id: true, status: true },
  });
  if (bookings.some((b) => b.status !== "CANCELLED")) {
    throw conflict(
      "This event has confirmed vendor bookings, so it can't be deleted. Change its status to Cancelled instead so the vendors are informed."
    );
  }

  // Only cancelled bookings remain: remove them (and any reviews) so the event can be deleted
  await prisma.$transaction([
    prisma.review.deleteMany({ where: { bookingId: { in: bookings.map((b) => b.id) } } }),
    prisma.booking.deleteMany({ where: { id: { in: bookings.map((b) => b.id) } } }),
    prisma.event.delete({ where: { id: eventId } }),
  ]);
}

// ─── Add service to event ─────────────────────────────────────────────────────

export async function addService(
  eventId: string,
  callerId: string,
  callerRole: string,
  dto: AddServiceDto
) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw Object.assign(new Error("Event not found"), { statusCode: 404 });
  if (callerRole !== "ADMIN" && event.customerId !== callerId) {
    throw Object.assign(new Error("Forbidden"), { statusCode: 403 });
  }

  // Verify category exists
  const category = await prisma.serviceCategory.findUnique({ where: { id: dto.categoryId } });
  if (!category) throw Object.assign(new Error("Service category not found"), { statusCode: 404 });

  // Upsert – ignore duplicate
  const existing = await prisma.eventService.findUnique({
    where: { eventId_categoryId: { eventId, categoryId: dto.categoryId } },
  });
  if (existing) {
    // update requirements if provided
    if (dto.requirements !== undefined) {
      return prisma.eventService.update({
        where: { id: existing.id },
        data: { requirements: dto.requirements },
        include: { category: { select: { id: true, name: true, slug: true, icon: true } } },
      });
    }
    return existing;
  }

  const created = await prisma.eventService.create({
    data: { eventId, categoryId: dto.categoryId, requirements: dto.requirements },
    include: { category: { select: { id: true, name: true, slug: true, icon: true } } },
  });

  if (await isInstantLeadMatchingEnabled()) {
    try {
      await distributeLeadsForService(created.id);
    } catch (e) {
      console.warn("Could not distribute lead for service:", e);
    }
  }

  return created;
}

// ─── Remove service from event ────────────────────────────────────────────────

export async function removeService(
  eventId: string,
  categoryId: string,
  callerId: string,
  callerRole: string
) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw Object.assign(new Error("Event not found"), { statusCode: 404 });
  if (callerRole !== "ADMIN" && event.customerId !== callerId) {
    throw Object.assign(new Error("Forbidden"), { statusCode: 403 });
  }

  const svc = await prisma.eventService.findUnique({
    where: { eventId_categoryId: { eventId, categoryId } },
  });
  if (!svc) throw Object.assign(new Error("Service not found on this event"), { statusCode: 404 });

  const booking = await prisma.booking.findFirst({
    where: { lead: { eventServiceId: svc.id } },
    select: { id: true, status: true },
  });
  if (booking && booking.status !== "CANCELLED") {
    throw conflict(
      "A vendor has already been booked for this service, so it can't be removed. Please contact the vendor to cancel."
    );
  }

  await prisma.$transaction([
    ...(booking
      ? [
          prisma.review.deleteMany({ where: { bookingId: booking.id } }),
          prisma.booking.delete({ where: { id: booking.id } }),
        ]
      : []),
    prisma.eventService.delete({ where: { id: svc.id } }),
  ]);
}

// ─── List all service categories (public, for picker) ─────────────────────────

export async function listCategories() {
  return prisma.serviceCategory.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, slug: true, icon: true },
  });
}
