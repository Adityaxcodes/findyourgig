import type { Request, Response } from "express";
import { and, asc, desc, eq, gt, gte, ilike, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import {
  DURATION_UNITS,
  DISCOVERABLE_STATUSES,
  GIG_CATEGORIES,
  PAYMENT_TYPES,
} from "../constants/gigs.js";
import { getDb } from "../db/index.js";
import { gigApplications, gigs, users } from "../db/schema.js";
import { getSupabaseAdmin } from "../config/supabase.js";
import {
  computeWorkDateExpiryUtc,
  getTodayInTimezone,
  isValidCalendarDate,
  isValidIanaTimezone,
} from "../utils/timezone.js";

const optionalTrimmedText = z
  .string()
  .trim()
  .max(2000, "Text must be at most 2000 characters.")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null));

const gigBaseSchema = z.object({
    title: z
      .string()
      .trim()
      .min(3, "Gig title must be at least 3 characters.")
      .max(150, "Gig title must be at most 150 characters."),
    description: z
      .string()
      .trim()
      .min(10, "Description must be at least 10 characters.")
      .max(5000, "Description must be at most 5000 characters."),
    category: z.enum(GIG_CATEGORIES, {
      error: "Please select a valid category.",
    }),
    customCategory: z
      .string()
      .trim()
      .max(100, "Custom category must be at most 100 characters.")
      .optional()
      .nullable(),
    locationName: z
      .string()
      .trim()
      .min(2, "Work location must be at least 2 characters.")
      .max(255, "Work location must be at most 255 characters."),
    latitude: z
      .number({ error: "Latitude must be a number." })
      .finite()
      .min(-90, "Latitude must be between -90 and 90.")
      .max(90, "Latitude must be between -90 and 90."),
    longitude: z
      .number({ error: "Longitude must be a number." })
      .finite()
      .min(-180, "Longitude must be between -180 and 180.")
      .max(180, "Longitude must be between -180 and 180."),
    workDate: z
      .string()
      .trim()
      .refine(isValidCalendarDate, "Work date must be a valid YYYY-MM-DD date."),
    startTime: z
      .string()
      .trim()
      .regex(
        /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/,
        "Start time must be a valid 24-hour time (HH:MM)."
      ),
    duration: z
      .number({ error: "Duration must be a number." })
      .finite()
      .positive("Duration must be greater than 0.")
      .max(1000, "Duration is too large."),
    durationUnit: z.enum(DURATION_UNITS, {
      error: "Duration unit must be HOURS or DAYS.",
    }),
    workTimezone: z
      .string()
      .trim()
      .max(64, "Timezone identifier is too long.")
      .refine(isValidIanaTimezone, "Work timezone must be a valid IANA timezone."),
    paymentType: z.enum(PAYMENT_TYPES, {
      error: "Please select a valid payment type.",
    }),
    paymentAmount: z
      .number({ error: "Payment amount must be a number." })
      .finite()
      .positive("Payment amount must be greater than 0.")
      .max(999999999, "Payment amount is too large.")
      .optional()
      .nullable(),
    paymentTerms: optionalTrimmedText,
    requiredSkills: z
      .array(z.string().trim().min(1).max(50))
      .max(20, "You can list up to 20 required skills.")
      .optional()
      .nullable()
      .transform((arr) => (arr && arr.length > 0 ? arr : null)),
    experience: optionalTrimmedText,
    additionalInstructions: optionalTrimmedText,
  });

const createGigSchema = gigBaseSchema.superRefine((data, ctx) => {
    // Category OTHER requires customCategory; non-OTHER must not have customCategory
    if (data.category === "OTHER") {
      if (!data.customCategory || data.customCategory.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["customCategory"],
          message: "Please specify a custom category (at least 2 characters).",
        });
      }
    }

    // Payment amount validation
    if (data.paymentType === "NEGOTIABLE") {
      if (data.paymentAmount !== undefined && data.paymentAmount !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["paymentAmount"],
          message: "Payment amount must be empty when payment type is Negotiable.",
        });
      }
    } else if (data.paymentAmount === undefined || data.paymentAmount === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["paymentAmount"],
        message: "Payment amount is required for fixed, hourly, or daily gigs.",
      });
    }

    // Work date cannot be in the past in the gig's workTimezone
    if (isValidCalendarDate(data.workDate) && isValidIanaTimezone(data.workTimezone)) {
      const todayInTz = getTodayInTimezone(data.workTimezone);
      if (data.workDate < todayInTz) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["workDate"],
          message: "Work date cannot be in the past.",
        });
      }
    }
  });

/**
 * POST /api/gigs
 * Publishes a new gig for the authenticated user.
 * Derives creatorId exclusively from req.user.id.
 */
