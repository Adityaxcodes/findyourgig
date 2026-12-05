import type { Request, Response } from "express";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { userBlocks, userReports, users } from "../db/schema.js";

const uuidSchema = z.string().uuid("Invalid UUID format.");

const blockSchema = z.object({
  targetUserId: z.string().uuid("Invalid targetUserId."),
});

export const REPORT_REASONS = [
  "SPAM",
  "FRAUD",
  "HARASSMENT",
  "INAPPROPRIATE_BEHAVIOUR",
  "OTHER",
] as const;

const reportSchema = z.object({
  reportedUserId: z.string().uuid("Invalid reportedUserId."),
  reason: z.enum(REPORT_REASONS, { error: "Invalid report reason." }),
  description: z
    .string()
    .trim()
    .max(500, "Report description must be at most 500 characters.")
    .optional()
    .nullable(),
  gigId: z.string().uuid("Invalid gigId.").optional().nullable(),
  conversationId: z.string().uuid("Invalid conversationId.").optional().nullable(),
});

/**
 * Shared helper: checks whether either user has blocked the other.
 */
export async function getBlockRelationship(
  userAId: string,
  userBId: string
): Promise<{
  isBlockedByA: boolean;
  isBlockedByB: boolean;
  isBlockedEitherWay: boolean;
}> {
  const db = getDb();
  const rows = await db
    .select({
      blockerId: userBlocks.blockerId,
      blockedId: userBlocks.blockedId,
    })
    .from(userBlocks)
    .where(
      or(
        and(eq(userBlocks.blockerId, userAId), eq(userBlocks.blockedId, userBId)),
        and(eq(userBlocks.blockerId, userBId), eq(userBlocks.blockedId, userAId))
      )
    );

  const isBlockedByA = rows.some(
    (r) => r.blockerId === userAId && r.blockedId === userBId
  );
  const isBlockedByB = rows.some(
    (r) => r.blockerId === userBId && r.blockedId === userAId
  );

  return {
    isBlockedByA,
    isBlockedByB,
    isBlockedEitherWay: isBlockedByA || isBlockedByB,
  };
}

/**
 * POST /api/safety/blocks
 * Blocks another user. Idempotent; prevents self-blocking.
 */
export async function blockUser(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const parsed = blockSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_PAYLOAD",
        message: parsed.error.issues[0]?.message || "Invalid payload.",
      },
    });
    return;
  }

  const blockerId = req.user.id;
  const { targetUserId } = parsed.data;

  if (blockerId === targetUserId) {
    res.status(400).json({
      success: false,
      error: { code: "SELF_BLOCK_FORBIDDEN", message: "You cannot block yourself." },
    });
    return;
  }

  try {
    const db = getDb();
    const [target] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    if (!target) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "User not found." },
      });
      return;
    }

    await db
      .insert(userBlocks)
      .values({
        blockerId,
        blockedId: targetUserId,
      })
      .onConflictDoNothing({
        target: [userBlocks.blockerId, userBlocks.blockedId],
      });

    res.status(200).json({
      success: true,
      data: { blockedUserId: targetUserId, isBlockedByMe: true },
    });
  } catch (err) {
    console.error("blockUser error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to block user." },
    });
  }
}

/**
 * DELETE /api/safety/blocks/:targetUserId
 * Unblocks a user previously blocked by the authenticated user.
 */
export async function unblockUser(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const idParsed = uuidSchema.safeParse(req.params.targetUserId);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid user ID." },
    });
    return;
  }

  try {
    const db = getDb();
    await db
      .delete(userBlocks)
      .where(
        and(
          eq(userBlocks.blockerId, req.user.id),
          eq(userBlocks.blockedId, idParsed.data)
        )
      );

    res.status(200).json({
      success: true,
      data: { unblockedUserId: idParsed.data, isBlockedByMe: false },
    });
  } catch (err) {
    console.error("unblockUser error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to unblock user." },
    });
  }
}

/**
 * GET /api/safety/blocks/status/:targetUserId
 * Returns whether the current user has blocked targetUserId or vice versa.
 * Never exposes anyone else's block list.
 */
export async function getBlockStatus(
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

  const idParsed = uuidSchema.safeParse(req.params.targetUserId);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid user ID." },
    });
    return;
  }

  try {
    const rel = await getBlockRelationship(req.user.id, idParsed.data);
    res.status(200).json({
      success: true,
      data: {
        isBlockedByMe: rel.isBlockedByA,
        isBlockedEitherWay: rel.isBlockedEitherWay,
      },
    });
  } catch (err) {
    console.error("getBlockStatus error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to check block status." },
    });
  }
}

/**
 * POST /api/safety/reports
 * Submits a user report. Private moderation status is not exposed to ordinary users.
 */
export async function submitReport(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const parsed = reportSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_PAYLOAD",
        message: parsed.error.issues[0]?.message || "Invalid report payload.",
      },
    });
    return;
  }

  const reporterId = req.user.id;
  const { reportedUserId, reason, description, gigId, conversationId } = parsed.data;

  if (reporterId === reportedUserId) {
    res.status(400).json({
      success: false,
      error: { code: "SELF_REPORT_FORBIDDEN", message: "You cannot report yourself." },
    });
    return;
  }

  try {
    const db = getDb();
    const [target] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, reportedUserId))
      .limit(1);

    if (!target) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Reported user not found." },
      });
      return;
    }

    await db.insert(userReports).values({
      reporterId,
      reportedUserId,
      gigId: gigId ?? null,
      conversationId: conversationId ?? null,
      reason,
      description: description && description.length > 0 ? description : null,
      status: "pending",
    });

    res.status(201).json({
      success: true,
      message: "Your report has been submitted for review.",
    });
  } catch (err) {
    console.error("submitReport error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to submit report." },
    });
  }
}
