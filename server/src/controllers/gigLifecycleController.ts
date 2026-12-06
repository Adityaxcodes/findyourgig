import type { Request, Response } from "express";
import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { gigApplications, gigs, users } from "../db/schema.js";

class LifecycleHttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

const uuidSchema = z.string().uuid("Invalid UUID format.");

const applySchema = z.object({
  note: z
    .string()
    .trim()
    .max(500, "Application note must be at most 500 characters.")
    .optional()
    .nullable(),
});

function resolveEffectiveStatus(status: string, expiresAt: Date): string {
  const now = new Date();
  if ((status === "OPEN" || status === "IN_PROGRESS") && expiresAt <= now) {
    return "EXPIRED";
  }
  return status;
}

/**
 * POST /api/gigs/:id/apply
 * Worker applies to an OPEN, non-expired gig. Idempotent if already applied.
 */
export async function applyToGig(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const gigIdParsed = uuidSchema.safeParse(req.params.id);
  if (!gigIdParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid gig ID." },
    });
    return;
  }

  const bodyParsed = applySchema.safeParse(req.body ?? {});
  if (!bodyParsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_PAYLOAD",
        message: bodyParsed.error.issues[0]?.message || "Invalid payload.",
      },
    });
    return;
  }

  const gigId = gigIdParsed.data;
  const workerId = req.user.id;

  try {
    const db = getDb();
    const [gig] = await db
      .select({
        id: gigs.id,
        creatorId: gigs.creatorId,
        status: gigs.status,
        expiresAt: gigs.expiresAt,
        deletedAt: gigs.deletedAt,
      })
      .from(gigs)
      .where(eq(gigs.id, gigId))
      .limit(1);

    if (!gig || gig.deletedAt !== null || gig.status === "DELETED") {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Gig not found." },
      });
      return;
    }

    if (gig.creatorId === workerId) {
      res.status(400).json({
        success: false,
        error: {
          code: "SELF_APPLY_FORBIDDEN",
          message: "You cannot apply to your own gig.",
        },
      });
      return;
    }

    const effectiveStatus = resolveEffectiveStatus(gig.status, gig.expiresAt);
    if (effectiveStatus !== "OPEN") {
      res.status(400).json({
        success: false,
        error: {
          code: "GIG_NOT_OPEN",
          message: `This gig is ${effectiveStatus.toLowerCase().replace("_", " ")} and not accepting applications.`,
        },
      });
      return;
    }

    const [existing] = await db
      .select()
      .from(gigApplications)
      .where(
        and(
          eq(gigApplications.gigId, gigId),
          eq(gigApplications.workerId, workerId)
        )
      )
      .limit(1);

    if (existing) {
      res.status(200).json({
        success: true,
        isNew: false,
        data: existing,
      });
      return;
    }

    const [created] = await db
      .insert(gigApplications)
      .values({
        gigId,
        workerId,
        note: bodyParsed.data.note || null,
        status: "PENDING",
      })
      .onConflictDoNothing({
        target: [gigApplications.gigId, gigApplications.workerId],
      })
      .returning();

    if (!created) {
      const [raced] = await db
        .select()
        .from(gigApplications)
        .where(
          and(
            eq(gigApplications.gigId, gigId),
            eq(gigApplications.workerId, workerId)
          )
        )
        .limit(1);
      res.status(200).json({ success: true, isNew: false, data: raced });
      return;
    }

    res.status(201).json({
      success: true,
      isNew: true,
      data: created,
    });
  } catch (err) {
    console.error("applyToGig error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to apply to gig." },
    });
  }
}

/**
 * GET /api/gigs/:id/applications
 * Lists applicants for a gig. Owner-only.
 */