export async function createGig(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: {
        code: "UNAUTHORIZED",
        message: "Authentication is required.",
      },
    });
    return;
  }

  const parsed = createGigSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: firstIssue?.message || "Please check the submitted information.",
        details: parsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  const data = parsed.data;

  try {
    const db = getDb();

    // Ensure the user has an application profile before creating a gig
    const [creator] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, req.user.id))
      .limit(1);

    if (!creator) {
      res.status(400).json({
        success: false,
        error: {
          code: "PROFILE_REQUIRED",
          message: "Please complete your profile before publishing a gig.",
        },
      });
      return;
    }

    const expiresAt = computeWorkDateExpiryUtc(data.workDate, data.workTimezone);
    const normalizedCustomCategory =
      data.category === "OTHER" ? (data.customCategory?.trim() ?? null) : null;
    const normalizedPaymentAmount =
      data.paymentType === "NEGOTIABLE"
        ? null
        : data.paymentAmount !== undefined && data.paymentAmount !== null
          ? data.paymentAmount.toFixed(2)
          : null;

    const [created] = await db
      .insert(gigs)
      .values({
        creatorId: req.user.id,
        title: data.title,
        description: data.description,
        category: data.category,
        customCategory: normalizedCustomCategory,
        locationName: data.locationName,
        latitude: data.latitude,
        longitude: data.longitude,
        locationPoint: sql`ST_SetSRID(ST_MakePoint(${data.longitude}, ${data.latitude}), 4326)::geography`,
        workDate: data.workDate,
        startTime: data.startTime,
        duration: data.duration.toFixed(2),
        durationUnit: data.durationUnit,
        paymentType: data.paymentType,
        paymentAmount: normalizedPaymentAmount,
        paymentTerms: data.paymentTerms,
        requiredSkills: data.requiredSkills,
        experience: data.experience,
        additionalInstructions: data.additionalInstructions,
        workTimezone: data.workTimezone,
        expiresAt,
        status: "OPEN",
        isListed: true,
      })
      .returning({
        id: gigs.id,
        creatorId: gigs.creatorId,
        title: gigs.title,
        description: gigs.description,
        category: gigs.category,
        customCategory: gigs.customCategory,
        locationName: gigs.locationName,
        workDate: gigs.workDate,
        startTime: gigs.startTime,
        duration: gigs.duration,
        durationUnit: gigs.durationUnit,
        paymentType: gigs.paymentType,
        paymentAmount: gigs.paymentAmount,
        paymentTerms: gigs.paymentTerms,
        requiredSkills: gigs.requiredSkills,
        experience: gigs.experience,
        additionalInstructions: gigs.additionalInstructions,
        workTimezone: gigs.workTimezone,
        status: gigs.status,
        expiresAt: gigs.expiresAt,
        isListed: gigs.isListed,
        completedAt: gigs.completedAt,
        createdAt: gigs.createdAt,
        updatedAt: gigs.updatedAt,
      });

    res.status(201).json({
      success: true,
      data: created,
      message: "Gig published successfully.",
    });
  } catch (err) {
    console.error("createGig error:", err);
    res.status(500).json({
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Failed to publish gig.",
      },
    });
  }
}

const uuidSchema = z.string().uuid("Invalid gig ID.");

const updateGigSchema = gigBaseSchema
  .partial()
  .extend({
    status: z.enum(["OPEN", "IN_PROGRESS"]).optional(),
  })
  .superRefine((data, ctx) => {
  if (data.category === "OTHER") {
    if (!data.customCategory || data.customCategory.trim().length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["customCategory"],
        message: "Please specify a custom category (at least 2 characters).",
      });
    }
  }
  if (data.paymentType === "NEGOTIABLE") {
    if (data.paymentAmount !== undefined && data.paymentAmount !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["paymentAmount"],
        message: "Payment amount must be empty when payment type is Negotiable.",
      });
    }
  } else if (data.paymentType !== undefined && (data.paymentAmount === undefined || data.paymentAmount === null)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["paymentAmount"],
      message: "Payment amount is required for fixed, hourly, or daily gigs.",
    });
  }
});

const reopenGigSchema = z.object({
  workDate: z
    .string()
    .trim()
    .refine(isValidCalendarDate, "Work date must be a valid YYYY-MM-DD date.")
    .optional(),
  startTime: z
    .string()
    .trim()
    .regex(
      /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/,
      "Start time must be a valid 24-hour time (HH:MM)."
    )
    .optional(),
  workTimezone: z
    .string()
    .trim()
    .max(64, "Timezone identifier is too long.")
    .refine(isValidIanaTimezone, "Work timezone must be a valid IANA timezone.")
    .optional(),
});

const myGigSelectFields = {
  id: gigs.id,
  creatorId: gigs.creatorId,
  title: gigs.title,
  description: gigs.description,
  category: gigs.category,
  customCategory: gigs.customCategory,
  locationName: gigs.locationName,
  latitude: gigs.latitude,
  longitude: gigs.longitude,
  workDate: gigs.workDate,
  startTime: gigs.startTime,
  duration: gigs.duration,
  durationUnit: gigs.durationUnit,
  paymentType: gigs.paymentType,
  paymentAmount: gigs.paymentAmount,
  paymentTerms: gigs.paymentTerms,
  requiredSkills: gigs.requiredSkills,
  experience: gigs.experience,
  additionalInstructions: gigs.additionalInstructions,
  workTimezone: gigs.workTimezone,
  expiresAt: gigs.expiresAt,
  status: gigs.status,
  isListed: gigs.isListed,
  workerId: gigs.workerId,
  ownerConfirmedAt: gigs.ownerConfirmedAt,
  workerConfirmedAt: gigs.workerConfirmedAt,
  completionRequestedBy: gigs.completionRequestedBy,
  completedAt: gigs.completedAt,
  createdAt: gigs.createdAt,
  updatedAt: gigs.updatedAt,
};

