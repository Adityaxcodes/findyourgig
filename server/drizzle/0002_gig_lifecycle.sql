-- Migration: Extend gig lifecycle with IN_PROGRESS, REMOVED, COMPLETED statuses
-- Depends on: 0001_gigs_and_user_location.sql (gigs table with existing statuses)
-- Additive only — no data loss, no existing rows modified

-- ============================================================================
-- 1. Extend status CHECK constraint to include new V2 statuses
-- ============================================================================

ALTER TABLE "gigs" DROP CONSTRAINT "gigs_status_valid";

ALTER TABLE "gigs"
  ADD CONSTRAINT "gigs_status_valid"
  CHECK (
    "status" IN (
      'OPEN',
      'CLOSED',
      'EXPIRED',
      'DELETED',
      'IN_PROGRESS',
      'REMOVED',
      'COMPLETED'
    )
  );

-- ============================================================================
-- 2. Add is_listed visibility flag (controls public discovery separately from status)
-- ============================================================================

ALTER TABLE "gigs"
  ADD COLUMN "is_listed" boolean NOT NULL DEFAULT true;

-- ============================================================================
-- 3. Add completed_at timestamp (set when gig is marked COMPLETED)
-- ============================================================================

ALTER TABLE "gigs"
  ADD COLUMN "completed_at" timestamp with time zone;

-- ============================================================================
-- 4. Index for browse discovery queries (is_listed + status)
-- ============================================================================

CREATE INDEX "gigs_is_listed_status_idx" ON "gigs" ("is_listed", "status");
