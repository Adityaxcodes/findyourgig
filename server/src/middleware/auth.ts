import type { NextFunction, Request, Response } from "express";
import { getSupabaseAdmin } from "../config/supabase.js";

export interface AuthenticatedUser {
  id: string;
  phone: string | null;
  email: string | null;
  userMetadata: Record<string, unknown>;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      error: "Unauthorized: Missing or malformed Authorization header.",
    });
    return;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({
      success: false,
      error: "Unauthorized: Empty bearer token.",
    });
    return;
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !data.user) {
      res.status(401).json({
        success: false,
        error: "Unauthorized: Invalid or expired session token.",
      });
      return;
    }

    req.user = {
      id: data.user.id,
      phone: data.user.phone?.trim() || null,
      email: data.user.email?.trim() || null,
      userMetadata: data.user.user_metadata ?? {},
    };

    next();
  } catch (err) {
    console.error("Auth middleware error:", err);
    res.status(500).json({
      success: false,
      error: "Authentication service error.",
    });
  }
}