/**
 * Transitions any OPEN or IN_PROGRESS, non-deleted gigs whose expiresAt <= now to EXPIRED.
 */
export async function expirePastGigs(): Promise<number> {
  const db = getDb();
  const now = new Date();
  const updated = await db
    .update(gigs)
    .set({ status: "EXPIRED", updatedAt: now })
    .where(
      and(
        isNull(gigs.deletedAt),
        lte(gigs.expiresAt, now),
        or(eq(gigs.status, "OPEN"), eq(gigs.status, "IN_PROGRESS"))
      )
    )
    .returning({ id: gigs.id });

  return updated.length;
}

/**
 * GET /api/gigs/mine
 * Lists all non-deleted gigs created by the authenticated user.
 */
export async function getMyGigs(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  try {
    await expirePastGigs();

    const db = getDb();
    const rows = await db
      .select(myGigSelectFields)
      .from(gigs)
      .where(
        and(
          eq(gigs.creatorId, req.user.id),
          isNull(gigs.deletedAt),
          ne(gigs.status, "DELETED")
        )
      )
      .orderBy(desc(gigs.createdAt));

    res.status(200).json({
      success: true,
      data: rows,
    });
  } catch (err) {
    console.error("getMyGigs error:", err);
    res.status(500).json({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "Failed to load your gigs." },
    });
  }
}

/**
 * PATCH /api/gigs/:id
 * Edits an existing non-deleted gig owned by the authenticated user.
 */
export async function updateGig(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid gig ID." },
    });
    return;
  }

  const bodyParsed = updateGigSchema.safeParse(req.body ?? {});
  if (!bodyParsed.success) {
    const firstIssue = bodyParsed.error.issues[0];
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: firstIssue?.message || "Please check the submitted information.",
        details: bodyParsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(gigs)
      .where(
        and(
          eq(gigs.id, idParsed.data),
          isNull(gigs.deletedAt),
          ne(gigs.status, "DELETED")
        )
      )
      .limit(1);

    if (!existing) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Gig not found." },
      });
      return;
    }

    if (existing.creatorId !== req.user.id) {
      res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You can only edit your own gigs." },
      });
      return;
    }

    const input = bodyParsed.data;
    const nextCategory = input.category ?? existing.category;
    const nextCustomCategory =
      nextCategory === "OTHER"
        ? (input.customCategory ?? existing.customCategory)?.trim() || null
        : null;

    if (nextCategory === "OTHER" && (!nextCustomCategory || nextCustomCategory.length < 2)) {
      res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please specify a custom category (at least 2 characters).",
        },
      });
      return;
    }

    // Handle status transitions: allow OPEN <-> IN_PROGRESS
    let nextStatus = existing.status;
    let nextIsListed = existing.isListed;
    if (input.status !== undefined) {
      if (!["OPEN", "IN_PROGRESS"].includes(input.status)) {
        res.status(400).json({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Status can only be set to OPEN or IN_PROGRESS via this endpoint.",
          },
        });
        return;
      }
      nextStatus = input.status;
      nextIsListed = true; // Both OPEN and IN_PROGRESS are listed
    }

    const nextPaymentType = input.paymentType ?? existing.paymentType;
    let nextPaymentAmount: string | null = existing.paymentAmount;
    if (nextPaymentType === "NEGOTIABLE") {
      nextPaymentAmount = null;
    } else if (input.paymentAmount !== undefined) {
      if (input.paymentAmount === null || input.paymentAmount <= 0) {
        res.status(400).json({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Payment amount must be greater than 0.",
          },
        });
        return;
      }
      nextPaymentAmount = input.paymentAmount.toFixed(2);
    } else if (!nextPaymentAmount) {
      res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Payment amount is required for fixed, hourly, or daily gigs.",
        },
      });
      return;
    }

    const nextWorkDate = input.workDate ?? existing.workDate;
    const nextWorkTimezone = input.workTimezone ?? existing.workTimezone;
    if (input.workDate !== undefined || input.workTimezone !== undefined) {
      const todayInTz = getTodayInTimezone(nextWorkTimezone);
      if (nextWorkDate < todayInTz) {
        res.status(400).json({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Work date cannot be in the past.",
          },
        });
        return;
      }
    }

    const nextLatitude = input.latitude ?? existing.latitude;
    const nextLongitude = input.longitude ?? existing.longitude;
    const nextExpiresAt = computeWorkDateExpiryUtc(nextWorkDate, nextWorkTimezone);

    const [updated] = await db
      .update(gigs)
      .set({
        title: input.title ?? existing.title,
        description: input.description ?? existing.description,
        category: nextCategory,
        customCategory: nextCustomCategory,
        locationName: input.locationName ?? existing.locationName,
        latitude: nextLatitude,
        longitude: nextLongitude,
        locationPoint: sql`ST_SetSRID(ST_MakePoint(${nextLongitude}, ${nextLatitude}), 4326)::geography`,
        workDate: nextWorkDate,
        startTime: input.startTime ?? existing.startTime,
        duration:
          input.duration !== undefined
            ? input.duration.toFixed(2)
            : existing.duration,
        durationUnit: input.durationUnit ?? existing.durationUnit,
        workTimezone: nextWorkTimezone,
        expiresAt: nextExpiresAt,
        status: nextStatus,
        isListed: nextIsListed,
        paymentType: nextPaymentType,
        paymentAmount: nextPaymentAmount,
        paymentTerms:
          input.paymentTerms !== undefined ? input.paymentTerms : existing.paymentTerms,
        requiredSkills:
          input.requiredSkills !== undefined
            ? input.requiredSkills
            : existing.requiredSkills,
        experience:
          input.experience !== undefined ? input.experience : existing.experience,
        additionalInstructions:
          input.additionalInstructions !== undefined
            ? input.additionalInstructions
            : existing.additionalInstructions,
        updatedAt: new Date(),
      })
      .where(and(eq(gigs.id, existing.id), eq(gigs.creatorId, req.user.id)))
      .returning(myGigSelectFields);

    res.status(200).json({
      success: true,
      data: updated,
      message: "Gig updated successfully.",
    });
  } catch (err) {
    console.error("updateGig error:", err);
    res.status(500).json({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "Failed to update gig." },
    });
  }
}

