import type { Request, Response } from "express";
import { and, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { createEphemeralSupabaseClient } from "../config/supabase.js";
import { getDb } from "../db/index.js";
import { oauthEmailVerifications, users } from "../db/schema.js";

const OTP_RESEND_COOLDOWN_MS = 30_000;

const verifyGoogleOtpSchema = z.object({
  token: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Please enter a valid 6-digit verification code."),
});

/**
 * GET /api/auth/google-otp/status
 * Reports whether the current session requires additional email OTP verification.
 */
export async function getGoogleOtpStatus(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: "Unauthorized." });
    return;
  }

  if (!req.user.isOAuthSession) {
    res.status(200).json({
      success: true,
      data: {
        required: false,
        verified: true,
        email: req.user.email,
      },
    });
    return;
  }

  if (!req.user.sessionId) {
    res.status(200).json({
      success: true,
      data: {
        required: true,
        verified: false,
        email: req.user.email,
      },
    });
    return;
  }

  try {
    const db = getDb();
    const [row] = await db
      .select({ verifiedAt: oauthEmailVerifications.verifiedAt })
      .from(oauthEmailVerifications)
      .where(
        and(
          eq(oauthEmailVerifications.userId, req.user.id),
          eq(oauthEmailVerifications.sessionId, req.user.sessionId),
          isNotNull(oauthEmailVerifications.verifiedAt)
        )
      )
      .limit(1);

    const isVerified = Boolean(row?.verifiedAt);
    res.status(200).json({
      success: true,
      data: {
        required: !isVerified,
        verified: isVerified,
        email: req.user.email,
      },
    });
  } catch (err) {
    console.error("getGoogleOtpStatus error:", err);
    res.status(500).json({
      success: false,
      error: "Failed to check verification status.",
    });
  }
}

/**
 * POST /api/auth/google-otp/send
 * Sends a 6-digit email OTP to the Google-authenticated user's verified email
 * using Supabase + Brevo SMTP without altering the browser's Google OAuth session.
 */
export async function sendGoogleOtp(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: "Unauthorized." });
    return;
  }

  const email = req.user.email?.trim() || null;
  if (!email) {
    res.status(400).json({
      success: false,
      error: "Google account does not have a verified email address.",
    });
    return;
  }

  if (!req.user.isOAuthSession || !req.user.sessionId) {
    res.status(400).json({
      success: false,
      error: "Additional email OTP verification is only required for OAuth sessions.",
    });
    return;
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(oauthEmailVerifications)
      .where(
        and(
          eq(oauthEmailVerifications.userId, req.user.id),
          eq(oauthEmailVerifications.sessionId, req.user.sessionId)
        )
      )
      .limit(1);

    if (existing?.verifiedAt) {
      res.status(200).json({
        success: true,
        alreadyVerified: true,
        email,
      });
      return;
    }

    if (
      existing?.otpSentAt &&
      Date.now() - existing.otpSentAt.getTime() < OTP_RESEND_COOLDOWN_MS
    ) {
      const waitSeconds = Math.ceil(
        (OTP_RESEND_COOLDOWN_MS - (Date.now() - existing.otpSentAt.getTime())) / 1000
      );
      res.status(429).json({
        success: false,
        error: `Please wait ${waitSeconds} seconds before requesting another code.`,
      });
      return;
    }

    const ephemeral = createEphemeralSupabaseClient();
    const { error: otpError } = await ephemeral.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
      },
    });

    if (otpError) {
      res.status(400).json({
        success: false,
        error: otpError.message || "Unable to send verification email.",
      });
      return;
    }

    const now = new Date();
    await db
      .insert(oauthEmailVerifications)
      .values({
        userId: req.user.id,
        email,
        sessionId: req.user.sessionId,
        otpSentAt: now,
      })
      .onConflictDoUpdate({
        target: [oauthEmailVerifications.userId, oauthEmailVerifications.sessionId],
        set: {
          email,
          otpSentAt: now,
        },
      });

    res.status(200).json({
      success: true,
      email,
      message: "Verification code sent to your email.",
    });
  } catch (err) {
    console.error("sendGoogleOtp error:", err);
    res.status(500).json({
      success: false,
      error: "Failed to send verification code.",
    });
  }
}

