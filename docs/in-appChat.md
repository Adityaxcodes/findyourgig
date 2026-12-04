
# FindYourGig — In-App Chat Implementation Specification

## 1. Objective

Implement a complete in-app messaging system for FindYourGig.

This feature allows a Worker and a Gig Creator to communicate directly within the application regarding a specific gig.

IMPORTANT: This implementation is exclusively for in-app chat.

Do NOT implement push notifications, SMS notifications, email notifications, or a separate notification centre.

The objective is to build a reliable, persistent, real-time messaging system.

---

## 2. Existing Technology Stack

Use the existing project architecture.

- Frontend: Next.js + TypeScript
- Backend: Node.js + Express + TypeScript
- Database: Supabase PostgreSQL
- Authentication: Supabase Auth
- ORM: Drizzle ORM
- Real-time communication: Supabase Realtime

Before implementation, inspect the existing codebase and verify the actual configuration of each technology.

Do not introduce duplicate infrastructure.

### Responsibilities

**PostgreSQL**
- Permanently stores conversations.
- Stores messages.
- Stores timestamps.
- Stores message read status.
- Maintains relationships between users, gigs and conversations.

**Drizzle ORM**
- Database schema.
- Database migrations.
- Conversation queries.
- Message insertion and retrieval.
- Read-status updates.

**Supabase Realtime**
- Delivers newly created messages to the other participant.
- Updates the currently open conversation without refreshing.
- Keeps the chat interface synchronized.

**Express**
- Authenticates requests.
- Authorizes conversation participants.
- Creates conversations.
- Sends messages.
- Retrieves message history.
- Updates read status.

**Next.js**
- Chat inbox.
- Conversation interface.
- Message bubbles.
- Message composer.
- Unread indicators.
- Responsive mobile and desktop layouts.

---

## 3. Conversation Architecture

Every conversation must be associated with one gig.

A conversation has exactly two participants:

1. Gig Creator.
2. Worker.

A user cannot initiate a conversation with themselves.

A conversation must be uniquely identified by:

- Gig ID
- Creator ID
- Worker ID

The same worker and creator discussing the same gig must always return the existing conversation.

Repeated clicks must never create duplicate conversations.

A different gig must have a separate conversation, even when the same two users are involved.

Do not implement arbitrary user-to-user conversations outside the gig context.

---

## 4. Starting a Conversation

When a worker clicks the existing Chat/Contact action on a gig:

1. Verify authentication.
2. Retrieve the gig.
3. Identify its creator.
4. Verify that the worker is not the creator.
5. Check whether the gig is eligible for new conversations using the existing gig lifecycle rules.
6. Check whether a conversation already exists for this gig and these participants.
7. If it exists, open it.
8. Otherwise, create the conversation and open it.

Enforce uniqueness at the database level.

Do not invent new gig statuses. Inspect the existing implementation and use its actual lifecycle rules.

If a gig is ineligible for new conversations, explain why to the user.

---

## 5. Database Design

Adapt this design to the existing database schema.

Do not create duplicate user or gig tables.

### conversations

Suggested fields:

- id: UUID primary key
- gig_id: Foreign key referencing existing gigs
- creator_id: Foreign key referencing the existing user/profile identity
- worker_id: Foreign key referencing the existing user/profile identity
- created_at: Timestamp
- updated_at: Timestamp
- last_message_at: Nullable timestamp

Constraints:

- Creator and worker must be different users.
- Unique constraint on gig_id + creator_id + worker_id.
- Index creator_id and worker_id for efficient inbox queries.
- Support ordering conversations by latest activity.

### messages

Suggested fields:

- id: UUID primary key
- conversation_id: Foreign key referencing conversations
- sender_id: Foreign key referencing the existing user/profile identity
- body: Text
- created_at: Timestamp
- read_at: Nullable timestamp

Constraints:

- Sender must be one of the conversation participants.
- Message body cannot be empty.
- Maximum message length: 2,000 characters.
- Index conversation_id + created_at + id.

IMPORTANT:

Inspect the existing relationship between Supabase Auth user IDs and application profile IDs.

Do not accidentally mix these two identifiers.

---

## 6. Message Behaviour

For the initial version, support TEXT MESSAGES ONLY.

A message must:

- Contain non-empty text.
- Be trimmed before saving.
- Have a maximum length of 2,000 characters.
- Have a server-generated timestamp.
- Be permanently stored in PostgreSQL.

The interface should distinguish:

- Messages sent by the current user.
- Messages received from the other participant.

Messages must appear chronologically.

Implement:

- Sending state.
- Sent state.
- Failed state.
- Retry functionality.

Prevent accidental duplicate submissions.

Do not implement:

- Image attachments.
- Document attachments.
- Voice messages.
- Video calls.
- Message reactions.
- Message editing.
- Message deletion.
- Typing indicators.
- Online/last-seen indicators.

