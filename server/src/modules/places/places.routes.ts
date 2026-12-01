import { Router, Request, Response } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.middleware.js";
import * as svc from "./places.service.js";

const router = Router();

// Signed-in users only; generous for typing, but caps abuse of the paid API
const placesLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.userId ?? ipKeyGenerator(req.ip ?? ""),
  message: { success: false, message: "Too many searches. Please wait a moment." },
});

router.use(authenticate, placesLimiter);

function fail(res: Response, err: any) {
  if (err?.name === "ZodError") {
    res.status(400).json({ success: false, message: err.issues?.[0]?.message ?? "Invalid request" });
    return;
  }
  res.status(err?.statusCode ?? 500).json({ success: false, message: err?.message ?? "Location lookup failed" });
}

router.get("/autocomplete", async (req: Request, res: Response) => {
  try {
    const { q, session } = z
      .object({ q: z.string().max(200), session: z.string().max(100).optional() })
      .parse(req.query);
    res.json({ success: true, data: await svc.autocomplete(q, session) });
  } catch (err) {
    fail(res, err);
  }
});

router.get("/details", async (req: Request, res: Response) => {
  try {
    const { placeId, session } = z
      .object({ placeId: z.string().min(1).max(300), session: z.string().max(100).optional() })
      .parse(req.query);
    res.json({ success: true, data: await svc.placeDetails(placeId, session) });
  } catch (err) {
    fail(res, err);
  }
});

router.get("/reverse", async (req: Request, res: Response) => {
  try {
    const { lat, lng } = z
      .object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) })
      .parse(req.query);
    res.json({ success: true, data: await svc.reverseGeocode(lat, lng) });
  } catch (err) {
    fail(res, err);
  }
});

export default router;
