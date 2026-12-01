import { z } from "zod";

export const EventTypeEnum = z.enum([
  "WEDDING",
  "ENGAGEMENT",
  "BIRTHDAY",
  "BABY_SHOWER",
  "ANNIVERSARY",
  "HOUSEWARMING",
  "FESTIVAL",
  "CORPORATE",
  "OTHER",
]);

export const EventStatusEnum = z.enum([
  "DRAFT",
  "PUBLISHED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
]);

export const CreateEventSchema = z.object({
  type: EventTypeEnum,
  title: z.string().trim().max(200).optional(),
  eventDate: z.string().datetime({ message: "eventDate must be ISO 8601" }),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  timezone: z.string().default("Asia/Kolkata"),
  location: z.string().trim().min(1, "Location is required").max(500),
  latitude: z.number({ message: "Please pin the venue on the map" }).min(-90).max(90),
  longitude: z.number({ message: "Please pin the venue on the map" }).min(-180).max(180),
  guestCount: z.coerce.number().int().positive().optional(),
  budgetMin: z.coerce.number().int().nonnegative().optional(),
  budgetMax: z.coerce.number().int().nonnegative().optional(),
  requirements: z.string().trim().max(2000).optional(),
  // optional list of service category IDs to attach right away
  serviceCategories: z.array(z.string().uuid()).optional(),
});

// Creation-only rules (kept off the base object so .partial() still works for updates)
export const CreateEventRequestSchema = CreateEventSchema.refine(
  (d) => d.budgetMin === undefined || d.budgetMax === undefined || d.budgetMin <= d.budgetMax,
  { message: "Minimum budget can't be more than the maximum budget", path: ["budgetMax"] }
).refine(
  // allow "today" in any timezone: reject only dates more than a day in the past
  (d) => new Date(d.eventDate).getTime() >= Date.now() - 24 * 60 * 60 * 1000,
  { message: "Event date can't be in the past", path: ["eventDate"] }
);

const budgetOrdered = (d: { budgetMin?: number; budgetMax?: number }) =>
  d.budgetMin === undefined || d.budgetMax === undefined || d.budgetMin <= d.budgetMax;

export const UpdateEventSchema = CreateEventSchema.partial()
  .extend({
    status: EventStatusEnum.optional(),
  })
  .refine(budgetOrdered, { message: "Minimum budget can't be more than the maximum budget", path: ["budgetMax"] });

export const AddServiceSchema = z.object({
  categoryId: z.string().uuid("categoryId must be a valid UUID"),
  requirements: z.string().trim().max(2000).optional(),
});

export type CreateEventDto = z.infer<typeof CreateEventSchema>;
export type UpdateEventDto = z.infer<typeof UpdateEventSchema>;
export type AddServiceDto = z.infer<typeof AddServiceSchema>;
