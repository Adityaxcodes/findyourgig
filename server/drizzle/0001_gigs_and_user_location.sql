-- Migration: Add location/profile columns to users and create gigs table
-- Depends on: 0000_gifted_silhouette.sql (users table, FK to auth.users, RLS policies)
-- PostGIS must be enabled before running this migration

-- ============================================================================
-- 1. Add nullable columns to public.users (no data loss — existing rows get NULL)
-- ============================================================================

ALTER TABLE "users"
  ADD COLUMN "location_name" text;

ALTER TABLE "users"
  ADD COLUMN "latitude" double precision;

ALTER TABLE "users"
  ADD COLUMN "longitude" double precision;

ALTER TABLE "users"
  ADD COLUMN "profile_photo_url" text;

-- ============================================================================
-- 2. Create public.gigs table
-- ============================================================================

CREATE TABLE "gigs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "creator_id" uuid NOT NULL,
  "title" varchar(150) NOT NULL,
  "description" text NOT NULL,
  "category" varchar(60) NOT NULL,
  "custom_category" varchar(100),
  "location_name" varchar(255) NOT NULL,
  "latitude" double precision NOT NULL,
  "longitude" double precision NOT NULL,
  "location_point" GEOGRAPHY(POINT, 4326),
  "work_date" date NOT NULL,
  "start_time" time NOT NULL,
  "duration" numeric(8, 2) NOT NULL,
  "duration_unit" varchar(10) NOT NULL,
  "payment_type" varchar(20) NOT NULL,
  "payment_amount" numeric(12, 2),
  "payment_terms" text,
  "required_skills" text[],
  "experience" text,
  "additional_instructions" text,
  "work_timezone" varchar(64) NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "status" varchar(20) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

-- ============================================================================
-- 3. Foreign key: gigs.creator_id -> public.users(id)
-- ============================================================================

ALTER TABLE "gigs"
  ADD CONSTRAINT "gigs_creator_id_fk"
  FOREIGN KEY ("creator_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;

-- ============================================================================
-- 4. Check constraints (data integrity)
-- ============================================================================

ALTER TABLE "gigs"
  ADD CONSTRAINT "gigs_duration_positive"
  CHECK ("duration" > 0);

ALTER TABLE "gigs"
  ADD CONSTRAINT "gigs_duration_unit_valid"
  CHECK ("duration_unit" IN ('HOURS', 'DAYS'));

ALTER TABLE "gigs"
  ADD CONSTRAINT "gigs_payment_type_valid"
  CHECK ("payment_type" IN ('FIXED', 'HOURLY', 'DAILY', 'NEGOTIABLE'));

ALTER TABLE "gigs"
  ADD CONSTRAINT "gigs_status_valid"
  CHECK ("status" IN ('OPEN', 'CLOSED', 'EXPIRED', 'DELETED'));

ALTER TABLE "gigs"
  ADD CONSTRAINT "gigs_payment_amount_nullable_only"
  CHECK (
    ("payment_type" = 'NEGOTIABLE' AND "payment_amount" IS NULL)
    OR ("payment_type" <> 'NEGOTIABLE' AND "payment_amount" IS NOT NULL)
  );

ALTER TABLE "gigs"
  ADD CONSTRAINT "gigs_category_other_requires_custom"
  CHECK (
    ("category" <> 'OTHER' AND "custom_category" IS NULL)
    OR ("category" = 'OTHER' AND "custom_category" IS NOT NULL)
  );

-- ============================================================================
-- 5. Row Level Security on gigs
-- ============================================================================

ALTER TABLE "gigs" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own gigs"
  ON "gigs"
  FOR SELECT
  TO authenticated
  USING (auth.uid() = "creator_id");

CREATE POLICY "Users can view open gigs"
  ON "gigs"
  FOR SELECT
  TO authenticated
  USING ("status" = 'OPEN' AND "deleted_at" IS NULL);

CREATE POLICY "Users can insert their own gigs"
  ON "gigs"
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = "creator_id");

CREATE POLICY "Users can update their own gigs"
  ON "gigs"
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = "creator_id")
  WITH CHECK (auth.uid() = "creator_id");

-- ============================================================================
-- 6. Indexes for query performance
-- ============================================================================

CREATE INDEX "gigs_creator_id_idx" ON "gigs" ("creator_id");
CREATE INDEX "gigs_status_idx" ON "gigs" ("status");
CREATE INDEX "gigs_work_date_idx" ON "gigs" ("work_date");
CREATE INDEX "gigs_expires_at_idx" ON "gigs" ("expires_at");

-- GiST index for PostGIS geographic distance queries
CREATE INDEX "gigs_location_point_gist_idx" ON "gigs" USING GIST ("location_point");
