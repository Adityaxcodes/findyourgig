# FindYourGig V2 --- Product & Implementation Specification

**Status:** Product direction and core gig lifecycle decisions agreed\
**Audience:** Engineering agents / Antigravity implementation agents\
**Project:** `Adityaxcodes/findyourgig`\
**Purpose:** Build V2 on top of the completed and tested V1 without
changing established behaviour unnecessarily.

------------------------------------------------------------------------

## 1. Product vision

FindYourGig is a **hyperlocal gig-discovery marketplace**.

It helps people: - Discover nearby work through list and map
experiences. - Find gigs using location, filters and sorting. - Save
gigs for later. - Contact gig creators through private in-app chat. -
Communicate with creators without exposing phone numbers publicly. -
Build trust through ratings, reports, blocking and identity-verification
features.

FindYourGig is **not** a recruitment system, workforce-management
platform or project-management tool.

The platform provides discovery and communication infrastructure. The
creator and interested worker coordinate the actual work themselves.

### Core product principle

> Keep the marketplace lightweight. Do not introduce applications,
> joining workflows, worker assignments, participant management, worker
> counts, work-submission flows or other operational processes that the
> creator and worker can manage themselves through chat.

Do not reinterpret this product as a job application platform.

------------------------------------------------------------------------

## 2. Existing V1 architecture and constraints

V1 implementation and testing have been reported complete by the project
owner. Preserve the existing architecture and inspect the current
repository before making changes.

Known stack: - **Frontend:** Next.js + TypeScript - **Backend:**
Express.js + TypeScript - **Database:** Supabase PostgreSQL - **ORM:**
Drizzle ORM - **Authentication:** Supabase phone OTP authentication -
**Spatial database support:** PostGIS enabled - **Existing repository:**
`Adityaxcodes/findyourgig` - **Project folders:** `client/` and
`server/`

Important constraints: - Supabase Auth remains the authentication
authority. - Backend APIs must verify Supabase JWTs. - Derive the
authenticated user ID from the verified JWT; never trust a creator/user
ID supplied by the client. - Never expose Supabase service-role keys,
database credentials or privileged secrets to the frontend. - Enforce
authorization and privacy in backend APIs and database policies, not
only in the UI. - Preserve existing V1 functionality unless a V2
requirement explicitly replaces it. - Inspect the live schema,
migrations, API routes, components and tests before proposing changes. -
Do not assume that historical file paths or schema descriptions are
still current. - Do not perform destructive database operations without
explicit approval. - Prefer additive, reversible migrations. - The
project owner uses Antigravity agents and wants reviewable, incremental
implementation.

### Design system constraints

Existing visual identity decisions: - Palette: **Soft Sage, Deep Olive,
Pure Black** only. - Display font: **Humane**. - Interface typography:
regular sans-serif. - Avoid introducing extra palette colours, gradients
or unrelated visual styles. - Inspect current
`client/design/context.md`, global styles and existing components before
UI work. Resolve any existing design-document/code mismatch deliberately
rather than silently changing the brand.

------------------------------------------------------------------------

## 3. V2 feature scope

The agreed V2 feature areas are:

1.  Saved Gigs
2.  Map-based Discovery
3.  In-app Chat
4.  Gig Listing Lifecycle
5.  Chat Notifications
6.  Ratings and Reviews
7.  Report and Block
8.  Identity Verification

The exact implementation order should be validated against dependencies
during repository inspection. A sensible proposed order is:

1.  Repository/schema/API audit and V2 foundations
2.  Gig lifecycle and visibility model
3.  Saved Gigs
4.  Map Discovery
5.  In-app Chat
6.  Chat notifications
7.  Ratings and Reviews
8.  Report and Block
9.  Identity Verification

Do not start implementation merely from this document. First inspect the
current V1 codebase and prepare a plan with files, migrations, API
changes, UI changes, tests and risks. Request approval before schema
changes or implementation.

------------------------------------------------------------------------

# 4. Gig lifecycle and listing visibility

## 4.1 Product model

The creator publishes a listing. Workers discover it and contact the
creator. The creator and worker communicate privately and arrange the
work themselves.

There is no formal worker application, join, leave, invitation,
assignment or participant-management workflow.

