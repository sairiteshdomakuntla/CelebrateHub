import { Router } from "express";

// Public app configuration (no secrets). Set these in the server .env:
//   SUPPORT_WHATSAPP  e.g. 919876543210  (country code + number, digits only)
//   SUPPORT_PHONE     e.g. +91 98765 43210
//   SUPPORT_EMAIL     e.g. support@yourbrand.com
const router = Router();

router.get("/", (_req, res) => {
  res.json({
    success: true,
    data: {
      support: {
        whatsapp: process.env.SUPPORT_WHATSAPP?.replace(/[^0-9]/g, "") || null,
        phone: process.env.SUPPORT_PHONE || null,
        email: process.env.SUPPORT_EMAIL || null,
      },
    },
  });
});

export default router;
