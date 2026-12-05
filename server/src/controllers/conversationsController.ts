import type { Request, Response } from "express";
import { and, desc, eq, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { conversations, gigs, messages, userBlocks, users } from "../db/schema.js";
import { getBlockRelationship } from "./safetyController.js";

const uuidSchema = z.string().uuid("Invalid UUID format.");

const createConversationSchema = z.object({
  gigId: z.string().uuid("Invalid gigId format."),
});

const sendMessageSchema = z.object({
  body: z
    .string({ error: "Message body must be a string." })
    .transform((val) => val.trim())
    .refine((val) => val.length >= 1, {
      message: "Message body cannot be empty.",
    })
    .refine((val) => val.length <= 2000, {
      message: "Message body cannot exceed 2,000 characters.",
    }),
});

const listMessagesQuerySchema = z.object({
  cursor: z.string().uuid("Invalid cursor format.").optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1, "Limit must be at least 1.")
    .max(100, "Limit cannot exceed 100.")
    .default(30),
});

function resolveEffectiveGigStatus(status: string, expiresAt: Date): string {
  const now = new Date();
  if ((status === "OPEN" || status === "IN_PROGRESS") && expiresAt <= now) {
    return "EXPIRED";
  }
  return status;
}

function getIneligibleGigReason(effectiveStatus: string): string {
  switch (effectiveStatus) {
    case "CLOSED":
      return "This gig has been closed by the creator and is no longer accepting new conversations.";
    case "EXPIRED":
      return "This gig has expired and is no longer accepting new conversations.";
    case "COMPLETED":
      return "This gig has already been completed and is no longer accepting new conversations.";
    case "REMOVED":
      return "This gig has been removed from discovery and is no longer accepting new conversations.";
    case "DELETED":
      return "This gig is no longer available.";
    default:
      return "This gig is not eligible for new conversations.";
  }
}

async function buildConversationSummary(
  conversationId: string,
  currentUserId: string
) {
  const db = getDb();
  const [conv] = await db
    .select({
      id: conversations.id,
      gigId: conversations.gigId,
      creatorId: conversations.creatorId,
      workerId: conversations.workerId,
      createdAt: conversations.createdAt,
      updatedAt: conversations.updatedAt,
      lastMessageAt: conversations.lastMessageAt,
      gigTitle: gigs.title,
      gigStatus: gigs.status,
      gigPaymentType: gigs.paymentType,
      gigPaymentAmount: gigs.paymentAmount,
      gigExpiresAt: gigs.expiresAt,
      gigDeletedAt: gigs.deletedAt,
    })
    .from(conversations)
    .innerJoin(gigs, eq(conversations.gigId, gigs.id))
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (!conv) return null;

  const isCreator = conv.creatorId === currentUserId;
  const otherUserId = isCreator ? conv.workerId : conv.creatorId;

  const [otherUser] = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      profilePhotoUrl: users.profilePhotoUrl,
    })
    .from(users)
    .where(eq(users.id, otherUserId))
    .limit(1);

  const [lastMsg] = await db
    .select({
      id: messages.id,
      senderId: messages.senderId,
      body: messages.body,
      createdAt: messages.createdAt,
      readAt: messages.readAt,
    })
    .from(messages)
    .where(eq(messages.conversationId, conv.id))
    .orderBy(desc(messages.createdAt), desc(messages.id))
    .limit(1);

  const [unreadRow] = await db
    .select({
      count: sql<number>`count(*)::int`,
    })
    .from(messages)
    .where(
      and(
        eq(messages.conversationId, conv.id),
        ne(messages.senderId, currentUserId),
        isNull(messages.readAt)
      )
    );

  const effectiveGigStatus =
    conv.gigDeletedAt !== null
      ? "DELETED"
      : resolveEffectiveGigStatus(conv.gigStatus, conv.gigExpiresAt);

  const blockRel = await getBlockRelationship(currentUserId, otherUserId);

  return {
    id: conv.id,
    gigId: conv.gigId,
    gigTitle: conv.gigTitle,
    gigStatus: effectiveGigStatus,
    gigPaymentType: conv.gigPaymentType,
    gigPaymentAmount: conv.gigPaymentAmount,
    creatorId: conv.creatorId,
    workerId: conv.workerId,
    currentUserRole: isCreator ? ("creator" as const) : ("worker" as const),
    isBlockedByMe: blockRel.isBlockedByA,
    isBlockedEitherWay: blockRel.isBlockedEitherWay,
    otherParticipant: otherUser
      ? {
          id: otherUser.id,
          fullName: otherUser.fullName,
          profilePhotoUrl: otherUser.profilePhotoUrl ?? null,
        }
      : {
          id: otherUserId,
          fullName: "FindYourGig User",
          profilePhotoUrl: null,
        },
    lastMessage: lastMsg ?? null,
    lastActivityAt: conv.lastMessageAt ?? conv.createdAt,
    unreadCount: unreadRow?.count ?? 0,
    createdAt: conv.createdAt,
    updatedAt: conv.updatedAt,
  };
}