Do not add: - Apply / application submission - Join gig / leave gig -
Creator approval queue - Worker assignment - Worker-count or
positions-filled fields - Group chat - Work submission - Mandatory
work-completion confirmation from workers - Workforce-management
dashboard

The creator manages their real-world requirements independently.

## 4.2 Gig states

The product-facing lifecycle should remain simple:

  -----------------------------------------------------------------------
  State                   Meaning                 Public discovery
  ----------------------- ----------------------- -----------------------
  `OPEN`                  Gig is available        Visible

  `IN_PROGRESS`           Work has started; more  Creator controls
                          workers may still be    visibility
                          needed                  

  `REMOVED`               Creator has removed the Hidden
                          listing from discovery  

  `EXPIRED`               Work date has passed    Hidden

  `COMPLETED`             Creator has marked the  Hidden
                          work completed          
  -----------------------------------------------------------------------

`COMPLETED` is retained as an internal/history state to support ratings
and gig history. It is not intended to create a project-management
workflow.

### Important modelling note

The owner described the public states as "Open, in progress or no
listing at all." The implementation may represent public visibility
separately from lifecycle status if that is the cleanest way to
support: - `IN_PROGRESS` + visible - `IN_PROGRESS` + hidden - manually
removed listings - automatic expiry - reopening

However, do not expose a confusing collection of states to the user. The
UI should communicate only the simple states and actions.

A recommended internal representation is: - `status`:
`OPEN | IN_PROGRESS | REMOVED | EXPIRED | COMPLETED` - `is_listed` or
equivalent visibility flag, subject to schema review.

Avoid contradictory combinations (for example, `COMPLETED` and publicly
listed).

## 4.3 Creator controls

The creator can: - Publish a gig as `OPEN`. - Manually change `OPEN` to
`IN_PROGRESS`. - Keep an `IN_PROGRESS` gig visible to attract additional
workers. - Hide/remove an `IN_PROGRESS` gig from discovery. - Remove an
`OPEN` gig from discovery. - Reopen a manually removed gig. - Reopen an
expired gig **only after updating its work date to a future date**. -
Mark a gig `COMPLETED`.

A removed gig is hidden from discovery but is not permanently deleted
from the database.

### Reopening rules

-   Manually removed gigs can be restored.
-   Expired gigs can be restored only after the creator updates the work
    date to a future date.
-   Reopening must not create a duplicate gig record.
-   Reopening should preserve the original gig identity and history.
-   The backend must validate the new date and status transition.
-   If a completed gig is not eligible for reopening, keep it completed.
    Do not treat completion as a normal hide/show toggle.

### Expiry rules

-   Expiry is automatic based on the gig work date and the established
    work-location timezone rule.
-   Expired gigs are removed from public discovery.
-   Expired gigs remain stored for creator history and may be reopened
    after the date is updated.
-   Use server-side expiry logic / query-time filtering as appropriate;
    do not rely solely on a client timer.
-   Review the existing `expires_at` implementation before changing it.

### Completion rules

-   The creator can mark the gig completed.
-   Completion hides the gig from public discovery.
-   There is no worker-side completion approval or dispute workflow in
    the agreed V2 scope.
-   Completion enables the creator to identify the people they actually
    worked with from the gig's chat conversations for ratings
    eligibility (see Ratings section).
-   Do not infer that every person who chatted actually performed the
    work.

------------------------------------------------------------------------

# 5. Map-based discovery

## 5.1 Responsive layout

**Desktop** - Split layout. - Approximately 45% gig list and 55% map. -
List and map remain visible together. - Independent list scrolling and
map interaction.

**Mobile** - Fixed 50% map / 50% results layout. - Map occupies the
upper half; gig results occupy the lower half. - This is not a draggable
bottom sheet. - Both areas remain independently usable.

## 5.2 Initial map location and results

On initial Browse/map load: 1. Try device GPS if the user grants
permission. 2. If GPS is denied or unavailable, use the saved profile
location. 3. If neither exists, prompt the user to search for a location
manually. 4. Automatically load gigs within the initially visible map
area.

Do not silently select an unrelated location.

The search location used for map discovery is independent of the user's
saved profile location. Panning the map must not update or overwrite the
profile location.

## 5.3 Search behaviour

The chosen search mode is **visible-map-area search**.

-   User can pan and zoom.
-   After the visible map area changes, show a `Search this area`
    action.
