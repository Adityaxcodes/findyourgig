import { Router } from "express";
import { getMe, syncProfile } from "../controllers/authController.js";
import {
  getGoogleOtpStatus,
  sendGoogleOtp,
  verifyGoogleOtp,
} from "../controllers/googleOtpController.js";
import { requireAuth, requireAuthAllowPendingOAuth } from "../middleware/auth.js";
import { authRateLimiter } from "../middleware/rateLimit.js";

const authRouter = Router();

authRouter.post("/profile", authRateLimiter, requireAuth, syncProfile);
authRouter.get("/me", authRateLimiter, requireAuth, getMe);
authRouter.get(
  "/google-otp/status",
  requireAuthAllowPendingOAuth,
  getGoogleOtpStatus
);
authRouter.post(
  "/google-otp/send",
  authRateLimiter,
  requireAuthAllowPendingOAuth,
  sendGoogleOtp
);
authRouter.post(
  "/google-otp/verify",
  authRateLimiter,
  requireAuthAllowPendingOAuth,
  verifyGoogleOtp
);

export default authRouter;