/**
 * PATCH /api/gigs/:id/close
 * Manually closes an OPEN gig owned by the authenticated user.
 */
export async function closeGig(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid gig ID." },
    });
    return;
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(gigs)
      .where(
        and(
          eq(gigs.id, idParsed.data),
          isNull(gigs.deletedAt),
          ne(gigs.status, "DELETED")
        )
      )
      .limit(1);

    if (!existing) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Gig not found." },
      });
      return;
    }

    if (existing.creatorId !== req.user.id) {
      res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You can only close your own gigs." },
      });
      return;
    }

    if (existing.status === "CLOSED") {
      res.status(409).json({
        success: false,
        error: { code: "CONFLICT", message: "Gig is already closed." },
      });
      return;
    }

    if (existing.status === "EXPIRED" || existing.expiresAt <= new Date()) {
      res.status(409).json({
        success: false,
        error: { code: "CONFLICT", message: "Expired gigs cannot be closed." },
      });
      return;
    }

    if (existing.status === "COMPLETED") {
      res.status(409).json({
        success: false,
        error: { code: "CONFLICT", message: "Completed gigs cannot be closed." },
      });
      return;
    }

    if (existing.status === "REMOVED") {
      res.status(409).json({
        success: false,
        error: { code: "CONFLICT", message: "Removed gigs cannot be closed. Reopen first." },
      });
      return;
    }

    const [updated] = await db
      .update(gigs)
      .set({ status: "CLOSED", updatedAt: new Date() })
      .where(and(eq(gigs.id, existing.id), eq(gigs.creatorId, req.user.id)))
      .returning(myGigSelectFields);

    res.status(200).json({
      success: true,
      data: updated,
      message: "Gig closed successfully.",
    });
  } catch (err) {
    console.error("closeGig error:", err);
    res.status(500).json({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "Failed to close gig." },
    });
  }
}

/**
 * PATCH /api/gigs/:id/in-progress
 * Marks an OPEN gig as IN_PROGRESS (work has started, still discoverable).
 */
export async function markInProgress(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid gig ID." },
    });
    return;
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(gigs)
      .where(
        and(
          eq(gigs.id, idParsed.data),
          isNull(gigs.deletedAt),
          ne(gigs.status, "DELETED")
        )
      )
      .limit(1);

    if (!existing) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Gig not found." },
      });
      return;
    }

    if (existing.creatorId !== req.user.id) {
      res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You can only modify your own gigs." },
      });
      return;
    }

    if (existing.status !== "OPEN") {
      res.status(409).json({
        success: false,
        error: {
          code: "INVALID_TRANSITION",
          message: "Only OPEN gigs can be marked as in progress.",
        },
      });
      return;
    }

    // Also allow IN_PROGRESS to be closed
    // (handled in closeGig)

    const [updated] = await db
      .update(gigs)
      .set({ status: "IN_PROGRESS", isListed: true, updatedAt: new Date() })
      .where(and(eq(gigs.id, existing.id), eq(gigs.creatorId, req.user.id)))
      .returning(myGigSelectFields);

    res.status(200).json({
      success: true,
      data: updated,
      message: "Gig marked as in progress.",
    });
  } catch (err) {
    console.error("markInProgress error:", err);
    res.status(500).json({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "Failed to mark gig as in progress." },
    });
  }
}

/**
 * PATCH /api/gigs/:id/remove
 * Hides a gig from public discovery (status=REMOVED, isListed=false).
 * Preserves the record and existing conversations.
 */