/**
 * POST /api/auth/google-otp/verify
 * Verifies the 6-digit email OTP against Supabase without replacing the browser's
 * Google OAuth session, marks the session verified in PostgreSQL, and syncs profile.
 */
export async function verifyGoogleOtp(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: "Unauthorized." });
    return;
  }

  const parsed = verifyGoogleOtpSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid verification code.",
    });
    return;
  }

  const email = req.user.email?.trim() || null;
  if (!email || !req.user.sessionId) {
    res.status(400).json({
      success: false,
      error: "Missing verified email or OAuth session.",
    });
    return;
  }

  try {
    const ephemeral = createEphemeralSupabaseClient();
    const { data, error: verifyError } = await ephemeral.auth.verifyOtp({
      email,
      token: parsed.data.token,
      type: "email",
    });

    if (verifyError || !data.user) {
      const msg = verifyError?.message || "Invalid verification code.";
      res.status(400).json({
        success: false,
        error: msg,
      });
      return;
    }

    if (data.user.id !== req.user.id) {
      res.status(403).json({
        success: false,
        error: "Verification identity mismatch.",
      });
      return;
    }

    const db = getDb();
    const now = new Date();
    await db
      .insert(oauthEmailVerifications)
      .values({
        userId: req.user.id,
        email,
        sessionId: req.user.sessionId,
        otpSentAt: now,
        verifiedAt: now,
      })
      .onConflictDoUpdate({
        target: [oauthEmailVerifications.userId, oauthEmailVerifications.sessionId],
        set: {
          email,
          verifiedAt: now,
        },
      });

    // Sync or retrieve user's PostgreSQL profile (preserving original Google user_id)
    const [existingProfile] = await db
      .select()
      .from(users)
      .where(eq(users.id, req.user.id))
      .limit(1);

    if (existingProfile) {
      const needsProfileSetup =
        !existingProfile.locationName ||
        existingProfile.latitude === null ||
        existingProfile.longitude === null;
      res.status(200).json({
        success: true,
        isNewUser: false,
        needsProfileSetup,
        user: existingProfile,
      });
      return;
    }

    const metadataFullName =
      typeof req.user.userMetadata.full_name === "string"
        ? req.user.userMetadata.full_name.trim()
        : typeof req.user.userMetadata.name === "string"
          ? req.user.userMetadata.name.trim()
          : "";
    const emailFallback =
      email.includes("@") ? email.split("@")[0]!.trim() : "";
    const resolvedFullName =
      metadataFullName.length >= 2
        ? metadataFullName
        : emailFallback.length >= 2
          ? emailFallback
          : "FindYourGig User";

    const metadataAvatar =
      typeof req.user.userMetadata.avatar_url === "string"
        ? req.user.userMetadata.avatar_url.trim()
        : typeof req.user.userMetadata.picture === "string"
          ? req.user.userMetadata.picture.trim()
          : "";
    const resolvedPhotoUrl =
      metadataAvatar && metadataAvatar.length <= 500 ? metadataAvatar : null;

    const [created] = await db
      .insert(users)
      .values({
        id: req.user.id,
        fullName: resolvedFullName,
        phone: req.user.phone?.trim() || null,
        profilePhotoUrl: resolvedPhotoUrl,
      })
      .onConflictDoNothing({ target: users.id })
      .returning();

    if (!created) {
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

    res.status(200).json({
      success: true,
      isNewUser: true,
      needsProfileSetup: true,
      user: created,
    });
  } catch (err) {
    console.error("verifyGoogleOtp error:", err);
    res.status(500).json({
      success: false,
      error: "Failed to verify email code.",
    });
  }
}