-   Do not issue a new gig-search request on every pan/zoom event.
-   Fetch updated results only after the user taps `Search this area`.
-   Search using the current visible map bounds.
-   Preserve the current filters and sort order when searching a new
    area.
-   The initial visible area is loaded automatically once on first
    entry.

## 5.4 Map markers and clusters

Individual marker displays: - Gig category - Gig work date/deadline (the
actual work date, not an application/contact deadline)

Marker preview: - Gig title - Category - Work date - Payment

Interactions: - Tapping a marker highlights the matching gig card. -
Selecting a gig card highlights its marker. - Tapping a marker preview
opens the full gig details. - Nearby markers should cluster at lower
zoom levels. - Tapping a cluster zooms into that area. - Use a readable
marker design that avoids map clutter.

## 5.5 Filters and sorting

Quick filter chips: - Category - Date - Payment

Advanced filter panel: - Payment type and range - Keywords - Other
supported discovery filters from V1

Sort options: - Nearest - Newest - Highest payment

Keep the filters consistent between map and list. Changing filters
should apply to the current map area without resetting its position.

## 5.6 Map empty/loading/error states

Provide: - Initial loading state - Search-in-progress state - No results
in the visible area - Location permission denied / unavailable - Map
provider or network error - Retry action - Clear filters / search
another area guidance

For an empty area, offer a sensible way to expand the search area or
clear filters.

## 5.7 Spatial implementation

-   Use PostGIS for radius/spatial calculations and viewport queries.
-   Use indexed spatial columns and review query plans.
-   Use pagination or incremental loading for large result sets.
-   Do not return every gig in the database to the client.
-   Ensure map results exclude gigs that are not publicly discoverable,
    including removed, expired and completed listings.
-   Respect status and visibility rules in backend queries.
-   Avoid redundant map API calls.

## 5.8 Map provider

The selected provider direction is **Google Maps Platform**: - Google
Maps JavaScript API for map display. - Places API for location
search/autocomplete. - Geocoding API where required.

Before enabling it: - Verify current pricing, free usage thresholds,
billing requirements and terms from official Google documentation. -
Configure API key restrictions (website/referrer and API
restrictions). - Configure quotas and budget alerts. - Keep keys and
provider configuration out of source control where appropriate. - Do not
assume the free tier is unlimited. - Avoid unnecessary geocoding
requests. - Provide a clear configuration/environment-variable plan.

The provider choice is the agreed direction, but production billing and
cost safeguards must be checked before activation.

------------------------------------------------------------------------

# 6. Work-location privacy

This is a critical security requirement.

-   Public gig cards, map markers, previews and discovery APIs expose
    only an approximate work location.
-   Exact address and coordinates must not be returned in public
    discovery responses.
-   The creator can share the exact work address privately through the
    one-to-one chat.
-   Do not automatically reveal the exact address merely because a
    worker starts a chat.
-   Exact location must not be exposed by guessing API routes, changing
    frontend state or reading public database records.
-   Enforce privacy in backend response shaping, authorization and
    database access policies.
-   Keep exact coordinates in the protected database for spatial search,
    but never serialize them into public responses.

The earlier idea of automatically revealing the exact address after
assignment is rejected; there is no assignment workflow.

------------------------------------------------------------------------

# 7. Saved Gigs

Agreed feature: users can save gigs for later.

Expected behaviour: - Authenticated users can save and unsave gigs. - A
user can view their saved-gigs list. - Saving the same gig multiple
times must not create duplicates. - Saved gigs should reference the
existing gig record. - If a gig becomes removed, expired or completed,
it should no longer appear as an available gig in normal discovery. The
saved-gigs screen should communicate that it is unavailable rather than
silently implying it can still be contacted. - Preserve the saved
relationship/history unless there is a clear product reason to remove
it. - Enforce user ownership on save/unsave/list APIs. - Add appropriate
unique constraints and indexes after inspecting the schema.

UI details and unavailable-gig presentation should be finalised during
the Saved Gigs implementation plan.

------------------------------------------------------------------------

# 8. In-app chat

## 8.1 Product behaviour

-   One-to-one private chat between a gig creator and an interested
    worker.
-   A conversation is associated with a specific gig.
-   No group chats in V2.
-   No formal join, application, invitation or participant workflow.
-   Users coordinate work themselves in chat.
-   Do not display the creator's phone number publicly on gig cards or
    gig details.
