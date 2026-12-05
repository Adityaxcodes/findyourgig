import { Router } from "express";
import {
  getPublicUserProfile,
  getUserMe,
  updateUserMe,
} from "../controllers/userController.js";
import { requireAuth } from "../middleware/auth.js";

const usersRouter = Router();

usersRouter.get("/me", requireAuth, getUserMe);
usersRouter.patch("/me", requireAuth, updateUserMe);
usersRouter.get("/:id", requireAuth, getPublicUserProfile);

export default usersRouter;
