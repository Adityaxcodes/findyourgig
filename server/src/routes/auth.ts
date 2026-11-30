import { Router } from "express";
import { getMe, syncProfile } from "../controllers/authController.js";
import { requireAuth } from "../middleware/auth.js";
import { authRateLimiter } from "../middleware/rateLimit.js";

const authRouter = Router();

authRouter.post("/profile", authRateLimiter, requireAuth, syncProfile);
authRouter.get("/me", authRateLimiter, requireAuth, getMe);

export default authRouter;