export async function listGigApplications(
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

  const gigIdParsed = uuidSchema.safeParse(req.params.id);
  if (!gigIdParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid gig ID." },
    });
    return;
  }

  try {
    const db = getDb();
    const [gig] = await db
      .select({ id: gigs.id, creatorId: gigs.creatorId, deletedAt: gigs.deletedAt })
      .from(gigs)
      .where(eq(gigs.id, gigIdParsed.data))
      .limit(1);

    if (!gig || gig.deletedAt !== null) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Gig not found." },
      });
      return;
    }

    if (gig.creatorId !== req.user.id) {
      res.status(403).json({
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "Only the gig owner can view applications.",
        },
      });
      return;
    }

    const rows = await db
      .select({
        id: gigApplications.id,
        gigId: gigApplications.gigId,
        workerId: gigApplications.workerId,
        note: gigApplications.note,
        status: gigApplications.status,
        createdAt: gigApplications.createdAt,
        updatedAt: gigApplications.updatedAt,
        workerName: users.fullName,
        workerPhotoUrl: users.profilePhotoUrl,
      })
      .from(gigApplications)
      .innerJoin(users, eq(gigApplications.workerId, users.id))
      .where(eq(gigApplications.gigId, gig.id))
      .orderBy(desc(gigApplications.createdAt));

    res.status(200).json({
      success: true,
      data: rows.map((r) => ({
        id: r.id,
        gigId: r.gigId,
        workerId: r.workerId,
        note: r.note,
        status: r.status,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        worker: {
          id: r.workerId,
          fullName: r.workerName,
          profilePhotoUrl: r.workerPhotoUrl ?? null,
        },
      })),
    });
  } catch (err) {
    console.error("listGigApplications error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to load applications." },
    });
  }
}

/**
 * POST /api/gigs/:id/applications/:applicationId/accept
 * Owner accepts a pending applicant, assigning workerId and moving gig to IN_PROGRESS.
 */
export async function acceptApplication(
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

  const gigIdParsed = uuidSchema.safeParse(req.params.id);
  const appIdParsed = uuidSchema.safeParse(req.params.applicationId);
  if (!gigIdParsed.success || !appIdParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid gig or application ID." },
    });
    return;
  }

  const gigId = gigIdParsed.data;
  const applicationId = appIdParsed.data;
  const ownerId = req.user.id;

  try {
    const db = getDb();
    const outcome = await db.transaction(async (tx) => {
      // Acquire row-level lock on the target gig so concurrent accept requests
      // for the same gig serialize cleanly without blocking other gigs.
      await tx.execute(
        sql`SELECT id FROM public.gigs WHERE id = ${gigId} FOR UPDATE`
      );

      const [gig] = await tx
        .select()
        .from(gigs)
        .where(and(eq(gigs.id, gigId), isNull(gigs.deletedAt), ne(gigs.status, "DELETED")))
        .limit(1);

      if (!gig) {
        throw new LifecycleHttpError(404, "NOT_FOUND", "Gig not found.");
      }

      if (gig.creatorId !== ownerId) {
        throw new LifecycleHttpError(
          403,
          "FORBIDDEN",
          "Only the gig owner can accept an applicant."
        );
      }

      const [application] = await tx
        .select()
        .from(gigApplications)
        .where(
          and(
            eq(gigApplications.id, applicationId),
            eq(gigApplications.gigId, gigId)
          )
        )
        .limit(1);

      if (!application) {
        throw new LifecycleHttpError(404, "NOT_FOUND", "Application not found.");
      }

      // Idempotent if already accepted for this gig
      if (
        application.status === "ACCEPTED" &&
        gig.workerId === application.workerId &&
        gig.status === "IN_PROGRESS"
      ) {
        return { idempotent: true, data: { gig, application } };
      }

      const effectiveStatus = resolveEffectiveStatus(gig.status, gig.expiresAt);
      if (effectiveStatus !== "OPEN") {
        throw new LifecycleHttpError(
          409,
          "INVALID_TRANSITION",
          `Cannot accept an applicant because the gig is ${effectiveStatus.toLowerCase().replace("_", " ")}.`
        );
      }

      if (application.status !== "PENDING") {
        throw new LifecycleHttpError(
          409,
          "INVALID_APPLICATION_STATUS",
          "Only pending applications can be accepted."
        );
      }

      const now = new Date();
      const [acceptedApp] = await tx
        .update(gigApplications)
        .set({ status: "ACCEPTED", updatedAt: now })
        .where(
          and(
            eq(gigApplications.id, applicationId),
            eq(gigApplications.gigId, gigId),
            eq(gigApplications.status, "PENDING")
          )
        )
        .returning();

      if (!acceptedApp) {
        throw new LifecycleHttpError(
          409,
          "CONFLICT",
          "Application is no longer pending."
        );
      }

      await tx
        .update(gigApplications)
        .set({ status: "DECLINED", updatedAt: now })
        .where(
          and(
            eq(gigApplications.gigId, gigId),
            ne(gigApplications.id, applicationId),
            eq(gigApplications.status, "PENDING")
          )
        );

      const [updatedGig] = await tx
        .update(gigs)
        .set({
          workerId: application.workerId,
          status: "IN_PROGRESS",
          isListed: false,
          updatedAt: now,
        })
        .where(and(eq(gigs.id, gigId), eq(gigs.status, "OPEN")))
        .returning();

      if (!updatedGig) {
        throw new LifecycleHttpError(
          409,
          "CONFLICT",
          "Gig is no longer open for acceptance."
        );
      }

      return { idempotent: false, data: { gig: updatedGig, application: acceptedApp } };
    });

    res.status(200).json({
      success: true,
      data: outcome.data,
      ...(outcome.idempotent
        ? {}
        : { message: "Worker accepted. Gig is now In Progress." }),
    });
  } catch (err) {
    if (err instanceof LifecycleHttpError) {
      res.status(err.status).json({
        success: false,
        error: { code: err.code, message: err.message },
      });
      return;
    }
    console.error("acceptApplication error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to accept applicant." },
    });
  }
}

