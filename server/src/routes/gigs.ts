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
import {
  acceptApplication,
  applyToGig,
  confirmGigCompletion,
  getMyAssignedGigs,
  listGigApplications,
} from "../controllers/gigLifecycleController.js";
import { requireAuth } from "../middleware/auth.js";

const gigsRouter = Router();

gigsRouter.get("/", requireAuth, browseGigs);
gigsRouter.get("/mine", requireAuth, getMyGigs);
gigsRouter.get("/assigned/mine", requireAuth, getMyAssignedGigs);
gigsRouter.get("/:id", requireAuth, getGigById);
gigsRouter.post("/", requireAuth, createGig);
gigsRouter.post("/:id/apply", requireAuth, applyToGig);
gigsRouter.get("/:id/applications", requireAuth, listGigApplications);
gigsRouter.post(
  "/:id/applications/:applicationId/accept",
  requireAuth,
  acceptApplication
);
gigsRouter.post("/:id/confirm-completion", requireAuth, confirmGigCompletion);
gigsRouter.patch("/:id", requireAuth, updateGig);
gigsRouter.patch("/:id/close", requireAuth, closeGig);
gigsRouter.patch("/:id/in-progress", requireAuth, markInProgress);
gigsRouter.patch("/:id/remove", requireAuth, removeGig);
gigsRouter.patch("/:id/complete", requireAuth, completeGig);
gigsRouter.patch("/:id/reopen", requireAuth, reopenGig);
gigsRouter.delete("/:id", requireAuth, deleteGig);

export default gigsRouter;
