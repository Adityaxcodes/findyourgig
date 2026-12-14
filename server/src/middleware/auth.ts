import type { NextFunction, Request, Response } from "express";
import { and, eq, isNotNull } from "drizzle-orm";
import { getSupabaseAdmin } from "../config/supabase.js";
import { getDb } from "../db/index.js";
import { oauthEmailVerifications } from "../db/schema.js";

export interface AuthenticatedUser {
  id: string;
  phone: string | null;
  email: string | null;
  userMetadata: Record<string, unknown>;
  sessionId: string | null;
  isOAuthSession: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function decodeSupabaseJwtClaims(token: string): {
  sessionId: string | null;
  amrMethods: string[];
} {
  try {
    const parts = token.split(".");
    if (parts.length < 2 || !parts[1]) {
      return { sessionId: null, amrMethods: [] };
    }
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8")
    ) as {
      session_id?: unknown;
      amr?: Array<{ method?: unknown }>;
    };

    const sessionId =
      typeof payload.session_id === "string" && payload.session_id.trim()
        ? payload.session_id.trim()
        : null;

    const amrMethods = Array.isArray(payload.amr)
      ? payload.amr
          .map((entry) =>
            typeof entry?.method === "string" ? entry.method.toLowerCase() : ""
          )
          .filter(Boolean)
      : [];

    return { sessionId, amrMethods };
  } catch {
    return { sessionId: null, amrMethods: [] };
  }
}

async function authenticateRequest(
  req: Request,
  res: Response
): Promise<AuthenticatedUser | null> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      error: "Unauthorized: Missing or malformed Authorization header.",
    });
    return null;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({
      success: false,
      error: "Unauthorized: Empty bearer token.",
    });
    return null;
  }

  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin.auth.getUser(token);

  if (error || !data.user) {
    res.status(401).json({
      success: false,
      error: "Unauthorized: Invalid or expired session token.",
    });
    return null;
  }

  const { sessionId, amrMethods } = decodeSupabaseJwtClaims(token);
  const isOAuthSession = amrMethods.includes("oauth");

  const user: AuthenticatedUser = {
    id: data.user.id,
    phone: data.user.phone?.trim() || null,
    email: data.user.email?.trim() || null,
    userMetadata: data.user.user_metadata ?? {},
    sessionId,
    isOAuthSession,
  };

  req.user = user;
  return user;
}

export async function requireAuthAllowPendingOAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await authenticateRequest(req, res);
    if (!user) return;
    next();
  } catch (err) {
    console.error("Auth middleware error:", err);
    res.status(500).json({
      success: false,
      error: "Authentication service error.",
    });
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await authenticateRequest(req, res);
    if (!user) return;

    if (user.isOAuthSession) {
      if (!user.sessionId) {
        res.status(403).json({
          success: false,
          code: "EMAIL_OTP_REQUIRED",
          error: "Additional email OTP verification is required to continue.",
        });
        return;
      }

      const db = getDb();
      const [verified] = await db
        .select({ id: oauthEmailVerifications.id })
        .from(oauthEmailVerifications)
        .where(
          and(
            eq(oauthEmailVerifications.userId, user.id),
            eq(oauthEmailVerifications.sessionId, user.sessionId),
            isNotNull(oauthEmailVerifications.verifiedAt)
          )
        )
        .limit(1);

      if (!verified) {
        res.status(403).json({
          success: false,
          code: "EMAIL_OTP_REQUIRED",
          error: "Additional email OTP verification is required to continue.",
        });
        return;
      }
    }

    next();
  } catch (err) {
    console.error("Auth middleware error:", err);
    res.status(500).json({
      success: false,
      error: "Authentication service error.",
    });
  }
}
