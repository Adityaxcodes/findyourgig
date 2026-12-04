import { Router } from "express";
import { getUserMe, updateUserMe } from "../controllers/userController.js";
import { requireAuth } from "../middleware/auth.js";

const usersRouter = Router();

usersRouter.get("/me", requireAuth, getUserMe);
usersRouter.patch("/me", requireAuth, updateUserMe);

export default usersRouter;