/**
 * POST /api/conversations
 * Creates a conversation for an eligible gig (worker = req.user.id, creator = gig.creatorId)
 * or returns the existing conversation if one already exists.
 */
export async function createOrGetConversation(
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

  const parsed = createConversationSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_PAYLOAD",
        message: parsed.error.issues[0]?.message || "Invalid request payload.",
      },
    });
    return;
  }

  const workerId = req.user.id;
  const { gigId } = parsed.data;

  try {
    const db = getDb();

    // 1. Retrieve the gig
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
        error: { code: "NOT_FOUND", message: "Gig not found or no longer available." },
      });
      return;
    }

    // 2. Verify worker is not the creator
    if (gig.creatorId === workerId) {
      res.status(400).json({
        success: false,
        error: {
          code: "SELF_CONVERSATION_FORBIDDEN",
          message: "You cannot start a conversation on your own gig.",
        },
      });
      return;
    }

    // 3. Check whether a conversation already exists for (gigId, creatorId, workerId)
    const [existing] = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        and(
          eq(conversations.gigId, gig.id),
          eq(conversations.creatorId, gig.creatorId),
          eq(conversations.workerId, workerId)
        )
      )
      .limit(1);

    if (existing) {
      const summary = await buildConversationSummary(existing.id, workerId);
      res.status(200).json({
        success: true,
        isNew: false,
        data: summary,
      });
      return;
    }

    // 4. Verify neither user has blocked the other
    const blockRel = await getBlockRelationship(workerId, gig.creatorId);
    if (blockRel.isBlockedEitherWay) {
      res.status(403).json({
        success: false,
        error: {
          code: "USER_BLOCKED",
          message:
            "Unable to start conversation because one of the users has blocked the other.",
        },
      });
      return;
    }

    // 5. Verify gig eligibility for NEW conversations using existing lifecycle rules
    const effectiveStatus = resolveEffectiveGigStatus(gig.status, gig.expiresAt);
    if (effectiveStatus !== "OPEN" && effectiveStatus !== "IN_PROGRESS") {
      res.status(400).json({
        success: false,
        error: {
          code: "GIG_INELIGIBLE",
          message: getIneligibleGigReason(effectiveStatus),
        },
      });
      return;
    }

    // 5. Insert new conversation (handle concurrent insert race with onConflictDoNothing)
    const [inserted] = await db
      .insert(conversations)
      .values({
        gigId: gig.id,
        creatorId: gig.creatorId,
        workerId,
      })
      .onConflictDoNothing({
        target: [conversations.gigId, conversations.creatorId, conversations.workerId],
      })
      .returning({ id: conversations.id });

    let conversationId = inserted?.id;
    const isNew = Boolean(inserted);

    if (!conversationId) {
      const [raced] = await db
        .select({ id: conversations.id })
        .from(conversations)
        .where(
          and(
            eq(conversations.gigId, gig.id),
            eq(conversations.creatorId, gig.creatorId),
            eq(conversations.workerId, workerId)
          )
        )
        .limit(1);
      conversationId = raced?.id;
    }

    if (!conversationId) {
      res.status(500).json({
        success: false,
        error: {
          code: "CREATE_FAILED",
          message: "Failed to create conversation.",
        },
      });
      return;
    }

    const summary = await buildConversationSummary(conversationId, workerId);
    res.status(isNew ? 201 : 200).json({
      success: true,
      isNew,
      data: summary,
    });
  } catch (err) {
    console.error("createOrGetConversation error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to start conversation." },
    });
  }
}