export async function removeGig(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid gig ID." },
    });
    return;
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(gigs)
      .where(
        and(
          eq(gigs.id, idParsed.data),
          isNull(gigs.deletedAt),
          ne(gigs.status, "DELETED")
        )
      )
      .limit(1);

    if (!existing) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Gig not found." },
      });
      return;
    }

    if (existing.creatorId !== req.user.id) {
      res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You can only modify your own gigs." },
      });
      return;
    }

    if (existing.status === "REMOVED") {
      res.status(409).json({
        success: false,
        error: { code: "CONFLICT", message: "Gig is already removed." },
      });
      return;
    }

    if (existing.status === "COMPLETED") {
      res.status(409).json({
        success: false,
        error: {
          code: "CONFLICT",
          message: "Completed gigs cannot be removed.",
        },
      });
      return;
    }

    const [updated] = await db
      .update(gigs)
      .set({ status: "REMOVED", isListed: false, updatedAt: new Date() })
      .where(and(eq(gigs.id, existing.id), eq(gigs.creatorId, req.user.id)))
      .returning(myGigSelectFields);

    res.status(200).json({
      success: true,
      data: updated,
      message: "Gig removed from discovery.",
    });
  } catch (err) {
    console.error("removeGig error:", err);
    res.status(500).json({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "Failed to remove gig." },
    });
  }
}

/**
 * PATCH /api/gigs/:id/complete
 * Marks a gig as COMPLETED (isListed=false, completedAt=now).
 * Enables ratings eligibility for workers from chat conversations.
 */
export async function completeGig(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid gig ID." },
    });
    return;
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(gigs)
      .where(
        and(
          eq(gigs.id, idParsed.data),
          isNull(gigs.deletedAt),
          ne(gigs.status, "DELETED")
        )
      )
      .limit(1);

    if (!existing) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Gig not found." },
      });
      return;
    }

    if (existing.creatorId !== req.user.id) {
      res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You can only modify your own gigs." },
      });
      return;
    }

    if (existing.status === "COMPLETED") {
      res.status(409).json({
        success: false,
        error: { code: "CONFLICT", message: "Gig is already completed." },
      });
      return;
    }

    if (existing.status !== "IN_PROGRESS" || !existing.workerId) {
      res.status(400).json({
        success: false,
        error: {
          code: "INVALID_TRANSITION",
          message:
            existing.status !== "IN_PROGRESS"
              ? `Cannot complete a gig with status ${existing.status}.`
              : "A worker must be accepted before completion can be confirmed.",
        },
      });
      return;
    }

    const now = new Date();
    const nextOwnerConfirmedAt = existing.ownerConfirmedAt ?? now;
    const bothConfirmed =
      nextOwnerConfirmedAt !== null && existing.workerConfirmedAt !== null;

    const [updated] = await db
      .update(gigs)
      .set({
        ownerConfirmedAt: nextOwnerConfirmedAt,
        completionRequestedBy: existing.completionRequestedBy ?? req.user.id,
        status: bothConfirmed ? "COMPLETED" : "IN_PROGRESS",
        isListed: false,
        completedAt: bothConfirmed ? existing.completedAt ?? now : null,
        updatedAt: now,
      })
      .where(and(eq(gigs.id, existing.id), eq(gigs.creatorId, req.user.id)))
      .returning(myGigSelectFields);

    res.status(200).json({
      success: true,
      data: updated,
      message: bothConfirmed
        ? "Gig marked as completed."
        : "Your completion confirmation is recorded. Waiting for the worker to confirm.",
    });
  } catch (err) {
    console.error("completeGig error:", err);
    res.status(500).json({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "Failed to complete gig." },
    });
  }
}

/**
 * PATCH /api/gigs/:id/reopen
 * Reopens a CLOSED, EXPIRED, or REMOVED gig owned by the authenticated user.
 * Expired and removed gigs require a new future workDate.
 */