/**
 * POST /api/gigs/:id/confirm-completion
 * Two-party completion confirmation:
 * - Only the gig owner (creatorId) or assigned worker (workerId) can call this.
 * - Gig must be IN_PROGRESS with a valid assigned workerId.
 * - Sets ownerConfirmedAt or workerConfirmedAt.
 * - Transitions gig to COMPLETED only once BOTH confirmations are recorded.
 * - Idempotent on repeated calls.
 */
export async function confirmGigCompletion(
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

  const gigIdParsed = uuidSchema.safeParse(req.params.id);
  if (!gigIdParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid gig ID." },
    });
    return;
  }

  const gigId = gigIdParsed.data;
  const userId = req.user.id;

  try {
    const db = getDb();
    const outcome = await db.transaction(async (tx) => {
      // Lock the gig row so concurrent creator/worker confirmations serialize
      // and never overwrite each other's confirmation timestamp.
      await tx.execute(
        sql`SELECT id FROM public.gigs WHERE id = ${gigId} FOR UPDATE`
      );

      const [gig] = await tx
        .select()
        .from(gigs)
        .where(and(eq(gigs.id, gigId), isNull(gigs.deletedAt), ne(gigs.status, "DELETED")))
        .limit(1);

      if (!gig) {
        throw new LifecycleHttpError(404, "NOT_FOUND", "Gig not found.");
      }

      const isOwner = gig.creatorId === userId;
      const isWorker = gig.workerId !== null && gig.workerId === userId;

      if (!isOwner && !isWorker) {
        throw new LifecycleHttpError(
          403,
          "FORBIDDEN",
          "Only the gig owner or assigned worker can confirm completion."
        );
      }

      if (gig.status === "COMPLETED") {
        return {
          data: gig,
          message: "Gig completion has already been confirmed by both parties.",
        };
      }

      if (gig.status !== "IN_PROGRESS" || !gig.workerId) {
        throw new LifecycleHttpError(
          409,
          "INVALID_TRANSITION",
          gig.status !== "IN_PROGRESS"
            ? `Cannot complete a gig with status ${gig.status}.`
            : "A worker must be assigned before completion can be confirmed."
        );
      }

      const now = new Date();
      const nextOwnerConfirmedAt = isOwner
        ? gig.ownerConfirmedAt ?? now
        : gig.ownerConfirmedAt;
      const nextWorkerConfirmedAt = isWorker
        ? gig.workerConfirmedAt ?? now
        : gig.workerConfirmedAt;
      const bothConfirmed =
        nextOwnerConfirmedAt !== null && nextWorkerConfirmedAt !== null;

      const [updated] = await tx
        .update(gigs)
        .set({
          ownerConfirmedAt: nextOwnerConfirmedAt,
          workerConfirmedAt: nextWorkerConfirmedAt,
          completionRequestedBy: gig.completionRequestedBy ?? userId,
          status: bothConfirmed ? "COMPLETED" : "IN_PROGRESS",
          completedAt: bothConfirmed ? gig.completedAt ?? now : null,
          isListed: false,
          updatedAt: now,
        })
        .where(eq(gigs.id, gig.id))
        .returning();

      return {
        data: updated,
        message: bothConfirmed
          ? "Completion confirmed by both parties. Gig is now completed."
          : "Your completion confirmation is recorded. Waiting for the other participant to confirm.",
      };
    });

    res.status(200).json({
      success: true,
      data: outcome.data,
      message: outcome.message,
    });
  } catch (err) {
    if (err instanceof LifecycleHttpError) {
      res.status(err.status).json({
        success: false,
        error: { code: err.code, message: err.message },
      });
      return;
    }
    console.error("confirmGigCompletion error:", err);
    res.status(500).json({
      success: false,
      error: {
        code: "SERVER_ERROR",
        message: "Failed to confirm gig completion.",
      },
    });
  }
}