/**
 * GET /api/conversations
 * Returns all conversations where the authenticated user is a participant,
 * ordered by latest activity descending.
 */
export async function listConversations(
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

  const userId = req.user.id;

  try {
    const db = getDb();

    const rows = await db
      .select({
        id: conversations.id,
        gigId: conversations.gigId,
        creatorId: conversations.creatorId,
        workerId: conversations.workerId,
        createdAt: conversations.createdAt,
        updatedAt: conversations.updatedAt,
        lastMessageAt: conversations.lastMessageAt,
        gigTitle: gigs.title,
        gigStatus: gigs.status,
        gigPaymentType: gigs.paymentType,
        gigPaymentAmount: gigs.paymentAmount,
        gigExpiresAt: gigs.expiresAt,
        gigDeletedAt: gigs.deletedAt,
      })
      .from(conversations)
      .innerJoin(gigs, eq(conversations.gigId, gigs.id))
      .where(
        or(
          eq(conversations.creatorId, userId),
          eq(conversations.workerId, userId)
        )
      )
      .orderBy(
        desc(sql`COALESCE(${conversations.lastMessageAt}, ${conversations.createdAt})`),
        desc(conversations.id)
      );

    if (rows.length === 0) {
      res.status(200).json({
        success: true,
        data: [],
      });
      return;
    }

    const convIds = rows.map((r) => r.id);
    const otherUserIds = Array.from(
      new Set(rows.map((r) => (r.creatorId === userId ? r.workerId : r.creatorId)))
    );

    // Fetch public profiles of other participants
    const otherUsers = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        profilePhotoUrl: users.profilePhotoUrl,
      })
      .from(users)
      .where(inArray(users.id, otherUserIds));

    const userMap = new Map(otherUsers.map((u) => [u.id, u]));

    // Fetch unread counts per conversation for current user
    const unreadRows = await db
      .select({
        conversationId: messages.conversationId,
        count: sql<number>`count(*)::int`,
      })
      .from(messages)
      .where(
        and(
          inArray(messages.conversationId, convIds),
          ne(messages.senderId, userId),
          isNull(messages.readAt)
        )
      )
      .groupBy(messages.conversationId);

    const unreadMap = new Map(
      unreadRows.map((r) => [r.conversationId, r.count])
    );

    // Fetch latest message per conversation using DISTINCT ON
    const lastMessages = await db.execute<{
      id: string;
      conversation_id: string;
      sender_id: string;
      body: string;
      created_at: Date | string;
      read_at: Date | string | null;
    }>(sql`
      SELECT DISTINCT ON (m.conversation_id)
        m.id,
        m.conversation_id,
        m.sender_id,
        m.body,
        m.created_at,
        m.read_at
      FROM messages m
      WHERE m.conversation_id IN (${sql.join(
        convIds.map((id) => sql`${id}::uuid`),
        sql`, `
      )})
      ORDER BY m.conversation_id, m.created_at DESC, m.id DESC
    `);

    const lastMessageMap = new Map(
      lastMessages.map((m) => [
        m.conversation_id,
        {
          id: m.id,
          senderId: m.sender_id,
          body: m.body,
          createdAt: m.created_at,
          readAt: m.read_at,
        },
      ])
    );

    const blockRows = await db
      .select({
        blockerId: userBlocks.blockerId,
        blockedId: userBlocks.blockedId,
      })
      .from(userBlocks)
      .where(or(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, userId)));

    const blockedByMeSet = new Set(
      blockRows.filter((b) => b.blockerId === userId).map((b) => b.blockedId)
    );
    const blockedMeSet = new Set(
      blockRows.filter((b) => b.blockedId === userId).map((b) => b.blockerId)
    );

    const result = rows.map((conv) => {
      const isCreator = conv.creatorId === userId;
      const otherId = isCreator ? conv.workerId : conv.creatorId;
      const other = userMap.get(otherId);
      const effectiveGigStatus =
        conv.gigDeletedAt !== null
          ? "DELETED"
          : resolveEffectiveGigStatus(conv.gigStatus, conv.gigExpiresAt);
      const isBlockedByMe = blockedByMeSet.has(otherId);
      const isBlockedEitherWay = isBlockedByMe || blockedMeSet.has(otherId);

      return {
        id: conv.id,
        gigId: conv.gigId,
        gigTitle: conv.gigTitle,
        gigStatus: effectiveGigStatus,
        gigPaymentType: conv.gigPaymentType,
        gigPaymentAmount: conv.gigPaymentAmount,
        creatorId: conv.creatorId,
        workerId: conv.workerId,
        currentUserRole: isCreator ? ("creator" as const) : ("worker" as const),
        isBlockedByMe,
        isBlockedEitherWay,
        otherParticipant: other
          ? {
              id: other.id,
              fullName: other.fullName,
              profilePhotoUrl: other.profilePhotoUrl ?? null,
            }
          : {
              id: otherId,
              fullName: "FindYourGig User",
              profilePhotoUrl: null,
            },
        lastMessage: lastMessageMap.get(conv.id) ?? null,
        lastActivityAt: conv.lastMessageAt ?? conv.createdAt,
        unreadCount: unreadMap.get(conv.id) ?? 0,
        createdAt: conv.createdAt,
        updatedAt: conv.updatedAt,
      };
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    console.error("listConversations error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to load conversations." },
    });
  }
}