-   Do not expose phone numbers through chat APIs unless a separate
    explicit product decision authorises it.

## 8.2 Starting conversations

-   Any authenticated user may start a new conversation with the creator
    of a publicly visible gig.
-   New conversations are permitted while the gig is `OPEN`, or
    `IN_PROGRESS` and publicly visible.
-   New conversations are blocked when the gig is hidden/removed,
    expired or completed.
-   Prevent users from starting a conversation with themselves on their
    own gig.
-   Prevent duplicate conversations for the same gig and creator-worker
    pair. Reuse the existing conversation if one exists.
-   Backend must enforce the listing visibility rule at the time a new
    conversation is created.

## 8.3 Existing conversations

The owner selected **full access**: - Existing conversations remain
accessible after a gig is removed, hidden, expired or completed. - Both
parties can continue sending messages in existing conversations. - Only
creation of new conversations is disabled when the gig is not publicly
discoverable. - Do not disable an existing conversation merely because
the gig is no longer listed.

## 8.4 Chat security and reliability

-   Verify Supabase JWT on every protected chat endpoint.
-   Only the two conversation participants can read or send messages.
-   Validate conversation membership on the server.
-   Prevent users from spoofing sender IDs.
-   Validate message length and payloads.
-   Use pagination for message history.
-   Define safe handling for deleted/blocked users and reported
    conversations.
-   Use secure realtime delivery if implemented; persist messages in
    PostgreSQL.
-   Add appropriate indexes for conversation lookup and chronological
    message retrieval.
-   Avoid exposing exact location in ordinary chat metadata. The creator
    may intentionally share it in message content.

The exact realtime technology, message attachment support, read
receipts, typing indicators and edit/delete rules are not yet decided.
Do not silently add these. Propose a minimal V2 chat scope for approval
after repository inspection.

------------------------------------------------------------------------

# 9. Notifications

The owner explicitly wants **chat-related notifications only**.

In-scope notification: - A user receives a notification when they
receive a new chat message.

Do not add notifications for: - Worker joining/leaving - Applications or
assignments - Worker counts - Gig status/visibility changes - Gig
completion - Reviews/ratings - Nearby gigs, unless separately approved
later

Implementation details still to decide: - In-app notification centre
versus push notifications. - Whether unread-message counts are
included. - Push provider and browser permission strategy. - Whether
notifications are real-time or polling-based.

Start with a reliable in-app unread-message/notification experience. Do
not introduce SMS notifications for chat without explicit approval.

------------------------------------------------------------------------

# 10. Ratings and Reviews

## 10.1 Eligibility

Ratings must represent people who actually worked together, not everyone
who merely enquired.

Agreed flow: 1. Creator marks the gig `COMPLETED`. 2. Creator sees
people who had a chat conversation associated with that gig. 3. Creator
selects only the people they actually worked with. 4. The system creates
a confirmed work relationship/ratings eligibility record for each
selected worker. 5. Both the creator and selected worker may rate each
other.

Do not allow a user to become rating-eligible solely by opening a chat.

## 10.2 Data model direction

A minimal `gig_worked_with` (or equivalent) relationship can store: -
Gig ID - Creator user ID - Worker user ID - Confirmation actor
(creator) - Confirmation timestamp

Use this only for rating eligibility and relevant history. Do not expose
it as a formal assignment/participant management feature.

Reviews should: - Be linked to the relevant gig and confirmed work
relationship. - Identify reviewer and reviewee. - Enforce one review per
reviewer/reviewee/gig relationship. - Support a rating (e.g. 1--5 stars)
and optional written text, subject to final UI/content decisions. - Be
protected against self-reviews and duplicate submissions. - Have a
moderation/reporting path.

## 10.3 Outstanding detail

The product owner confirmed mutual ratings after completion, but exact
rating edit rules, public profile aggregation, review visibility, and
whether text is optional need a short design decision before
implementation.

------------------------------------------------------------------------

# 11. Report and Block

Agreed V2 feature area, but detailed behaviour has not yet been
finalised.

Prepare a proposal for: - Reporting a user. - Reporting a gig. -
Reporting a conversation/message where appropriate. - Blocking another
user. - Preventing or restricting new conversations between blocked
users. - Hiding blocked users' gigs from the blocker's discovery where
appropriate. - Handling an existing conversation after a block. - Report
reasons, optional details and moderation status. - Abuse prevention,
rate limits and auditability.