export async function reopenGig(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid gig ID." },
    });
    return;
  }

  const bodyParsed = reopenGigSchema.safeParse(req.body ?? {});
  if (!bodyParsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          bodyParsed.error.issues[0]?.message || "Invalid reopen schedule.",
      },
    });
    return;
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(gigs)
      .where(
        and(
          eq(gigs.id, idParsed.data),
          isNull(gigs.deletedAt),
          ne(gigs.status, "DELETED")
        )
      )
      .limit(1);

    if (!existing) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Gig not found." },
      });
      return;
    }

    if (existing.creatorId !== req.user.id) {
      res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You can only reopen your own gigs." },
      });
      return;
    }

    // Allow reopening from CLOSED, EXPIRED, REMOVED, or IN_PROGRESS
    const reopenableStatuses = ["CLOSED", "EXPIRED", "REMOVED", "IN_PROGRESS"];
    if (!reopenableStatuses.includes(existing.status)) {
      if (existing.status === "OPEN") {
        res.status(409).json({
          success: false,
          error: { code: "CONFLICT", message: "Gig is already open." },
        });
        return;
      }
      if (existing.status === "COMPLETED") {
        res.status(409).json({
          success: false,
          error: {
            code: "CONFLICT",
            message: "Completed gigs cannot be reopened.",
          },
        });
        return;
      }
    }

    const input = bodyParsed.data;
    const now = new Date();

    // For IN_PROGRESS → OPEN, just change status (no new date required)
    if (existing.status === "IN_PROGRESS") {
      const [updated] = await db
        .update(gigs)
        .set({
          status: "OPEN",
          isListed: true,
          updatedAt: now,
        })
        .where(and(eq(gigs.id, existing.id), eq(gigs.creatorId, req.user.id)))
        .returning(myGigSelectFields);

      res.status(200).json({
        success: true,
        data: updated,
        message: "Gig reopened successfully.",
      });
      return;
    }

    // For CLOSED (not expired), can reopen without new date if still valid
    if (existing.status === "CLOSED" && existing.expiresAt > now) {
      const [updated] = await db
        .update(gigs)
        .set({
          status: "OPEN",
          isListed: true,
          updatedAt: now,
        })
        .where(and(eq(gigs.id, existing.id), eq(gigs.creatorId, req.user.id)))
        .returning(myGigSelectFields);

      res.status(200).json({
        success: true,
        data: updated,
        message: "Gig reopened successfully.",
      });
      return;
    }

    // For EXPIRED, REMOVED, or CLOSED with past expiry: require new future work date
    const nextWorkDate = input.workDate ?? existing.workDate;
    const nextStartTime = input.startTime ?? existing.startTime;
    const nextWorkTimezone = input.workTimezone ?? existing.workTimezone;
    const todayInTz = getTodayInTimezone(nextWorkTimezone);
    const nextExpiresAt = computeWorkDateExpiryUtc(nextWorkDate, nextWorkTimezone);

    if (nextWorkDate < todayInTz || nextExpiresAt <= now) {
      res.status(400).json({
        success: false,
        error: {
          code: "FUTURE_DATE_REQUIRED",
          message:
            "Please select a valid future work date before reopening this gig.",
        },
      });
      return;
    }

    const [updated] = await db
      .update(gigs)
      .set({
        status: "OPEN",
        isListed: true,
        workDate: nextWorkDate,
        startTime: nextStartTime,
        workTimezone: nextWorkTimezone,
        expiresAt: nextExpiresAt,
        updatedAt: now,
      })
      .where(and(eq(gigs.id, existing.id), eq(gigs.creatorId, req.user.id)))
      .returning(myGigSelectFields);

    res.status(200).json({
      success: true,
      data: updated,
      message: "Gig reopened successfully.",
    });
  } catch (err) {
    console.error("reopenGig error:", err);
    res.status(500).json({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "Failed to reopen gig." },
    });
  }
}

/**
 * DELETE /api/gigs/:id
 * Soft-deletes a gig owned by the authenticated user.
 */
export async function deleteGig(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid gig ID." },
    });
    return;
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(gigs)
      .where(
        and(
          eq(gigs.id, idParsed.data),
          isNull(gigs.deletedAt),
          ne(gigs.status, "DELETED")
        )
      )
      .limit(1);

    if (!existing) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Gig not found." },
      });
      return;
    }

    if (existing.creatorId !== req.user.id) {
      res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You can only delete your own gigs." },
      });
      return;
    }

    const now = new Date();
    await db
      .update(gigs)
      .set({
        status: "DELETED",
        deletedAt: now,
        updatedAt: now,
      })
      .where(and(eq(gigs.id, existing.id), eq(gigs.creatorId, req.user.id)));

    res.status(200).json({
      success: true,
      message: "Gig deleted successfully.",
    });
  } catch (err) {
    console.error("deleteGig error:", err);
    res.status(500).json({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "Failed to delete gig." },
    });
  }
}

