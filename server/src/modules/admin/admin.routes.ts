import { Router } from "express";
import { authenticate, requireRole } from "../../middleware/auth.middleware.js";
import {
  listUsers,
  updateUserStatus,
  deleteUser,
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  listPlans,
  createPlan,
  updatePlan,
  deletePlan,
  getAdminStats,
} from "./admin.controller.js";

const router = Router();

// All admin routes require ADMIN role
router.use(authenticate, requireRole("ADMIN"));

// Dashboard Stats
router.get("/stats", getAdminStats);

// User management
router.get("/users", listUsers);
router.patch("/users/:id/status", updateUserStatus);
router.delete("/users/:id", deleteUser);

// Category & Event Type management
router.get("/categories", listCategories);
router.post("/categories", createCategory);
router.patch("/categories/:id", updateCategory);
router.delete("/categories/:id", deleteCategory);

// Subscription Plans management
router.get("/plans", listPlans);
router.post("/plans", createPlan);
router.patch("/plans/:id", updatePlan);
router.delete("/plans/:id", deletePlan);

export default router;
