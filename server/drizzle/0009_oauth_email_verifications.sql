-- Migration: Track server-verified Email OTP challenges for Google OAuth sessions
CREATE TABLE IF NOT EXISTS "public"."oauth_email_verifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL,
  "email" text NOT NULL,
  "session_id" text NOT NULL,
  "otp_sent_at" timestamp with time zone,
  "verified_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'oauth_email_verifications_user_session_unique'
  ) THEN
    ALTER TABLE "public"."oauth_email_verifications"
      ADD CONSTRAINT "oauth_email_verifications_user_session_unique"
      UNIQUE ("user_id", "session_id");
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "oauth_email_verifications_user_session_idx"
  ON "public"."oauth_email_verifications" ("user_id", "session_id");

-- Private server-managed table: RLS enabled with no public/authenticated policies.
ALTER TABLE "public"."oauth_email_verifications" ENABLE ROW LEVEL SECURITY;