Do not invent a complex admin/moderation console unless it is needed for
the agreed V2 scope. Present the proposed behaviour to the owner before
implementing it.

------------------------------------------------------------------------

# 12. Identity Verification

Agreed V2 feature area, but the verification provider and exact
verification process have not been selected.

Prepare a privacy-first proposal: - Distinguish phone OTP verification
from identity verification. OTP proves control of a phone number; it
does not prove legal identity. - Evaluate providers available in India
and their current terms, pricing, age restrictions and compliance
obligations. - Avoid collecting or storing Aadhaar/PAN/document images
in ordinary public storage. - Prefer provider-hosted verification and
store only the minimum required status/reference data. - Define statuses
such as `NOT_STARTED`, `PENDING`, `VERIFIED`, `FAILED` or `EXPIRED` only
if supported by the chosen provider. - Do not display a verification
badge until the provider confirms verification. - Do not imply that
verification guarantees safety or trustworthiness. - Ensure a user can
still use features that do not require verification if verification is
optional. - Consider that the product owner is under 18; do not
integrate an age-restricted verification or identity service without
checking provider eligibility and applicable law.

Provider selection and whether verification is optional or required for
particular actions require explicit owner approval.

------------------------------------------------------------------------

# 13. Cross-feature rules

These rules should remain consistent across the application:

1.  **One source of truth:** Backend state controls whether a gig is
    discoverable and whether a new conversation can be started.
2.  **Privacy by default:** Public discovery never reveals exact work
    coordinates or private contact details.
3.  **No fake participation model:** A chat is an enquiry/conversation,
    not proof that a worker was hired or performed work.
4.  **Creator autonomy:** The creator manages the actual work
    arrangement outside platform-managed workflows.
5.  **No permanent deletion by default:** Removing a gig hides it from
    discovery while preserving the record and existing conversations.
6.  **Existing chat continuity:** Hiding/expiring/completing a gig does
    not close existing chats.
7.  **Minimal notifications:** Chat messages only, unless future
    approval expands scope.
8.  **Authorization at backend:** Every user-owned resource and
    sensitive action must be verified server-side.
9.  **Consistent map/list filtering:** Both views must use the same
    discovery eligibility rules.
10. **Preserve V1:** Avoid regressions in login, profile, gig
    creation/editing, browse and existing gig management.

------------------------------------------------------------------------

# 14. Suggested implementation phases

The implementation agent should validate this order after inspecting the
repository and dependencies.

## Phase 0 --- Audit and architecture plan

-   Inspect repository, branches and current working tree.
-   Inspect database schema and all migrations.
-   Inspect existing gig status/expiry behaviour.
-   Inspect existing browse/search APIs and PostGIS queries.
-   Inspect authentication middleware and RLS policies.
-   Inspect current frontend routing and design components.
-   Identify test/build/lint commands.
-   Produce a V2 dependency graph, migration plan and file-level
    implementation plan.
-   Do not modify files or database in this phase unless explicitly
    authorised.

## Phase 1 --- Gig lifecycle foundation

-   Implement agreed status and visibility model.
-   Add safe remove/reopen/expire/complete behaviour.
-   Validate date/time and timezone behaviour.
-   Preserve existing conversations and gig history.
-   Add backend tests for all allowed and disallowed transitions.

## Phase 2 --- Saved Gigs

-   Database relationship and unique constraint.
-   Save/unsave/list APIs.
-   Saved-gigs page and empty/unavailable states.
-   Ownership and duplicate-save tests.

## Phase 3 --- Map Discovery

-   Google Maps setup and secure configuration.
-   Responsive desktop/mobile layout.
-   Initial location resolution and manual fallback.
-   Viewport search API using PostGIS.
-   Search this area interaction.
-   Category/date markers and clusters.
-   Map/list synchronisation.
-   Filters, sorting, pagination and privacy-safe result shaping.
-   API usage safeguards and failure states.

## Phase 4 --- In-app Chat

-   Conversation and message schema.
-   Start/reuse conversation API.
-   Enforce visibility rules for new conversations.
-   Preserve existing conversation access after listing closure.
-   One-to-one chat UI and message history.
-   Realtime delivery decision and implementation.
-   Phone number privacy.
-   Exact location sharing through chat.
-   Block/report integration hooks.