These are outside the initial scope.

---

## 7. Real-Time Messaging

Use Supabase Realtime to listen for new messages.

Expected behaviour:

1. Worker sends a message.
2. Express validates and persists it.
3. PostgreSQL stores the message.
4. Supabase Realtime publishes the database change.
5. Creator receives the message without refreshing.
6. The same behaviour works in reverse.

Important requirements:

- Subscribe only to conversations the authenticated user is authorized to access.
- Avoid duplicate rendering when both API responses and Realtime events deliver the same message.
- Handle Realtime disconnections.
- Reconnect automatically.
- Refetch recent messages after reconnecting.
- Maintain normal chat functionality even when Realtime is unavailable.

PostgreSQL remains the source of truth.

Realtime is responsible for live delivery, not permanent message storage.

---

## 8. Read Receipts and Unread Messages

Implement read status as part of the chat system.

When a participant opens a conversation and views incoming messages:

- Mark incoming unread messages as read.
- Do not mark their own messages as unread.
- Update the conversation's unread count.
- Show unread indicators in the chat inbox.

Use the read_at field or an equivalent architecture if more appropriate.

Read operations must be idempotent.

IMPORTANT:

Unread counts and read receipts belong to the chat experience.

Do not implement a separate notification system.

---

## 9. Backend API Requirements

Follow the existing Express route conventions.

These are conceptual endpoints; adapt them to existing naming conventions.

### Create or retrieve conversation

POST /api/conversations

Request:

{
  "gigId": "UUID"
}

The authenticated user is the worker.

Derive the creator from the actual gig record.

Return an existing conversation if one already exists.

### Retrieve conversations

GET /api/conversations

Return only conversations where the authenticated user is a participant.

Include:

- Conversation ID.
- Gig title.
- Gig ID.
- Other participant's public profile information.
- Last message preview.
- Last activity timestamp.
- Current user's unread count.

Order by latest activity.

### Retrieve message history

GET /api/conversations/:conversationId/messages

Requirements:

- Verify participant authorization.
- Return messages chronologically.
- Implement cursor-based pagination.
- Default page size: 30 messages.
- Enforce a reasonable maximum page size.

### Send a message

POST /api/conversations/:conversationId/messages

Request:

{
  "body": "Hello, I am interested in this gig."
}

Requirements:

- Derive sender ID from the authenticated session.
- Verify conversation membership.
- Validate message body.
- Persist the message.
- Update conversation activity.
- Return the saved message with its ID and timestamp.

### Mark messages as read

POST /api/conversations/:conversationId/read

Requirements:

- Verify participant authorization.
- Mark only incoming messages as read.
- Update unread count.
- Make the operation safe to repeat.

---

## 10. Frontend Requirements

### A. Chat Entry Point

Integrate the Chat action into the existing gig interface.

Do not create a duplicate or inconsistent gig action.

A gig creator must not see a worker-only action to initiate a conversation with themselves.

### B. Chat Inbox

Create a dedicated Chat/Inbox screen.

Each conversation should display:

- Other participant's name.
- Profile picture, if available.
- Gig title.
- Last message preview.
- Last activity time.
- Unread message count.

Required states:

- Loading.
- Empty inbox.
- Populated inbox.
- Error.
- Retry.

### C. Individual Conversation Screen

Display:

- Other participant's name.
- Other participant's profile picture, if available.
- Gig title and relevant gig information.
- Message history.
- Sent and received message bubbles.
- Message timestamps.
- Message composer.
- Send button.
- Sending and failure states.
- Realtime connection status when necessary.

The gig information should provide navigation back to the relevant gig details page, following existing access rules.

### D. Responsive Design

Desktop:

Use the existing application layout. A split inbox and conversation layout is acceptable if consistent with the current design.

Mobile:

- Inbox should be a separate navigable screen.
- Selecting a conversation opens the conversation screen.
- Provide back navigation.
- Message composer should remain accessible.
- Prevent horizontal overflow.

### E. Design Consistency

Follow:

client/design/context.md

Preserve the established FindYourGig visual identity.

Do not introduce:

- New brand colours.
- Unapproved gradients.
- New display fonts.
- An unrelated design system.

Reuse existing components and styles wherever possible.

---

## 11. Security Requirements

These are mandatory.

1. Authenticate every API request.
2. Derive the authenticated user from the verified Supabase session/token.
3. Never trust sender IDs supplied by the frontend.
4. Verify participant membership before retrieving messages.
5. Verify participant membership before sending messages.
6. Prevent users from accessing conversations belonging to other users.
7. Configure Supabase Realtime access correctly.
8. Review PostgreSQL Row Level Security policies.
9. Never expose the Supabase service-role key to the browser.
10. Do not expose unnecessary private profile information.
11. Validate every API request.
12. Avoid logging message contents or authentication tokens.