/**
 * GET /api/conversations/:conversationId
 * Returns metadata for a single conversation if the authenticated user is a participant.
 */
export async function getConversationById(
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

  const idParsed = uuidSchema.safeParse(req.params.conversationId);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid conversation ID." },
    });
    return;
  }

  try {
    const summary = await buildConversationSummary(idParsed.data, req.user.id);
    if (!summary) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Conversation not found." },
      });
      return;
    }

    if (
      summary.creatorId !== req.user.id &&
      summary.workerId !== req.user.id
    ) {
      res.status(403).json({
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "You do not have access to this conversation.",
        },
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (err) {
    console.error("getConversationById error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to load conversation." },
    });
  }
}

/**
 * GET /api/conversations/:conversationId/messages
 * Returns chronological message history with cursor-based pagination.
 */
export async function getConversationMessages(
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

  const idParsed = uuidSchema.safeParse(req.params.conversationId);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid conversation ID." },
    });
    return;
  }

  const queryParsed = listMessagesQuerySchema.safeParse(req.query);
  if (!queryParsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_QUERY",
        message: queryParsed.error.issues[0]?.message || "Invalid query parameters.",
      },
    });
    return;
  }

  const conversationId = idParsed.data;
  const userId = req.user.id;
  const { cursor, limit } = queryParsed.data;

  try {
    const db = getDb();

    // Verify conversation exists and user is a participant
    const [conv] = await db
      .select({
        id: conversations.id,
        creatorId: conversations.creatorId,
        workerId: conversations.workerId,
      })
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);

    if (!conv) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Conversation not found." },
      });
      return;
    }

    if (conv.creatorId !== userId && conv.workerId !== userId) {
      res.status(403).json({
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "You do not have access to this conversation.",
        },
      });
      return;
    }

    let cursorCondition = undefined;
    if (cursor) {
      const [cursorMsg] = await db
        .select({
          id: messages.id,
          createdAt: messages.createdAt,
        })
        .from(messages)
        .where(
          and(
            eq(messages.id, cursor),
            eq(messages.conversationId, conversationId)
          )
        )
        .limit(1);

      if (!cursorMsg) {
        res.status(400).json({
          success: false,
          error: {
            code: "INVALID_CURSOR",
            message: "Cursor message not found in this conversation.",
          },
        });
        return;
      }

      cursorCondition = or(
        lt(messages.createdAt, cursorMsg.createdAt),
        and(
          eq(messages.createdAt, cursorMsg.createdAt),
          lt(messages.id, cursorMsg.id)
        )
      );
    }

    const rowsDesc = await db
      .select({
        id: messages.id,
        conversationId: messages.conversationId,
        senderId: messages.senderId,
        body: messages.body,
        createdAt: messages.createdAt,
        readAt: messages.readAt,
      })
      .from(messages)
      .where(
        cursorCondition
          ? and(eq(messages.conversationId, conversationId), cursorCondition)
          : eq(messages.conversationId, conversationId)
      )
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(limit + 1);

    const hasMore = rowsDesc.length > limit;
    const pageRowsDesc = hasMore ? rowsDesc.slice(0, limit) : rowsDesc;
    const chronologicalMessages = [...pageRowsDesc].reverse();
    const nextCursor =
      hasMore && chronologicalMessages.length > 0
        ? chronologicalMessages[0]!.id
        : null;

    res.status(200).json({
      success: true,
      data: {
        messages: chronologicalMessages,
        nextCursor,
        hasMore,
      },
    });
  } catch (err) {
    console.error("getConversationMessages error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to load messages." },
    });
  }
}

