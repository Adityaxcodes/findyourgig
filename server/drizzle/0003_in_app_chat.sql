-- Migration: In-App Chat (conversations + messages, RLS policies, Realtime publication)
-- Depends on: 0000_gifted_silhouette.sql (users), 0001_gigs_and_user_location.sql (gigs)
-- Additive only — no data loss, no existing tables modified

-- ============================================================================
-- 1. Create public.conversations table
-- ============================================================================

CREATE TABLE IF NOT EXISTS "conversations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "gig_id" uuid NOT NULL REFERENCES "public"."gigs"("id") ON DELETE CASCADE,
  "creator_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "worker_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_message_at" timestamp with time zone
);

-- Creator and worker must be different users
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'conversations_creator_worker_different'
  ) THEN
    ALTER TABLE "conversations"
      ADD CONSTRAINT "conversations_creator_worker_different"
      CHECK ("creator_id" <> "worker_id");
  END IF;
END $$;

-- Unique conversation per (gig_id, creator_id, worker_id)
CREATE UNIQUE INDEX IF NOT EXISTS "conversations_gig_creator_worker_uidx"
  ON "conversations" ("gig_id", "creator_id", "worker_id");

-- Indexes for inbox queries and activity sorting
CREATE INDEX IF NOT EXISTS "conversations_creator_id_idx"
  ON "conversations" ("creator_id");

CREATE INDEX IF NOT EXISTS "conversations_worker_id_idx"
  ON "conversations" ("worker_id");

CREATE INDEX IF NOT EXISTS "conversations_last_message_at_idx"
  ON "conversations" ("last_message_at");

-- ============================================================================
-- 2. Create public.messages table
-- ============================================================================

CREATE TABLE IF NOT EXISTS "messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "conversation_id" uuid NOT NULL REFERENCES "public"."conversations"("id") ON DELETE CASCADE,
  "sender_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "body" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "read_at" timestamp with time zone
);

-- Message body cannot be empty (after trim) and max 2,000 characters
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'messages_body_valid_length'
  ) THEN
    ALTER TABLE "messages"
      ADD CONSTRAINT "messages_body_valid_length"
      CHECK (char_length(btrim("body")) >= 1 AND char_length("body") <= 2000);
  END IF;
END $$;

-- Cursor pagination & chronological history index
CREATE INDEX IF NOT EXISTS "messages_conv_created_id_idx"
  ON "messages" ("conversation_id", "created_at", "id");

-- Unread count & mark-as-read index
CREATE INDEX IF NOT EXISTS "messages_conv_sender_read_idx"
  ON "messages" ("conversation_id", "sender_id", "read_at");

-- ============================================================================
-- 3. Trigger: enforce sender_id is a participant of the conversation
-- ============================================================================

CREATE OR REPLACE FUNCTION "public"."ensure_message_sender_is_participant"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "public"."conversations" c
    WHERE c."id" = NEW."conversation_id"
      AND (c."creator_id" = NEW."sender_id" OR c."worker_id" = NEW."sender_id")
  ) THEN
    RAISE EXCEPTION 'Sender must be a participant of the conversation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_messages_sender_is_participant" ON "public"."messages";
CREATE TRIGGER "trg_messages_sender_is_participant"
  BEFORE INSERT ON "public"."messages"
  FOR EACH ROW
  EXECUTE FUNCTION "public"."ensure_message_sender_is_participant"();

-- ============================================================================
-- 4. Row Level Security (RLS)
-- ============================================================================

ALTER TABLE "public"."conversations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."messages" ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON "public"."conversations" TO "authenticated";
GRANT SELECT ON "public"."messages" TO "authenticated";

-- Conversations: participants can only view their own conversations
DROP POLICY IF EXISTS "Participants can view their conversations" ON "public"."conversations";
CREATE POLICY "Participants can view their conversations"
  ON "public"."conversations"
  FOR SELECT
  TO authenticated
  USING (auth.uid() = "creator_id" OR auth.uid() = "worker_id");

-- Messages: participants can only view messages in conversations they belong to
DROP POLICY IF EXISTS "Participants can view conversation messages" ON "public"."messages";
CREATE POLICY "Participants can view conversation messages"
  ON "public"."messages"
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM "public"."conversations" c
      WHERE c."id" = "messages"."conversation_id"
        AND (c."creator_id" = auth.uid() OR c."worker_id" = auth.uid())
    )
  );

-- ============================================================================
-- 5. Supabase Realtime Publication
-- ============================================================================

ALTER TABLE "public"."messages" REPLICA IDENTITY FULL;
ALTER TABLE "public"."conversations" REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'messages'
  ) THEN
    ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."messages";
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'conversations'
  ) THEN
    ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."conversations";
  END IF;
END $$;
