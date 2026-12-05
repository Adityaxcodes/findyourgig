import { Router } from "express";
import {
  blockUser,
  getBlockStatus,
  submitReport,
  unblockUser,
} from "../controllers/safetyController.js";
import { requireAuth } from "../middleware/auth.js";

const safetyRouter = Router();

safetyRouter.post("/blocks", requireAuth, blockUser);
safetyRouter.delete("/blocks/:targetUserId", requireAuth, unblockUser);
safetyRouter.get("/blocks/status/:targetUserId", requireAuth, getBlockStatus);
safetyRouter.post("/reports", requireAuth, submitReport);

export default safetyRouter;