## Phase 5 --- Chat notifications

-   Persist notification/unread state.
-   Notify recipient of new messages.
-   Unread counts and read state.
-   In-app notification UX.
-   Push notifications only after explicit provider/cost approval.

## Phase 6 --- Ratings and Reviews

-   Creator marks gig completed.
-   Creator selects actual workers from gig conversations.
-   Create confirmed work relationship records.
-   Mutual rating submission and display.
-   Duplicate/self-rating protection and moderation hooks.

## Phase 7 --- Report and Block

-   Finalise behaviour with owner.
-   Implement report/block APIs, data model and UI.
-   Enforce block behaviour across discovery and chat.
-   Add abuse/security tests.

## Phase 8 --- Identity Verification

-   Compare providers and legal/privacy requirements.
-   Obtain owner approval for provider and flow.
-   Implement minimal data storage and status UI.
-   Add access-control and security tests.

## Phase 9 --- Integration and regression testing

-   Full user journeys for creator and worker.
-   Map privacy and chat permission tests.
-   Gig state-transition tests.
-   Saved-gig lifecycle tests.
-   Ratings eligibility tests.
-   Report/block tests.
-   Build, lint, typecheck and automated tests.
-   Manual responsive checks on mobile and desktop.
-   Verify API keys, secrets, quotas, logging and error handling.

------------------------------------------------------------------------

# 15. Required engineering-agent workflow

The project owner wants to understand and approve implementation
incrementally.

For each phase:

1.  Inspect relevant existing code before proposing edits.
2.  Explain the current implementation and the gap.
3.  List exact files expected to change.
4.  Explain schema/migration changes and rollback considerations.
5.  Explain API contracts and authorization.
6.  Explain frontend behaviour and edge cases.
7.  Identify security, privacy, cost and performance implications.
8.  Present the plan and wait for approval.
9.  Implement only the approved phase.
10. Run relevant tests, typecheck, lint and build.
11. Report changed files, migration status, test results and known
    limitations.
12. Wait for approval before proceeding to the next phase.

Never: - Rewrite the whole application to implement one feature. -
Change the design system without approval. - Add unrequested product
workflows. - Store secrets in frontend code or commit them. - Trust
client-supplied user IDs. - Expose exact location or phone numbers
through public APIs. - Permanently delete gig records to simulate
hiding. - Make destructive production database changes without explicit
approval. - Claim tests passed without actually running them.

------------------------------------------------------------------------

# 16. Acceptance criteria for the core marketplace

V2 core behaviour is not complete until all of the following are
verified:

-   A creator can publish a gig and it appears in list and map
    discovery.
-   Public discovery shows approximate location only.
-   Workers can start one-to-one chats only while the gig is publicly
    visible.
-   Duplicate chat creation reuses the existing conversation.
-   Existing chats remain usable after a gig is hidden, removed, expired
    or completed.
-   A creator can manually mark a gig in progress and choose whether it
    remains listed.
-   A creator can remove and later reopen a gig without creating a
    duplicate.
-   An expired gig can be reopened only after its work date is moved
    into the future.
-   A creator can mark a gig completed and select actual workers from
    its conversations for mutual ratings.
-   Saved gigs work without duplicates.
-   Map and list results respect the same gig eligibility and filter
    rules.
-   No public API reveals exact work coordinates or private phone
    numbers.
-   Backend authorization prevents access to another user's
    conversations, saved gigs or private data.
-   Existing V1 authentication and gig functionality continue to work.

------------------------------------------------------------------------

## 17. Items that still require product-owner decisions

Do not silently decide these during implementation:

1.  Chat details: realtime technology, attachments, typing indicators,
    read receipts, edit/delete rules.
2.  Notification UX: in-app notification centre and push strategy.
3.  Ratings: review text rules, edit window, public display and
    aggregation.
4.  Report/block: exact consequences and existing-chat behaviour after
    blocking.
5.  Identity verification: provider, optional/required policy, age
    eligibility and data retention.
6.  Saved gigs: exact presentation of removed/expired/completed saved
    items.
7.  Map provider: confirm current Google pricing, terms and quotas
    before enabling billing.

Where a decision is needed, present a concise recommendation with
trade-offs and wait for approval.

------------------------------------------------------------------------

**End of specification.**
