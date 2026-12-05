import { Router } from "express";
import { getMyReviewForGig, submitReview } from "../controllers/reviewsController.js";
import { requireAuth } from "../middleware/auth.js";

const reviewsRouter = Router();

reviewsRouter.post("/", requireAuth, submitReview);
reviewsRouter.get("/gig/:gigId/mine", requireAuth, getMyReviewForGig);

export default reviewsRouter;
