import { Router } from "express";
import {
  browseGigs,
  closeGig,
  completeGig,
  createGig,
  deleteGig,
  getGigById,
  getMyGigs,
  markInProgress,
  removeGig,
  reopenGig,
  updateGig,
} from "../controllers/gigsController.js";
import { requireAuth } from "../middleware/auth.js";

const gigsRouter = Router();

gigsRouter.get("/", requireAuth, browseGigs);
gigsRouter.get("/mine", requireAuth, getMyGigs);
gigsRouter.get("/:id", requireAuth, getGigById);
gigsRouter.post("/", requireAuth, createGig);
gigsRouter.patch("/:id", requireAuth, updateGig);
gigsRouter.patch("/:id/close", requireAuth, closeGig);
gigsRouter.patch("/:id/in-progress", requireAuth, markInProgress);
gigsRouter.patch("/:id/remove", requireAuth, removeGig);
gigsRouter.patch("/:id/complete", requireAuth, completeGig);
gigsRouter.patch("/:id/reopen", requireAuth, reopenGig);
gigsRouter.delete("/:id", requireAuth, deleteGig);

export default gigsRouter;
