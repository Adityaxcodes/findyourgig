import type { Request, Response } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { users } from "../db/schema.js";

const syncProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name must be at most 100 characters.")
    .optional(),
});

/**
 * Creates the user's application profile after Supabase OTP verification,
 * or returns the existing profile without creating duplicates.
 * Always derives user ID and phone from the verified JWT (req.user).
 */
export async function syncProfile(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: "Unauthorized." });
    return;
  }

  const parsed = syncProfileSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid request payload.",
    });
    return;
  }

  try {
    const db = getDb();

    // 1. Check for existing profile by Supabase Auth UUID
    const existingById = await db
      .select()
      .from(users)
      .where(eq(users.id, req.user.id))
      .limit(1);

    if (existingById.length > 0) {
      res.status(200).json({
        success: true,
        isNewUser: false,
        user: existingById[0],
      });
      return;
    }

    // 2. Ensure the authenticated user has at least a verified phone or email
    const verifiedPhone = req.user.phone?.trim() || null;
    const verifiedEmail = req.user.email?.trim() || null;
    if (!verifiedPhone && !verifiedEmail) {
      res.status(400).json({
        success: false,
        error: "Authenticated account does not have a verified phone number or email.",
      });
      return;
    }

    // 3. Determine full name from validated body or Supabase user_metadata (Phone OTP or Google OAuth)
    const metadataFullName =
      typeof req.user.userMetadata.full_name === "string"
        ? req.user.userMetadata.full_name.trim()
        : typeof req.user.userMetadata.name === "string"
          ? req.user.userMetadata.name.trim()
          : "";

    const emailFallbackName =
      verifiedEmail && verifiedEmail.includes("@")
        ? verifiedEmail.split("@")[0]!.trim()
        : "";

    const resolvedFullName =
      parsed.data.fullName ||
      (metadataFullName.length >= 2 ? metadataFullName : "") ||
      (verifiedEmail
        ? emailFallbackName.length >= 2
          ? emailFallbackName
          : "FindYourGig User"
        : "");

    if (!resolvedFullName || resolvedFullName.length < 2) {
      res.status(400).json({
        success: false,
        error: "Full name is required to complete registration.",
      });
      return;
    }

    const metadataAvatar =
      typeof req.user.userMetadata.avatar_url === "string"
        ? req.user.userMetadata.avatar_url.trim()
        : typeof req.user.userMetadata.picture === "string"
          ? req.user.userMetadata.picture.trim()
          : "";
    const resolvedPhotoUrl =
      metadataAvatar && metadataAvatar.length <= 500 ? metadataAvatar : null;

    // 4. Insert new profile with id matching Supabase Auth UUID
    const [created] = await db
      .insert(users)
      .values({
        id: req.user.id,
        fullName: resolvedFullName,
        phone: verifiedPhone,
        profilePhotoUrl: resolvedPhotoUrl,
      })
      .onConflictDoNothing({ target: users.id })
      .returning();

    if (!created) {
      // Handle rare race condition where concurrent request created the profile
      const [existing] = await db
        .select()
        .from(users)
        .where(eq(users.id, req.user.id))
        .limit(1);

      res.status(200).json({
        success: true,
        isNewUser: false,
        user: existing,
      });
      return;
    }

    res.status(201).json({
      success: true,
      isNewUser: true,
      user: created,
    });
  } catch (err) {
    console.error("syncProfile error:", err);
    res.status(500).json({
      success: false,
      error: "Failed to sync user profile.",
    });
  }
}

/**
 * Returns the authenticated user's profile from PostgreSQL.
 */
export async function getMe(req: Request, res: Response): Promise<void> {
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
      user: profile,
    });
  } catch (err) {
    console.error("getMe error:", err);
    res.status(500).json({
      success: false,
      error: "Failed to fetch user profile.",
    });
  }
}
