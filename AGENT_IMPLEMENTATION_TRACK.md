# Agent Implementation Track — FindYourGig In-App Chat

## Current Implementation Status
- **Status:** Completed & Verified (Database, Backend API, Frontend UI, Supabase Realtime, Two-Account E2E Acceptance Tests)
- **Last Updated:** 2026-12-04

## Completed Work
1. **Phase 0 — Codebase Audit:** Audited existing Next.js (`client/`), Express (`server/`), Drizzle ORM (`server/src/db/schema.ts`), Supabase Auth (`requireAuth`), gig lifecycle rules (`OPEN`, `IN_PROGRESS`, `CLOSED`, `EXPIRED`, `COMPLETED`, `REMOVED`, `DELETED`), and RLS policies.
2. **Phase 1 — Database:** Added `conversations` and `messages` tables to Drizzle schema and applied migration `0003_in_app_chat.sql` with uniqueness constraints, participant-sender trigger, indexes, RLS policies, `GRANT SELECT` for `authenticated`, and `supabase_realtime` publication.
3. **Phase 2 — Backend API:** Implemented `conversationsController.ts` and `conversations.ts` routes under `/api/conversations` with Zod validation, participant authorization, gig eligibility checks, cursor-based pagination, transactionally updated `lastMessageAt`, and idempotent read receipts.
4. **Phase 3 — Frontend UI:**
   - Added `/chat` route (`client/src/app/chat/page.tsx`) protected by Next.js middleware (`client/src/lib/supabase/middleware.ts`).
   - Built `ChatClient` (`client/src/components/chat-client.tsx`) with responsive desktop split-view and mobile inbox/thread navigation, message bubbles, sending/sent/failed/retry states, character limit validation, cursor pagination ("Load older messages"), and loading/empty/error states.
   - Added "Chat with Creator" entry point on `GigDetailsClient` (`client/src/components/gig-details-client.tsx`) and "Messages" navigation links across `browse`, `my-gigs`, `create-gig`, `dashboard`, and `gigs/[id]`.
5. **Phase 4 — Supabase Realtime:** Integrated live `postgres_changes` (`INSERT` and `UPDATE`) subscriptions on `public.messages`, deduplication by message ID, automatic unread count / inbox preview updates, automatic reconnection on channel error/timeout/close, and catch-up refetch on reconnect or browser `online` event.
6. **Phase 5 — E2E Verification:** Executed `server/test_chat_e2e.mjs` against live PostgreSQL, Supabase Auth, Express API, and Supabase Realtime across 3 accounts (Creator, Worker, ThirdParty).

## Architecture Decisions
- **User Identity:** `public.users.id` matches `auth.users.id` (Supabase Auth UUID). All sender IDs and participant checks are derived strictly from `req.user.id` verified by `requireAuth`.
- **Write Path vs. Realtime Read Path:** All mutations (`POST /api/conversations`, `POST /messages`, `POST /read`) go exclusively through the Express API using Drizzle ORM. Supabase Realtime (`postgres_changes`) is used strictly for live delivery to the browser, gated by PostgreSQL RLS `SELECT` policies (`auth.uid() = creator_id OR auth.uid() = worker_id`) and `GRANT SELECT` on `conversations` and `messages` to `authenticated`.
- **Responsive Layout:** `/chat?conversation=<id>` renders a split inbox + conversation view on desktop (`>= 900px`) and toggles between full-screen inbox and conversation thread with a Back button on mobile (`< 900px`).

## Files Changed
### Created
- `server/drizzle/0003_in_app_chat.sql`
- `server/apply_migration3.mjs`
- `server/src/controllers/conversationsController.ts`
- `server/src/routes/conversations.ts`
- `server/test_chat_e2e.mjs`
- `client/src/lib/chat.ts`
- `client/src/components/chat-client.tsx`
- `client/src/app/chat/page.tsx`
- `AGENT_IMPLEMENTATION_TRACK.md`

### Modified
- `server/src/db/schema.ts`
- `server/src/index.ts`
- `client/src/lib/supabase/middleware.ts`
- `client/src/components/gig-details-client.tsx`
- `client/src/components/browse-client.tsx`
- `client/src/components/my-gigs-client.tsx`
- `client/src/components/create-gig-client.tsx`
- `client/src/components/dashboard-client.tsx`
- `client/src/app/globals.css`

## Database Changes
- **`public.conversations`**: `id`, `gig_id`, `creator_id`, `worker_id`, `created_at`, `updated_at`, `last_message_at`; unique index on `(gig_id, creator_id, worker_id)`; `CHECK (creator_id <> worker_id)`; indexes on `creator_id`, `worker_id`, `last_message_at`.
- **`public.messages`**: `id`, `conversation_id`, `sender_id`, `body`, `created_at`, `read_at`; `CHECK (char_length(btrim(body)) >= 1 AND char_length(body) <= 2000)`; trigger `trg_messages_sender_is_participant`; indexes on `(conversation_id, created_at, id)` and `(conversation_id, sender_id, read_at)`.
- **RLS & Realtime**: RLS enabled with participant-only `SELECT` policies + `GRANT SELECT` to `authenticated`; both tables added to `supabase_realtime` publication with `REPLICA IDENTITY FULL`.

## Known Issues
- `next build` with Turbopack (`npm run build` in `client/`) panics in this environment on `globals.css` PostCSS worker process spawning; `npx next build --webpack` and `npx tsc --noEmit` succeed cleanly.

## Pending Work
- None for the in-app chat scope. (Notifications, attachments, reactions, editing/deletion, typing indicators, and presence remain intentionally out of scope per specification.)

## Exact Next Steps
1. Run `npm run dev:server` and `npm run dev:client` to test interactively in two browser profiles/incognito windows.
2. Optionally remove `server/test_chat_e2e.mjs` or keep it in CI/verification scripts.