/**
 * POST /api/conversations/:conversationId/messages
 * Sends a text message in the conversation.
 * Sender ID is always derived from req.user.id.
 */
export async function sendMessage(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
    return;
  }

  const idParsed = uuidSchema.safeParse(req.params.conversationId);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid conversation ID." },
    });
    return;
  }

  const bodyParsed = sendMessageSchema.safeParse(req.body ?? {});
  if (!bodyParsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_MESSAGE",
        message: bodyParsed.error.issues[0]?.message || "Invalid message body.",
      },
    });
    return;
  }

  const conversationId = idParsed.data;
  const senderId = req.user.id;
  const trimmedBody = bodyParsed.data.body;

  try {
    const db = getDb();

    const [conv] = await db
      .select({
        id: conversations.id,
        creatorId: conversations.creatorId,
        workerId: conversations.workerId,
      })
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);

    if (!conv) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Conversation not found." },
      });
      return;
    }

    if (conv.creatorId !== senderId && conv.workerId !== senderId) {
      res.status(403).json({
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "You are not a participant in this conversation.",
        },
      });
      return;
    }

    const blockRel = await getBlockRelationship(conv.creatorId, conv.workerId);
    if (blockRel.isBlockedEitherWay) {
      res.status(403).json({
        success: false,
        error: {
          code: "USER_BLOCKED",
          message:
            "Messaging is unavailable because one of the participants has blocked the other.",
        },
      });
      return;
    }

    const savedMessage = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(messages)
        .values({
          conversationId,
          senderId,
          body: trimmedBody,
        })
        .returning({
          id: messages.id,
          conversationId: messages.conversationId,
          senderId: messages.senderId,
          body: messages.body,
          createdAt: messages.createdAt,
          readAt: messages.readAt,
        });

      if (!inserted) {
        throw new Error("Message insert returned no row.");
      }

      await tx
        .update(conversations)
        .set({
          lastMessageAt: inserted.createdAt,
          updatedAt: inserted.createdAt,
        })
        .where(eq(conversations.id, conversationId));

      return inserted;
    });

    res.status(201).json({
      success: true,
      data: savedMessage,
    });
  } catch (err) {
    console.error("sendMessage error:", err);
    res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Failed to send message." },
    });
  }
}

/**
 * POST /api/conversations/:conversationId/read
 * Marks all incoming unread messages in the conversation as read for the authenticated participant.
 * Idempotent.
 */
export async function markConversationRead(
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

  const idParsed = uuidSchema.safeParse(req.params.conversationId);
  if (!idParsed.success) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_ID", message: "Invalid conversation ID." },
    });
    return;
  }

  const conversationId = idParsed.data;
  const userId = req.user.id;

  try {
    const db = getDb();

    const [conv] = await db
      .select({
        id: conversations.id,
        creatorId: conversations.creatorId,
        workerId: conversations.workerId,
      })
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);

    if (!conv) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Conversation not found." },
      });
      return;
    }

    if (conv.creatorId !== userId && conv.workerId !== userId) {
      res.status(403).json({
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "You do not have access to this conversation.",
        },
      });
      return;
    }

    const readAt = new Date();
    const updatedRows = await db
      .update(messages)
      .set({ readAt })
      .where(
        and(
          eq(messages.conversationId, conversationId),
          ne(messages.senderId, userId),
          isNull(messages.readAt)
        )
      )
      .returning({ id: messages.id });

    res.status(200).json({
      success: true,
      data: {
        conversationId,
        markedCount: updatedRows.length,
        readAt: readAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("markConversationRead error:", err);
    res.status(500).json({
      success: false,
      error: {
        code: "SERVER_ERROR",
        message: "Failed to mark messages as read.",
      },
    });
  }
}
