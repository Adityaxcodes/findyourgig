-- Migration: Allow nullable phone on public.users for OAuth providers (e.g., Google)
-- Additive/non-destructive: existing phone values and UNIQUE constraint are preserved.

ALTER TABLE "users"
  ALTER COLUMN "phone" DROP NOT NULL;
