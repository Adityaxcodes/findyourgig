import { Router } from "express";
import {
  createOrGetConversation,
  getConversationById,
  getConversationMessages,
  listConversations,
  markConversationRead,
  sendMessage,
} from "../controllers/conversationsController.js";
import { requireAuth } from "../middleware/auth.js";

const conversationsRouter = Router();

conversationsRouter.post("/", requireAuth, createOrGetConversation);
conversationsRouter.get("/", requireAuth, listConversations);
conversationsRouter.get("/:conversationId", requireAuth, getConversationById);
conversationsRouter.get(
  "/:conversationId/messages",
  requireAuth,
  getConversationMessages
);
conversationsRouter.post(
  "/:conversationId/messages",
  requireAuth,
  sendMessage
);
conversationsRouter.post(
  "/:conversationId/read",
  requireAuth,
  markConversationRead
);

export default conversationsRouter;
