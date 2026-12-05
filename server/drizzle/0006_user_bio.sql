-- Migration: Add optional short bio to public.users
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "bio" text;
