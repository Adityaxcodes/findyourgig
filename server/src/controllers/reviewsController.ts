import type { Request, Response } from "express";
import { and, eq, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { gigs, reviews } from "../db/schema.js";

const uuidSchema = z.string().uuid("Invalid UUID format.");

const createReviewSchema = z.object({
  gigId: z.string().uuid("Invalid gigId format."),
  rating: z.coerce
    .number()
    .int("Rating must be a whole number.")
    .min(1, "Rating must be between 1 and 5.")
    .max(5, "Rating must be between 1 and 5."),
  comment: z
    .string()
    .trim()
    .max(500, "Review comment must be at most 500 characters.")
    .optional()
    .nullable(),
});

/**
 * POST /api/reviews
 * Submits an immutable 1-5 star review for the other participant of a COMPLETED gig.
 * Server derives reviewerId from req.user.id and revieweeId from the gig record.
 */
export async function submitReview(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const parsed = createReviewSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_PAYLOAD",
        message: parsed.error.issues[0]?.message || "Invalid review payload.",
      },
    });
    return;
  }

  const reviewerId = req.user.id;
  const { gigId, rating, comment } = parsed.data;

  try {
    const db = getDb();

    const [gig] = await db
      .select({
        id: gigs.id,
        creatorId: gigs.creatorId,
        workerId: gigs.workerId,
        status: gigs.status,
        ownerConfirmedAt: gigs.ownerConfirmedAt,
        workerConfirmedAt: gigs.workerConfirmedAt,
        deletedAt: gigs.deletedAt,
      })
      .from(gigs)
      .where(and(eq(gigs.id, gigId), isNull(gigs.deletedAt), ne(gigs.status, "DELETED")))
      .limit(1);

    if (!gig) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Gig not found." },
      });
      return;
    }

    const isOwner = gig.creatorId === reviewerId;
    const isWorker = gig.workerId !== null && gig.workerId === reviewerId;

    if (!isOwner && !isWorker) {
      res.status(403).json({
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "Only the actual owner and assigned worker of this gig can submit a review.",
        },
      });
      return;
    }

    if (
      gig.status !== "COMPLETED" ||
      !gig.workerId ||
      !gig.ownerConfirmedAt ||
      !gig.workerConfirmedAt
    ) {
      res.status(400).json({
        success: false,
        error: {
          code: "GIG_NOT_COMPLETED",
          message: "Reviews can only be submitted after both participants confirm gig completion.",
        },
      });
      return;
    }

    const revieweeId = isOwner ? gig.workerId : gig.creatorId;
    if (revieweeId === reviewerId) {
      res.status(400).json({
        success: false,
        error: {
          code: "SELF_REVIEW_FORBIDDEN",
          message: "You cannot review yourself.",
        },
      });
      return;
    }

    const [existing] = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(and(eq(reviews.gigId, gigId), eq(reviews.reviewerId, reviewerId)))
      .limit(1);

    if (existing) {
      res.status(409).json({
        success: false,
        error: {
          code: "DUPLICATE_REVIEW",
          message: "You have already submitted a review for this gig.",
        },
      });
      return;
    }

    const [created] = await db
      .insert(reviews)
      .values({
        gigId,
        reviewerId,
        revieweeId,
        rating,
        comment: comment && comment.length > 0 ? comment : null,
      })
      .returning();

    res.status(201).json({
      success: true,
      data: created,
    });
  } catch (err) {
    console.error("submitReview error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to submit review." },
    });
  }
}

/**
 * GET /api/reviews/gig/:gigId/mine
 * Returns the authenticated user's review for a gig (or null).
 */
export async function getMyReviewForGig(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const gigIdParsed = uuidSchema.safeParse(req.params.gigId);
  if (!gigIdParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid gig ID." },
    });
    return;
  }

  try {
    const db = getDb();
    const [review] = await db
      .select()
      .from(reviews)
      .where(
        and(
          eq(reviews.gigId, gigIdParsed.data),
          eq(reviews.reviewerId, req.user.id)
        )
      )
      .limit(1);

    res.status(200).json({
      success: true,
      data: review ?? null,
    });
  } catch (err) {
    console.error("getMyReviewForGig error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to check review status." },
    });
  }
}
