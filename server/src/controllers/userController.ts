import type { Request, Response } from "express";
import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { gigs, reviews, users } from "../db/schema.js";

const uuidSchema = z.string().uuid("Invalid user ID.");

const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name must be at most 100 characters.")
    .optional(),
  bio: z
    .string()
    .trim()
    .max(500, "Bio must be at most 500 characters.")
    .optional()
    .nullable(),
  locationName: z
    .string()
    .trim()
    .max(255, "Location must be at most 255 characters.")
    .optional()
    .nullable(),
  latitude: z
    .number()
    .min(-90, "Latitude must be between -90 and 90.")
    .max(90, "Latitude must be between -90 and 90.")
    .optional()
    .nullable(),
  longitude: z
    .number()
    .min(-180, "Longitude must be between -180 and 180.")
    .max(180, "Longitude must be between -180 and 180.")
    .optional()
    .nullable(),
  profilePhotoUrl: z
    .string()
    .trim()
    .url("Profile photo URL must be a valid URL.")
    .max(500, "Profile photo URL must be at most 500 characters.")
    .optional()
    .nullable(),
});

/**
 * Returns the authenticated user's own profile from public.users.
 * Phone number is sourced from Supabase Auth (not editable here).
 */
export async function getUserMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: "Unauthorized." });
    return;
  }

  try {
    const db = getDb();
    const [profile] = await db
      .select()
      .from(users)
      .where(eq(users.id, req.user.id))
      .limit(1);

    if (!profile) {
      res.status(404).json({
        success: false,
        error: "User profile not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      user: {
        id: profile.id,
        fullName: profile.fullName,
        bio: profile.bio ?? null,
        phone: req.user.phone ?? null,
        locationName: profile.locationName ?? null,
        latitude: profile.latitude ?? null,
        longitude: profile.longitude ?? null,
        profilePhotoUrl: profile.profilePhotoUrl ?? null,
        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt,
      },
    });
  } catch (err) {
    console.error("getUserMe error:", err);
    res.status(500).json({
      success: false,
      error: "Failed to fetch user profile.",
    });
  }
}

/**
 * Updates the authenticated user's own profile fields.
 * Phone number cannot be changed here — it comes from Supabase Auth.
 */
export async function updateUserMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: "Unauthorized." });
    return;
  }

  const parsed = updateProfileSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid request payload.",
    });
    return;
  }

  try {
    const db = getDb();

    // Verify the profile exists
    const [existing] = await db
      .select()
      .from(users)
      .where(eq(users.id, req.user.id))
      .limit(1);

    if (!existing) {
      res.status(404).json({
        success: false,
        error: "User profile not found.",
      });
      return;
    }

    const updateData: Record<string, unknown> = {};
    const data = parsed.data;

    if (data.fullName !== undefined) updateData.fullName = data.fullName;
    if (data.bio !== undefined) updateData.bio = data.bio || null;
    if (data.locationName !== undefined) updateData.locationName = data.locationName;
    if (data.latitude !== undefined) updateData.latitude = data.latitude;
    if (data.longitude !== undefined) updateData.longitude = data.longitude;
    if (data.profilePhotoUrl !== undefined)
      updateData.profilePhotoUrl = data.profilePhotoUrl;

    // Always update the updatedAt timestamp
    updateData.updatedAt = new Date();

    const [updated] = await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, req.user.id))
      .returning();

    if (!updated) {
      res.status(500).json({
        success: false,
        error: "Failed to update user profile.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      user: {
        id: updated.id,
        fullName: updated.fullName,
        bio: updated.bio ?? null,
        phone: req.user.phone ?? null,
        locationName: updated.locationName ?? null,
        latitude: updated.latitude ?? null,
        longitude: updated.longitude ?? null,
        profilePhotoUrl: updated.profilePhotoUrl ?? null,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      },
    });
  } catch (err) {
    console.error("updateUserMe error:", err);
    res.status(500).json({
      success: false,
      error: "Failed to update user profile.",
    });
  }
}

/**
 * GET /api/users/:id
 * Returns a user's public marketplace profile, summary stats,
 * completed gigs as a worker, and listed gigs as an owner.
 * Never exposes phone, email, or coordinates.
 */