const browseGigsQuerySchema = z.object({
  latitude: z.coerce
    .number({ error: "Latitude is required." })
    .finite()
    .min(-90, "Latitude must be between -90 and 90.")
    .max(90, "Latitude must be between -90 and 90."),
  longitude: z.coerce
    .number({ error: "Longitude is required." })
    .finite()
    .min(-180, "Longitude must be between -180 and 180.")
    .max(180, "Longitude must be between -180 and 180."),
  radius: z.coerce
    .number()
    .finite()
    .min(0)
    .max(20050)
    .default(10),
  search: z
    .string()
    .trim()
    .max(100, "Search query is too long.")
    .optional(),
  category: z.enum(GIG_CATEGORIES).optional(),
  paymentType: z.enum(PAYMENT_TYPES).optional(),
  minAmount: z.coerce.number().finite().min(0).optional(),
  maxAmount: z.coerce.number().finite().min(0).optional(),
  workDate: z
    .string()
    .trim()
    .refine(isValidCalendarDate, "Invalid workDate.")
    .optional(),
  workDateFrom: z
    .string()
    .trim()
    .refine(isValidCalendarDate, "Invalid workDateFrom.")
    .optional(),
  workDateTo: z
    .string()
    .trim()
    .refine(isValidCalendarDate, "Invalid workDateTo.")
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

/**
 * GET /api/gigs
 * Discovers eligible OPEN, non-deleted, non-expired gigs within a PostGIS radius.
 * Never returns creator phone numbers or raw gig coordinates.
 */
export async function browseGigs(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const parsed = browseGigsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message || "Invalid browse query parameters.",
        details: parsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  const {
    latitude,
    longitude,
    radius,
    search,
    category,
    paymentType,
    minAmount,
    maxAmount,
    workDate,
    workDateFrom,
    workDateTo,
    page,
    limit,
  } = parsed.data;

  try {
    const db = getDb();
    const radiusMeters = radius * 1000;
    const searchPoint = sql`ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography`;
    const distanceKmSql = sql<number>`ROUND((ST_Distance(${gigs.locationPoint}, ${searchPoint}) / 1000.0)::numeric, 2)::float8`;

    const conditions: SQL[] = [
      eq(gigs.isListed, true),
      isNull(gigs.deletedAt),
      gt(gigs.expiresAt, new Date()),
      or(eq(gigs.status, "OPEN"), eq(gigs.status, "IN_PROGRESS"))!,
      sql`${gigs.locationPoint} IS NOT NULL`,
      sql`ST_DWithin(${gigs.locationPoint}, ${searchPoint}, ${radiusMeters})`,
    ];

    if (search && search.length > 0) {
      const pattern = `%${search}%`;
      const searchCond = or(
        ilike(gigs.title, pattern),
        ilike(gigs.description, pattern)
      );
      if (searchCond) conditions.push(searchCond);
    }

    if (category) {
      conditions.push(eq(gigs.category, category));
    }

    if (paymentType) {
      conditions.push(eq(gigs.paymentType, paymentType));
    }

    if (minAmount !== undefined) {
      conditions.push(sql`${gigs.paymentAmount} >= ${minAmount}`);
    }

    if (maxAmount !== undefined) {
      conditions.push(sql`${gigs.paymentAmount} <= ${maxAmount}`);
    }

    if (workDate) {
      conditions.push(eq(gigs.workDate, workDate));
    } else {
      if (workDateFrom) {
        conditions.push(gte(gigs.workDate, workDateFrom));
      }
      if (workDateTo) {
        conditions.push(lte(gigs.workDate, workDateTo));
      }
    }

    const whereClause = and(...conditions);

    const [countResult] = await db
      .select({ total: sql<number>`COUNT(*)::int` })
      .from(gigs)
      .where(whereClause);

    const total = countResult?.total ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;

    const rows = await db
      .select({
        id: gigs.id,
        title: gigs.title,
        description: gigs.description,
        category: gigs.category,
        customCategory: gigs.customCategory,
        locationName: gigs.locationName,
        workDate: gigs.workDate,
        startTime: gigs.startTime,
        duration: gigs.duration,
        durationUnit: gigs.durationUnit,
        paymentType: gigs.paymentType,
        paymentAmount: gigs.paymentAmount,
        workTimezone: gigs.workTimezone,
        status: gigs.status,
        expiresAt: gigs.expiresAt,
        isListed: gigs.isListed,
        completedAt: gigs.completedAt,
        createdAt: gigs.createdAt,
        creatorId: gigs.creatorId,
        creatorName: users.fullName,
        creatorPhotoUrl: users.profilePhotoUrl,
        distanceKm: distanceKmSql,
      })
      .from(gigs)
      .innerJoin(users, eq(gigs.creatorId, users.id))
      .where(whereClause)
      .orderBy(asc(distanceKmSql), desc(gigs.createdAt))
      .limit(limit)
      .offset(offset);

    const items = rows.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      category: row.category,
      customCategory: row.customCategory,
      locationName: row.locationName,
      workDate: row.workDate,
      startTime: row.startTime,
      duration: row.duration,
      durationUnit: row.durationUnit,
      paymentType: row.paymentType,
      paymentAmount: row.paymentAmount,
      workTimezone: row.workTimezone,
      expiresAt: row.expiresAt,
      status: row.status,
      isListed: row.isListed,
      completedAt: row.completedAt,
      createdAt: row.createdAt,
      creatorName: row.creatorName,
      creatorPhotoUrl: row.creatorPhotoUrl ?? null,
      distanceKm: row.distanceKm,
      isOwnGig: row.creatorId === req.user!.id,
    }));

    const [maxDistRow] = await db
      .select({
        maxKm: sql<number>`COALESCE(CEIL(MAX(ST_Distance(${gigs.locationPoint}, ${searchPoint})) / 1000.0), 50)::int`,
      })
      .from(gigs)
      .where(
        and(
          eq(gigs.isListed, true),
          isNull(gigs.deletedAt),
          gt(gigs.expiresAt, new Date()),
          or(eq(gigs.status, "OPEN"), eq(gigs.status, "IN_PROGRESS"))!,
          sql`${gigs.locationPoint} IS NOT NULL`
        )
      );
    const maxRadiusKm = Math.max(50, maxDistRow?.maxKm ?? 50);

    res.status(200).json({
      success: true,
      data: {
        items,
        maxRadiusKm,
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1,
        },
      },
    });
  } catch (err) {
    console.error("browseGigs error:", err);
    res.status(500).json({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "Failed to browse gigs." },
    });
  }
}

