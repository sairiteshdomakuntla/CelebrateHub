import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL!;
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const DEFAULT_PLANS = [
  // Provider Plans
  {
    name: "Starter Provider",
    slug: "provider-starter",
    description: "Receive enquiries from customers near you and accept up to 5 per month.",
    price: 0,
    currency: "INR",
    interval: "MONTHLY" as const,
    isActive: true,
  },
  {
    name: "Growth Pro Monthly",
    slug: "provider-pro-monthly",
    description: "Unlimited enquiries, offered new enquiries before free vendors, and a Pro badge on your profile.",
    price: 999,
    currency: "INR",
    interval: "MONTHLY" as const,
    isActive: true,
  },
  {
    name: "Growth Pro Annual",
    slug: "provider-pro-yearly",
    description: "All Growth Pro benefits for a full year, with 2 months free.",
    price: 9990,
    currency: "INR",
    interval: "YEARLY" as const,
    isActive: true,
  },

  // Customer Plans
  {
    name: "Standard Member",
    slug: "customer-standard",
    description: "Plan events, get matched with verified local vendors, and invite up to 50 guests per event.",
    price: 0,
    currency: "INR",
    interval: "MONTHLY" as const,
    isActive: true,
  },
  {
    name: "Celebrate Club Monthly",
    slug: "customer-club-monthly",
    description: "Unlimited guests, priority matching (your enquiries reach more vendors and are shown to them first), and a personal concierge on WhatsApp.",
    price: 399,
    currency: "INR",
    interval: "MONTHLY" as const,
    isActive: true,
  },
  {
    name: "Celebrate Club Annual",
    slug: "customer-club-yearly",
    description: "All Celebrate Club benefits for a full year, with 2+ months free.",
    price: 3499,
    currency: "INR",
    interval: "YEARLY" as const,
    isActive: true,
  },
];

async function main() {
  console.log("Seeding subscription plans...");
  for (const plan of DEFAULT_PLANS) {
    const p = await prisma.subscriptionPlan.upsert({
      where: { slug: plan.slug },
      // Re-running the seed refreshes names/descriptions only; prices and
      // active flags set by an admin are left alone.
      update: {
        name: plan.name,
        description: plan.description,
      },
      create: plan,
    });
    console.log(`  ✓ ${p.name} (₹${p.price}/${p.interval.toLowerCase()})`);
  }
  console.log("Subscription plans seeded successfully.");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
