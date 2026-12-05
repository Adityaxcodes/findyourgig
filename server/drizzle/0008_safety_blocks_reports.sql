-- Migration: Basic block and report safety tables with RLS

CREATE TABLE IF NOT EXISTS "user_blocks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "blocker_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "blocked_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_blocks_no_self_block'
  ) THEN
    ALTER TABLE "user_blocks"
      ADD CONSTRAINT "user_blocks_no_self_block"
      CHECK ("blocker_id" <> "blocked_id");
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "user_blocks_blocker_blocked_uidx"
  ON "user_blocks" ("blocker_id", "blocked_id");
CREATE INDEX IF NOT EXISTS "user_blocks_blocker_id_idx"
  ON "user_blocks" ("blocker_id");
CREATE INDEX IF NOT EXISTS "user_blocks_blocked_id_idx"
  ON "user_blocks" ("blocked_id");

ALTER TABLE "public"."user_blocks" ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON "public"."user_blocks" TO "authenticated";

DROP POLICY IF EXISTS "Users can view only their own blocks" ON "public"."user_blocks";
CREATE POLICY "Users can view only their own blocks"
  ON "public"."user_blocks"
  FOR SELECT
  TO authenticated
  USING (auth.uid() = "blocker_id");

CREATE TABLE IF NOT EXISTS "user_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "reporter_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "reported_user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "gig_id" uuid REFERENCES "public"."gigs"("id") ON DELETE SET NULL,
  "conversation_id" uuid REFERENCES "public"."conversations"("id") ON DELETE SET NULL,
  "reason" varchar(40) NOT NULL,
  "description" text,
  "status" varchar(20) NOT NULL DEFAULT 'pending',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_reports_no_self_report'
  ) THEN
    ALTER TABLE "user_reports"
      ADD CONSTRAINT "user_reports_no_self_report"
      CHECK ("reporter_id" <> "reported_user_id");
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_reports_reason_valid'
  ) THEN
    ALTER TABLE "user_reports"
      ADD CONSTRAINT "user_reports_reason_valid"
      CHECK ("reason" IN ('SPAM', 'FRAUD', 'HARASSMENT', 'INAPPROPRIATE_BEHAVIOUR', 'OTHER'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_reports_status_valid'
  ) THEN
    ALTER TABLE "user_reports"
      ADD CONSTRAINT "user_reports_status_valid"
      CHECK ("status" IN ('pending', 'reviewed', 'resolved'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "user_reports_reporter_id_idx"
  ON "user_reports" ("reporter_id");
CREATE INDEX IF NOT EXISTS "user_reports_reported_user_id_idx"
  ON "user_reports" ("reported_user_id");

-- Private moderation table: RLS enabled with no public SELECT policy for authenticated users.
ALTER TABLE "public"."user_reports" ENABLE ROW LEVEL SECURITY;
