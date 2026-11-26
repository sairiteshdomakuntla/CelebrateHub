import { Router } from "express";
import { authenticate, requireRole } from "../../middleware/auth.middleware.js";
import * as ctrl from "./events.controller.js";

const router = Router();

// Service categories (public — needed during provider registration before auth)
router.get("/categories", ctrl.listCategories);

// All other event routes require authentication
router.use(authenticate);

// Customer event CRUD
router.get("/", ctrl.listEvents);
router.post("/", requireRole("CUSTOMER", "ADMIN"), ctrl.createEvent);
router.get("/:id", ctrl.getEvent);
router.patch("/:id", ctrl.updateEvent);
router.delete("/:id", ctrl.deleteEvent);

// Event services management
router.post("/:id/services", ctrl.addService);
router.delete("/:id/services/:categoryId", ctrl.removeService);

export default router;