/**
 * GET /api/gigs/assigned/mine
 * Returns the authenticated worker's applications and assigned gigs.
 */
export async function getMyAssignedGigs(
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

  const workerId = req.user.id;

  try {
    const db = getDb();
    const apps = await db
      .select({
        applicationId: gigApplications.id,
        applicationStatus: gigApplications.status,
        note: gigApplications.note,
        appliedAt: gigApplications.createdAt,
        gigId: gigs.id,
        title: gigs.title,
        category: gigs.category,
        customCategory: gigs.customCategory,
        locationName: gigs.locationName,
        workDate: gigs.workDate,
        startTime: gigs.startTime,
        duration: gigs.duration,
        durationUnit: gigs.durationUnit,
        paymentType: gigs.paymentType,
        paymentAmount: gigs.paymentAmount,
        status: gigs.status,
        expiresAt: gigs.expiresAt,
        creatorId: gigs.creatorId,
        workerId: gigs.workerId,
        ownerConfirmedAt: gigs.ownerConfirmedAt,
        workerConfirmedAt: gigs.workerConfirmedAt,
        completedAt: gigs.completedAt,
        deletedAt: gigs.deletedAt,
      })
      .from(gigApplications)
      .innerJoin(gigs, eq(gigApplications.gigId, gigs.id))
      .where(
        and(
          eq(gigApplications.workerId, workerId),
          isNull(gigs.deletedAt),
          ne(gigs.status, "DELETED")
        )
      )
      .orderBy(desc(gigApplications.updatedAt));

    const creatorIds = Array.from(new Set(apps.map((a) => a.creatorId)));
    const owners =
      creatorIds.length > 0
        ? await db
            .select({
              id: users.id,
              fullName: users.fullName,
              profilePhotoUrl: users.profilePhotoUrl,
            })
            .from(users)
            .where(inArray(users.id, creatorIds))
        : [];
    const ownerMap = new Map(owners.map((o) => [o.id, o]));

    res.status(200).json({
      success: true,
      data: apps.map((a) => ({
        applicationId: a.applicationId,
        applicationStatus: a.applicationStatus,
        note: a.note,
        appliedAt: a.appliedAt,
        gig: {
          id: a.gigId,
          title: a.title,
          category: a.category,
          customCategory: a.customCategory,
          locationName: a.locationName,
          workDate: a.workDate,
          startTime: a.startTime,
          duration: a.duration,
          durationUnit: a.durationUnit,
          paymentType: a.paymentType,
          paymentAmount: a.paymentAmount,
          status: resolveEffectiveStatus(a.status, a.expiresAt),
          creatorId: a.creatorId,
          workerId: a.workerId,
          ownerConfirmedAt: a.ownerConfirmedAt,
          workerConfirmedAt: a.workerConfirmedAt,
          completedAt: a.completedAt,
          owner: ownerMap.get(a.creatorId) ?? {
            id: a.creatorId,
            fullName: "Gig Owner",
            profilePhotoUrl: null,
          },
        },
      })),
    });
  } catch (err) {
    console.error("getMyAssignedGigs error:", err);
    res.status(500).json({
      success: false,
      error: {
        code: "SERVER_ERROR",
        message: "Failed to load your assigned gigs.",
      },
    });
  }
}