If participant-only Realtime access cannot be guaranteed, stop and report the issue instead of shipping an insecure implementation.

---

## 12. Explicitly Out of Scope

Do not implement any of the following:

- Push notifications.
- SMS notifications.
- Email notifications.
- Separate notification centre.
- Notification preferences.
- Typing indicators.
- Online presence.
- Last seen.
- Voice calls.
- Video calls.
- File attachments.
- Image attachments.
- Voice messages.
- Message reactions.
- Message editing.
- Message deletion.
- Group conversations.
- Payments.
- AI chat summaries.

Do not modify or remove existing notification functionality elsewhere in FindYourGig.

---

## 13. Implementation Phases

Do not attempt to implement everything blindly in one step.

Work through the following phases.

### Phase 0: Codebase Audit

Before writing code:

1. Inspect the client directory.
2. Inspect the server directory.
3. Locate Supabase initialization.
4. Locate authentication middleware.
5. Locate Drizzle configuration.
6. Locate database schemas.
7. Understand the existing user/profile ID relationships.
8. Understand gig ownership and lifecycle statuses.
9. Identify existing API conventions.
10. Identify navigation and reusable UI components.
11. Inspect Supabase Realtime configuration.
12. Inspect existing RLS policies.

Provide a short audit report containing:

- Existing architecture.
- Relevant files.
- Missing infrastructure.
- Files that need modification.
- Potential security concerns.
- Any decisions requiring clarification.

Do not start implementation until critical identity and authorization relationships are understood.

### Phase 1: Database

- Implement conversation schema.
- Implement message schema.
- Add constraints.
- Add indexes.
- Create migration.
- Apply migration through the existing workflow.
- Verify database relationships.

### Phase 2: Backend

Implement:

- Create/retrieve conversation.
- List conversations.
- Retrieve message history.
- Send message.
- Mark messages as read.
- Participant authorization.
- Request validation.
- Error handling.

### Phase 3: Frontend

Implement:

- Chat entry point.
- Inbox.
- Conversation screen.
- Message bubbles.
- Message composer.
- Loading states.
- Empty states.
- Error states.
- Unread indicators.
- Responsive mobile layout.

### Phase 4: Realtime

Implement:

- Authorized subscriptions.
- Live message delivery.
- Duplicate event prevention.
- Inbox preview updates.
- Unread count updates.
- Reconnection.
- Message refetching after reconnect.

### Phase 5: Testing

Test the entire system using two separate accounts.

Fix issues before marking implementation complete.

---

## 14. Acceptance Testing

### Conversation Creation

- Worker can initiate a conversation from an eligible gig.
- Repeated clicks return the same conversation.
- Creator cannot initiate a conversation with themselves.
- Different gigs produce separate conversations.
- Ineligible gigs cannot start new conversations.

### Messaging

- Worker sends a message.
- Creator receives it without refreshing.
- Creator replies.
- Worker receives it without refreshing.
- Both users see the same history.
- Messages remain after refreshing.
- Empty messages are rejected.
- Over-limit messages are rejected.
- Failed messages can be retried.
- Realtime events do not create duplicate messages.

### Security

- A third account cannot access another conversation.
- A third account cannot send messages.
- A user cannot spoof another sender ID.
- A user cannot mark another participant's messages as read.
- Realtime subscriptions respect participant authorization.

### Read Status

- Opening a conversation marks incoming messages as read.
- Own messages are not counted as unread.
- Inbox unread counts update correctly.
- Repeated read requests work safely.

### Reliability

- Chat history persists after logout and login.
- Chat works if Realtime temporarily disconnects.
- Reconnection retrieves missed messages.
- Desktop and mobile layouts work.
- Loading, empty and error states work.

---

## 15. Completion Report

After implementation, provide:

1. Architecture implemented.
2. Database tables and relationships.
3. Migration created and applied status.
4. API endpoints implemented.
5. Realtime configuration.
6. RLS policies and authorization details.
7. Frontend files created or modified.
8. Tests performed and results.
9. Remaining manual configuration.
10. Known limitations.
11. Instructions to test with two separate accounts.

Update AGENT_IMPLEMENTATION_TRACK.md or the project's existing equivalent.

The tracking document must contain:

- Completed work.
- Current implementation status.
- Architecture decisions.
- Files changed.
- Database changes.
- Known issues.
- Pending work.
- Exact next steps.

Do not claim completion unless two-account messaging, authorization, message persistence, refresh behaviour and Realtime delivery have actually been tested.

---

## FINAL INSTRUCTION

Build this as a production-minded feature within the existing FindYourGig architecture.

Do not unnecessarily rewrite existing authentication, gig management, routing, or database infrastructure.

Inspect first, plan second, implement incrementally, test thoroughly, and update the implementation tracking document.

The deliverable is a fully functional in-app chat system between gig creators and workers.

This task does not include notifications.
