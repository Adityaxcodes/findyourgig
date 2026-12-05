-- Migration: Gig applications, worker assignment, and two-party completion confirmation
-- Additive only — preserves all existing gigs and data.

ALTER TABLE "gigs"
  ADD COLUMN IF NOT EXISTS "worker_id" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL;

ALTER TABLE "gigs"
  ADD COLUMN IF NOT EXISTS "owner_confirmed_at" timestamp with time zone;

ALTER TABLE "gigs"
  ADD COLUMN IF NOT EXISTS "worker_confirmed_at" timestamp with time zone;

ALTER TABLE "gigs"
  ADD COLUMN IF NOT EXISTS "completion_requested_by" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "gigs_worker_id_idx" ON "gigs" ("worker_id");

CREATE TABLE IF NOT EXISTS "gig_applications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "gig_id" uuid NOT NULL REFERENCES "public"."gigs"("id") ON DELETE CASCADE,
  "worker_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "note" text,
  "status" varchar(20) NOT NULL DEFAULT 'PENDING',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'gig_applications_status_valid'
  ) THEN
    ALTER TABLE "gig_applications"
      ADD CONSTRAINT "gig_applications_status_valid"
      CHECK ("status" IN ('PENDING', 'ACCEPTED', 'DECLINED', 'WITHDRAWN'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "gig_applications_gig_worker_uidx"
  ON "gig_applications" ("gig_id", "worker_id");

CREATE INDEX IF NOT EXISTS "gig_applications_gig_id_idx"
  ON "gig_applications" ("gig_id");

CREATE INDEX IF NOT EXISTS "gig_applications_worker_id_idx"
  ON "gig_applications" ("worker_id");

ALTER TABLE "public"."gig_applications" ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON "public"."gig_applications" TO "authenticated";

DROP POLICY IF EXISTS "Participants can view gig applications" ON "public"."gig_applications";
CREATE POLICY "Participants can view gig applications"
  ON "public"."gig_applications"
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = "worker_id"
    OR EXISTS (
      SELECT 1 FROM "public"."gigs" g
      WHERE g."id" = "gig_applications"."gig_id"
        AND g."creator_id" = auth.uid()
    )
  );
