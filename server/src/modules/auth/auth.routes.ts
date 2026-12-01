import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authenticate, requireRole } from "../../middleware/auth.middleware.js";
import * as authController from "./auth.controller.js";

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: { success: false, message: "Too many requests, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

// Identify is called on every sign-in attempt, so it gets a looser bucket
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: { success: false, message: "Too many requests, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

const identifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { success: false, message: "Too many attempts, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

// Public
router.post("/identify", identifyLimiter, authController.identify);
router.post("/register", authLimiter, authController.register);
router.post("/register-provider", authLimiter, authController.registerProvider);
router.post("/login", authLimiter, authController.login);
router.post("/refresh", refreshLimiter, authController.refresh);
router.post("/google", authLimiter, authController.googleSignIn);

// Authenticated
router.post("/logout", authenticate, authController.logout);
router.post("/become-provider", authLimiter, authenticate, authController.becomeProvider);

// Admin only
router.post(
  "/admin/create-user",
  authenticate,
  requireRole("ADMIN"),
  authController.adminCreateUser
);

export default router;
