-- Migration: Mutual ratings and reviews tied to completed gigs

CREATE TABLE IF NOT EXISTS "reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "gig_id" uuid NOT NULL REFERENCES "public"."gigs"("id") ON DELETE CASCADE,
  "reviewer_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "reviewee_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "rating" integer NOT NULL,
  "comment" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reviews_rating_range'
  ) THEN
    ALTER TABLE "reviews"
      ADD CONSTRAINT "reviews_rating_range"
      CHECK ("rating" >= 1 AND "rating" <= 5);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reviews_reviewer_not_reviewee'
  ) THEN
    ALTER TABLE "reviews"
      ADD CONSTRAINT "reviews_reviewer_not_reviewee"
      CHECK ("reviewer_id" <> "reviewee_id");
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "reviews_gig_reviewer_uidx"
  ON "reviews" ("gig_id", "reviewer_id");

CREATE INDEX IF NOT EXISTS "reviews_reviewee_id_idx"
  ON "reviews" ("reviewee_id");

ALTER TABLE "public"."reviews" ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON "public"."reviews" TO "authenticated";

DROP POLICY IF EXISTS "Authenticated users can view reviews" ON "public"."reviews";
CREATE POLICY "Authenticated users can view reviews"
  ON "public"."reviews"
  FOR SELECT
  TO authenticated
  USING (true);