/**
 * GET /api/gigs/:id
 * Returns complete gig details for authenticated users.
 * Enforces status visibility (deleted -> 404; phone only shown for OPEN gigs)
 * and never exposes raw latitude/longitude coordinates.
 */
export async function getGigById(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const idParsed = uuidSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid gig ID." },
    });
    return;
  }

  try {
    const db = getDb();
    const [row] = await db
      .select({
        id: gigs.id,
        creatorId: gigs.creatorId,
        title: gigs.title,
        description: gigs.description,
        category: gigs.category,
        customCategory: gigs.customCategory,
        locationName: gigs.locationName,
        workDate: gigs.workDate,
        startTime: gigs.startTime,
        duration: gigs.duration,
        durationUnit: gigs.durationUnit,
        paymentType: gigs.paymentType,
        paymentAmount: gigs.paymentAmount,
        paymentTerms: gigs.paymentTerms,
        requiredSkills: gigs.requiredSkills,
        experience: gigs.experience,
        additionalInstructions: gigs.additionalInstructions,
        workTimezone: gigs.workTimezone,
        expiresAt: gigs.expiresAt,
        status: gigs.status,
        isListed: gigs.isListed,
        workerId: gigs.workerId,
        ownerConfirmedAt: gigs.ownerConfirmedAt,
        workerConfirmedAt: gigs.workerConfirmedAt,
        completionRequestedBy: gigs.completionRequestedBy,
        completedAt: gigs.completedAt,
        deletedAt: gigs.deletedAt,
        createdAt: gigs.createdAt,
        updatedAt: gigs.updatedAt,
        creatorName: users.fullName,
        creatorPhotoUrl: users.profilePhotoUrl,
        creatorFallbackPhone: users.phone,
      })
      .from(gigs)
      .innerJoin(users, eq(gigs.creatorId, users.id))
      .where(eq(gigs.id, idParsed.data))
      .limit(1);

    if (!row || row.deletedAt !== null || row.status === "DELETED") {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "This gig is no longer available." },
      });
      return;
    }

    const now = new Date();
    let effectiveStatus = row.status;
    if (row.status === "OPEN" && row.expiresAt <= now) {
      effectiveStatus = "EXPIRED";
    } else if (row.status === "IN_PROGRESS" && row.expiresAt <= now) {
      effectiveStatus = "EXPIRED";
    }
    const isOwnGig = row.creatorId === req.user.id;
    const isAssignedWorker = row.workerId !== null && row.workerId === req.user.id;

    let myApplication: { id: string; status: string; createdAt: Date } | null = null;
    if (!isOwnGig) {
      const [appRow] = await db
        .select({
          id: gigApplications.id,
          status: gigApplications.status,
          createdAt: gigApplications.createdAt,
        })
        .from(gigApplications)
        .where(
          and(
            eq(gigApplications.gigId, row.id),
            eq(gigApplications.workerId, req.user.id)
          )
        )
        .limit(1);
      if (appRow) {
        myApplication = appRow;
      }
    }

    let creatorPhone: string | null = null;
    // Phone only shown for OPEN gigs (not IN_PROGRESS) - will be shared via chat in V2
    if (effectiveStatus === "OPEN") {
      try {
        const supabaseAdmin = getSupabaseAdmin();
        const { data: authData } = await supabaseAdmin.auth.admin.getUserById(
          row.creatorId
        );
        creatorPhone = authData?.user?.phone ?? row.creatorFallbackPhone ?? null;
      } catch {
        creatorPhone = row.creatorFallbackPhone ?? null;
      }
    }

    res.status(200).json({
      success: true,
      data: {
        id: row.id,
        title: row.title,
        description: row.description,
        category: row.category,
        customCategory: row.customCategory,
        locationName: row.locationName,
        workDate: row.workDate,
        startTime: row.startTime,
        duration: row.duration,
        durationUnit: row.durationUnit,
        paymentType: row.paymentType,
        paymentAmount: row.paymentAmount,
        paymentTerms: row.paymentTerms,
        requiredSkills: row.requiredSkills,
        experience: row.experience,
        additionalInstructions: row.additionalInstructions,
        workTimezone: row.workTimezone,
        status: effectiveStatus,
        expiresAt: row.expiresAt,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        isOwnGig,
        isAssignedWorker,
        workerId: isOwnGig || isAssignedWorker ? row.workerId : null,
        ownerConfirmedAt: isOwnGig || isAssignedWorker ? row.ownerConfirmedAt : null,
        workerConfirmedAt: isOwnGig || isAssignedWorker ? row.workerConfirmedAt : null,
        completionRequestedBy:
          isOwnGig || isAssignedWorker ? row.completionRequestedBy : null,
        completedAt: row.completedAt,
        myApplication,
        creator: {
          id: row.creatorId,
          name: row.creatorName,
          profilePhotoUrl: row.creatorPhotoUrl ?? null,
          phone: creatorPhone,
        },
      },
    });
  } catch (err) {
    console.error("getGigById error:", err);
    res.status(500).json({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "Failed to load gig details." },
    });
  }
}
