import type { Request, Response } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { users } from "../db/schema.js";

const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name must be at most 100 characters.")
    .optional(),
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