export async function getPublicUserProfile(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: "Unauthorized." });
    return;
  }

  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ success: false, error: "Invalid user ID." });
    return;
  }

  const targetUserId = idParsed.data;

  try {
    const db = getDb();
    const [profile] = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        bio: users.bio,
        locationName: users.locationName,
        profilePhotoUrl: users.profilePhotoUrl,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    if (!profile) {
      res.status(404).json({ success: false, error: "User profile not found." });
      return;
    }

    const [workerCountRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(gigs)
      .where(
        and(
          eq(gigs.workerId, targetUserId),
          eq(gigs.status, "COMPLETED"),
          isNull(gigs.deletedAt)
        )
      );

    const [ownerCountRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(gigs)
      .where(
        and(
          eq(gigs.creatorId, targetUserId),
          isNull(gigs.deletedAt),
          ne(gigs.status, "DELETED")
        )
      );

    const workerCompletedGigs = await db
      .select({
        id: gigs.id,
        title: gigs.title,
        category: gigs.category,
        customCategory: gigs.customCategory,
        locationName: gigs.locationName,
        workDate: gigs.workDate,
        paymentType: gigs.paymentType,
        paymentAmount: gigs.paymentAmount,
        completedAt: gigs.completedAt,
      })
      .from(gigs)
      .where(
        and(
          eq(gigs.workerId, targetUserId),
          eq(gigs.status, "COMPLETED"),
          isNull(gigs.deletedAt)
        )
      )
      .orderBy(desc(gigs.completedAt))
      .limit(20);

    const ownerListedRows = await db
      .select({
        id: gigs.id,
        title: gigs.title,
        category: gigs.category,
        customCategory: gigs.customCategory,
        locationName: gigs.locationName,
        workDate: gigs.workDate,
        paymentType: gigs.paymentType,
        paymentAmount: gigs.paymentAmount,
        status: gigs.status,
        expiresAt: gigs.expiresAt,
        createdAt: gigs.createdAt,
      })
      .from(gigs)
      .where(
        and(
          eq(gigs.creatorId, targetUserId),
          isNull(gigs.deletedAt),
          ne(gigs.status, "DELETED")
        )
      )
      .orderBy(desc(gigs.createdAt))
      .limit(20);

    const now = new Date();
    const ownerListedGigs = ownerListedRows.map((g) => ({
      id: g.id,
      title: g.title,
      category: g.category,
      customCategory: g.customCategory,
      locationName: g.locationName,
      workDate: g.workDate,
      paymentType: g.paymentType,
      paymentAmount: g.paymentAmount,
      status:
        (g.status === "OPEN" || g.status === "IN_PROGRESS") && g.expiresAt <= now
          ? "EXPIRED"
          : g.status,
      createdAt: g.createdAt,
    }));

    const [ratingAgg] = await db
      .select({
        count: sql<number>`count(*)::int`,
        avg: sql<string | null>`ROUND(AVG(${reviews.rating})::numeric, 2)::text`,
      })
      .from(reviews)
      .where(eq(reviews.revieweeId, targetUserId));

    const receivedReviewRows = await db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        comment: reviews.comment,
        createdAt: reviews.createdAt,
        gigId: gigs.id,
        gigTitle: gigs.title,
        reviewerId: reviews.reviewerId,
      })
      .from(reviews)
      .innerJoin(gigs, eq(reviews.gigId, gigs.id))
      .where(eq(reviews.revieweeId, targetUserId))
      .orderBy(desc(reviews.createdAt))
      .limit(20);

    const reviewerIds = Array.from(new Set(receivedReviewRows.map((r) => r.reviewerId)));
    const reviewersList =
      reviewerIds.length > 0
        ? await db
            .select({
              id: users.id,
              fullName: users.fullName,
              profilePhotoUrl: users.profilePhotoUrl,
            })
            .from(users)
            .where(inArray(users.id, reviewerIds))
        : [];
    const reviewerMap = new Map(reviewersList.map((u) => [u.id, u]));

    const receivedReviews = receivedReviewRows.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
      gig: {
        id: r.gigId,
        title: r.gigTitle,
      },
      reviewer: reviewerMap.get(r.reviewerId) ?? {
        id: r.reviewerId,
        fullName: "FindYourGig User",
        profilePhotoUrl: null,
      },
    }));

    res.status(200).json({
      success: true,
      data: {
        profile: {
          id: profile.id,
          fullName: profile.fullName,
          bio: profile.bio ?? null,
          locationName: profile.locationName ?? null,
          profilePhotoUrl: profile.profilePhotoUrl ?? null,
          memberSince: profile.createdAt,
          isOwnProfile: targetUserId === req.user.id,
        },
        stats: {
          workerCompletedCount: workerCountRow?.count ?? 0,
          ownerListedCount: ownerCountRow?.count ?? 0,
          averageRating: ratingAgg?.avg ? Number(ratingAgg.avg) : null,
          reviewCount: ratingAgg?.count ?? 0,
        },
        workerCompletedGigs,
        ownerListedGigs,
        reviews: receivedReviews,
      },
    });
  } catch (err) {
    console.error("getPublicUserProfile error:", err);
    res.status(500).json({
      success: false,
      error: "Failed to load user profile.",
    });
  }
}
