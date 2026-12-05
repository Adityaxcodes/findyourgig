# FindYourGig V1 --- Final Implementation Plan

> **Purpose:** Use this document as the implementation handoff for an AI
> coding agent working in the FindYourGig repository.
>
> **Execution rule:** Implement the six workstreams below in the exact
> order shown. Complete and verify each workstream before moving to the
> next. After all six are complete, perform the separate end-to-end
> system test described at the end.
>
> **Product goal:** Deliver a polished, reliable, portfolio-quality
> hyperlocal gig marketplace without overengineering features that do
> not yet have meaningful real-world usage.

------------------------------------------------------------------------

## 1. Non-negotiable instructions for the coding agent

1.  **Audit before changing code.** Inspect the repository, current
    branch, project instructions, `AGENT_IMPLEMENTATION_TRACK.md`,
    relevant documentation, frontend routes/components, backend
    routes/services, database schema/migrations, authentication, chat
    implementation and existing tests.
2.  **Do not assume a feature is absent.** Identify what is already
    implemented, what is partially implemented and what is missing.
    Reuse and improve existing code wherever possible.
3.  **Do not rebuild working functionality.** In particular, location
    fetching and radius-based filtering already exist. Preserve their
    underlying implementation unless the audit identifies a concrete
    defect.
4.  **Do not make unrelated architectural changes.** Avoid framework
    changes, unnecessary dependencies, broad refactors and speculative
    abstractions.
5.  **Respect existing design decisions.** Follow the current
    FindYourGig design system and existing project documentation. Do not
    introduce new colours, fonts or visual styles without a documented
    reason.
6.  **Respect existing authentication and authorization.** Use the
    established Supabase Auth approach and existing server-side security
    patterns. Never trust client-supplied user IDs, gig ownership or
    completion status.
7.  **Database changes must be safe.** Inspect existing tables,
    constraints, indexes, policies and migrations before adding or
    modifying anything. Use migrations; do not make undocumented manual
    production changes.
8.  **Protect user privacy.** Never expose latitude or longitude in the
    UI. Do not expose private phone numbers, private profile fields or
    internal moderation data to unauthorized users.
9.  **Keep the scope lean.** This is a V1 marketplace with limited
    real-world usage. Implement the required functionality cleanly
    without building an enterprise moderation, notification or analytics
    platform.
10. **Work in the established project structure.** Do not move folders
    or rename major modules unless genuinely necessary.
11. **Verify each workstream.** Run the relevant linting, type checks,
    tests and build commands available in the repository. Fix
    regressions before proceeding.
12. **Maintain the handoff.** Update `AGENT_IMPLEMENTATION_TRACK.md`
    after each workstream with completed work, files changed,
    migrations, decisions, tests, known issues and the exact next step.

### Initial audit output

Before implementation, briefly report:

-   Current architecture and relevant file locations.
-   Existing implementation status for each of the six workstreams.
-   Existing database tables and relationships relevant to the work.
-   Existing authorization/RLS patterns.
-   Existing tests and available verification commands.
-   Any blockers or decisions that genuinely require clarification.

Then proceed with the workstreams in order. Do not stop after the audit
if the requirements are sufficiently clear.

------------------------------------------------------------------------

# 2. Six implementation workstreams --- execute in this order

## Implementation 1 --- Polish the existing location and radius-filtering experience

### Current state

Location fetching and radius-based gig filtering are already
implemented. This task is primarily a UI/UX cleanup and a targeted
audit, not a replacement of the location system.

### Requirements

-   Inspect the current location-selection, autocomplete,
    current-location and radius-filtering flow before editing.
-   Preserve the existing location provider, autocomplete integration,
    validation rules, coordinate storage and distance calculation.
-   Make the selected location readable and visually clear.
-   Make the radius selector consistent with the existing design system.
-   Clearly communicate the currently selected radius.
-   Provide a straightforward way to change or clear the selected
    location and radius where supported by the current product flow.
-   Improve loading, permission-denied, location-unavailable,
    invalid-selection and no-results states.
-   Ensure changing the location or radius refreshes the displayed gigs
    correctly.
-   Prevent stale location or radius values from silently producing
    misleading results.
-   Ensure the layout works on mobile and desktop.

### Location integrity rules --- mandatory

-   Never display latitude or longitude to users.
-   Users may use their device's current location or search for a place
    using autocomplete.
-   Manually typed text is only a search query. A user must select a
    valid suggestion before it can be submitted or saved.
-   Do not permit arbitrary free-text locations to be saved as valid
    locations.
-   Keep coordinates internal for storage, distance calculations and
    radius filtering.
-   Do not weaken existing validation or location permissions.

### Acceptance criteria

-   Existing location fetching still works.
-   Existing radius filtering still returns the expected gigs.
-   A user can understand and change their selected location and radius.
-   Invalid or unselected autocomplete text cannot be saved as a valid
    location.
-   No coordinates appear in the UI.
-   Loading, error, permission and empty states are understandable.
-   No unrelated location architecture has been replaced.

------------------------------------------------------------------------

## Implementation 2 --- Gig lifecycle and completion confirmation

### Objective

Establish a reliable gig lifecycle. This is the foundation for accurate
gig history and eligibility for mutual reviews.

### Required lifecycle

Use the existing status model if one already exists and can support
these states. Do not introduce duplicate or conflicting status fields.

-   `open` --- visible and accepting interest.
-   `in_progress` --- the owner and worker have agreed to proceed.
-   `completed` --- work has been completed and confirmed by both
    parties.
-   `cancelled` --- the gig has been cancelled.
-   `expired` --- the gig deadline has passed without completion, where
    expiry is supported by the existing product logic.

### Requirements

-   Inspect the current gig schema, status transitions and owner/worker
    relationships.
-   Define and enforce valid status transitions.
-   Only authorized participants may perform the relevant actions.
-   A gig owner must not be able to mark another user's gig as
    completed.
-   The worker must be associated with the gig through a legitimate
    existing application/selection/agreement flow. Do not infer the
    worker from an arbitrary chat participant.
-   Provide a clear completion-confirmation flow:
    1.  One participant requests or marks completion.
    2.  The other participant confirms completion.
    3.  The gig becomes `completed` only after both confirmations.
-   Prevent unrelated users from confirming completion.
-   Prevent cancelled or expired gigs from being completed through an
    invalid transition.
-   Handle repeated requests idempotently.
-   Record relevant completion timestamps and participant references
    using the existing data conventions.
-   Make status visible in the relevant owner and worker views.
-   Do not add payment processing or escrow.

### Acceptance criteria

-   Only valid participants can change or confirm a gig's lifecycle.
-   A gig cannot become completed until both parties have confirmed.
-   Completed gigs have reliable owner, worker and gig relationships.
-   Invalid transitions are rejected server-side.
-   The lifecycle can be used as the trusted basis for profile history
    and ratings.

------------------------------------------------------------------------

## Implementation 3 --- User profiles and gig history

### Objective

Give each user a useful marketplace profile showing their identity,
reputation summary and activity as both a worker and a gig owner.

### Profile information

Reuse existing profile fields and add only what is missing:

-   Display name.
-   Profile picture, if supported by the current upload/storage setup.
-   Short bio.
-   Member-since date.
-   Average rating and review count, once ratings are available.
-   Number of completed gigs as a worker.
-   Number of gigs listed as an owner.

Do not expose private authentication fields, internal IDs, private
contact information or other users' sensitive data.

### Gig history

Provide clearly separated sections:

**Gigs completed as a worker** - Show gigs the user actually completed
as the worker. - Use the confirmed gig lifecycle and participant
relationship from Implementation 2. - Show relevant public gig details
and completion date. - Do not treat merely opening a chat or expressing
interest as completed work.

**Gigs listed as an owner** - Show gigs created by the user. - Display
an appropriate status: open, in progress, completed, cancelled or
expired. - Keep the list understandable and avoid exposing private
worker information. - Use pagination or the existing list-loading
approach if necessary.

### Profile editing

-   Allow users to edit permitted profile fields.
-   Validate inputs on the server.
-   Ensure users can edit only their own profile.
-   Follow the existing image-upload and storage conventions.
-   Provide sensible loading, error and empty states.

### Acceptance criteria

-   A user can view their own profile and another user's public profile.
-   A user can edit only their own permitted fields.
-   Worker history contains only genuinely completed work.
-   Owner history contains only gigs created by that owner.
-   Counts are derived from reliable database relationships, not
    arbitrary client values.
-   Empty profiles and empty history sections look intentional.

------------------------------------------------------------------------

## Implementation 4 --- Mutual ratings and reviews

### Objective

Allow the two actual participants of a completed gig to rate each other.

### Rating rules

-   Five-star rating.
-   Optional short written review.
-   Worker rates the gig owner.
-   Gig owner rates the worker.
-   Ratings are tied to a specific completed gig.
-   Each participant can submit at most one rating for the other
    participant for that gig.
-   Users cannot rate themselves.
-   Only the actual owner and confirmed worker of a completed gig are
    eligible.
-   Ratings cannot be submitted for open, in-progress, cancelled or
    expired gigs.
-   Enforce all eligibility and duplicate-prevention rules server-side
    and, where appropriate, with database constraints.
-   Do not trust a client-supplied `reviewer_id`, `reviewee_id`,
    `gig_id` or completion status without verifying the authenticated
    user and database relationships.
-   Decide whether editing is supported. For V1, prefer immutable
    submitted reviews unless an existing product decision requires
    otherwise.
-   Validate rating range and review length.
-   Prevent HTML/script injection and render user-written reviews
    safely.

### Profile presentation

-   Display average rating and review count.
-   Display received reviews on the user's public profile.
-   Associate each review with the relevant gig and reviewer, using only
    information safe to display.
-   Keep the UI compact and consistent with the design system.
-   Make it clear when a user has not yet received reviews.

### Acceptance criteria

-   Both sides can independently submit a rating after confirmed
    completion.
-   Each side can submit only one rating per gig.
-   Ineligible users and gigs are rejected server-side.
-   Average rating and review count are calculated from persisted valid
    reviews.
-   A user cannot fabricate a review by changing request payloads.
-   Empty and populated review states work correctly.

------------------------------------------------------------------------

## Implementation 5 --- Gig-specific context in in-app chat

### Objective

When a worker starts a conversation from a gig listing, the owner must
immediately know which listing the worker is contacting them about.

### Requirements

-   Inspect the current chat schema and implementation before changing
    it.
-   Every gig-originated conversation must reference the relevant
    `gig_id`.
-   Persist the gig relationship in the database. Do not depend on the
    first message's text to identify the listing.
-   The conversation must retain its gig context when users revisit it.
-   Display a compact gig-context section in the conversation header or
    another appropriate location.
-   Show relevant details such as gig title, agreed/public payment
    information and current status, subject to the existing privacy and
    product rules.
-   Provide navigation back to the original listing when it remains
    accessible.
-   If the gig is closed, completed, cancelled, expired or deleted, show
    an appropriate unavailable state rather than breaking the
    conversation.
-   Prevent duplicate conversations for the same worker, owner and gig
    where the existing conversation model permits it.
-   Ensure a user cannot create a conversation with themselves.
-   Ensure the conversation participants are authorized to access the
    associated gig context.
-   Preserve existing message history and avoid destructive migrations.
-   Keep the existing chat capabilities intact, including persistent
    text messages, timestamps, read receipts, unread indicators,
    pagination and Supabase Realtime delivery where already implemented.
-   Do not rebuild the chat system or add attachments, voice/video
    calling, typing indicators or advanced presence as part of this
    task.

### Acceptance criteria

-   Starting chat from a listing reliably associates the conversation
    with that listing.
-   The owner can identify the relevant gig without asking the worker.
-   Reopening a conversation preserves the same gig context.
-   A conversation cannot be attached to an unrelated gig by
    manipulating the client.
-   Existing chat history and messaging behavior continue to work.

------------------------------------------------------------------------

## Implementation 6 --- Basic block and report functionality

### Objective

Add minimum viable safety controls without spending disproportionate
time on moderation infrastructure.

### Block user

-   Allow a user to block another user from an appropriate profile or
    chat action.
-   Prevent a blocked relationship from being used to initiate new
    conversations.
-   Prevent further messaging in an existing conversation where either
    participant has blocked the other.
-   Provide an unblock action.
-   Enforce blocking on the server, not only by hiding frontend
    controls.
-   Prevent self-blocking.
-   Prevent duplicate block records.
-   Ensure users cannot inspect or modify another user's block list.
-   Choose a clear, consistent behavior for existing conversations and
    apply it throughout the UI and API.

### Report user

Provide a simple report flow with these reasons:

-   Spam.
-   Fraud or suspicious activity.
-   Harassment.
-   Inappropriate behaviour.
-   Other.

Allow an optional short description.

### Report persistence

-   Store the reporter, reported user, optional related gig/conversation
    context, reason, description and creation timestamp where
    appropriate.
-   Use a simple status such as `pending`, `reviewed` or `resolved`.
-   Do not expose reports or moderation notes to ordinary users.
-   Prevent users from submitting malformed or excessively long
    descriptions.
-   Prevent self-reporting unless an existing product requirement
    explicitly calls for it.
-   Keep report submission independent from whether a user is blocked.

### Deliberately out of scope

-   Automated moderation.
-   AI moderation.
-   Complex admin dashboard.
-   Escalation workflows.
-   Moderator assignment systems.
-   Automated account suspension.
-   Advanced trust scoring.

A basic database-backed report record and straightforward block
enforcement are sufficient for V1.

### Acceptance criteria

-   Blocking prevents new contact and further messaging according to the
    chosen policy.
-   Unblocking restores the permitted behavior.
-   Block rules are enforced server-side.
-   A report is persisted with the correct authenticated reporter.
-   Ordinary users cannot read private reports or moderation records.
-   The feature remains small and maintainable.

------------------------------------------------------------------------

# 3. Final system-wide testing --- perform only after all six implementations

This is a separate final validation phase, not a seventh feature
implementation.

Do not test each feature only in isolation. Test the product as a real
marketplace with at least two independent test accounts and realistic
user journeys.

## Test setup

Use separate accounts:

-   **Account A:** Gig owner.
-   **Account B:** Worker.

If practical, use a third account to verify unauthorized access and
block/report edge cases.

Use test data only. Do not use real users' personal information.

## End-to-end journey A --- Owner creates and manages a gig

1.  Sign in as Account A.
2.  Complete or edit the profile.
3.  Select a valid location using the existing location flow.
4.  Create a gig with realistic details.
5.  Verify the gig appears in the owner's listing history.
6.  Verify the gig is discoverable within the correct radius.
7.  Verify it is not incorrectly discoverable outside the selected
    radius.
8.  Change location and radius and verify the results update.
9.  Verify invalid free-text locations cannot be saved.

## End-to-end journey B --- Worker discovers and contacts the owner

1.  Sign in as Account B.
2.  Complete or edit the profile.
3.  Find Account A's gig using location and radius filters.
4.  Open the gig.
5.  Start a conversation from that listing.
6.  Verify the conversation is associated with the correct `gig_id`.
7.  Verify Account A can identify the listing from the conversation
    context.
8.  Send messages in both directions.
9.  Verify persistence after refresh and after signing out and back in.
10. Verify unread indicators, read receipts and pagination where
    implemented.
11. Verify another unrelated gig does not appear as the conversation
    context.

## End-to-end journey C --- Agree, complete and build history

1.  As the owner, progress the gig through the valid lifecycle.
2.  Associate Account B as the actual worker using the legitimate
    existing flow.
3.  Verify unauthorized accounts cannot change the gig status.
4.  Request completion.
5.  Confirm completion from the other participant.
6.  Verify the gig becomes completed only after both confirmations.
7.  Verify it appears in Account B's completed-worker history.
8.  Verify it appears in Account A's owner gig history.

## End-to-end journey D --- Mutual ratings

1.  Verify Account B can rate Account A for the completed gig.
2.  Verify Account A can rate Account B for the completed gig.
3.  Verify both reviews appear on the correct profiles.
4.  Verify averages and review counts update correctly.
5.  Attempt to submit a second rating for the same participant and gig.
6.  Attempt to rate an incomplete gig.
7.  Attempt to rate as an unrelated third account.
8.  Verify all invalid attempts are rejected server-side.

## End-to-end journey E --- Block and report

1.  Submit a report from Account B about Account A using a test reason.
2.  Verify the report is stored and inaccessible to ordinary users.
3.  Block Account A from Account B.
4.  Verify new contact is prevented.
5.  Verify the existing conversation follows the chosen
    blocked-conversation policy.
6.  Verify Account A cannot bypass the restriction through a direct API
    request.
7.  Unblock Account A.
8.  Verify the permitted interaction behavior is restored.

## End-to-end journey F --- Regression and security checks

Verify:

-   Existing authentication methods still work.
-   Existing routes and navigation still work.
-   Existing gig creation and editing still work.
-   Existing location and radius filtering still work.
-   Existing chat messages remain intact.
-   Existing Supabase Realtime behavior still works.
-   Database RLS policies protect private data.
-   API endpoints enforce authorization independently of frontend
    controls.
-   Invalid IDs, unauthorized users, duplicate requests and stale states
    are handled safely.
-   Mobile and desktop layouts are usable.
-   Loading, empty, error and success states are consistent.
-   No coordinates or private information leak into public UI.
-   No unexpected console errors, failed network requests or database
    errors remain.

## Final test report

At the end, provide a concise report containing:

  Area                          Result
  ----------------------------- --------------------------
  Location and radius UI        Pass / Fail / Not tested
  Gig lifecycle                 Pass / Fail / Not tested
  Profiles and gig history      Pass / Fail / Not tested
  Mutual ratings                Pass / Fail / Not tested
  Gig-specific chat context     Pass / Fail / Not tested
  Block and report              Pass / Fail / Not tested
  Existing authentication       Pass / Fail / Not tested
  Existing chat regression      Pass / Fail / Not tested
  RLS and API authorization     Pass / Fail / Not tested
  Mobile and desktop UI         Pass / Fail / Not tested
  Build, lint and type checks   Pass / Fail / Not tested

For every failure, include:

-   Reproduction steps.
-   Expected behavior.
-   Actual behavior.
-   Relevant file/API/database area.
-   Whether it is a blocker or a non-blocking issue.

Do not mark a test as passed unless it was actually executed. Clearly
distinguish automated tests from manual tests.

------------------------------------------------------------------------

# 4. Definition of done

FindYourGig V1 is ready for final review when:

-   All six implementation workstreams have been completed in order.
-   Existing features have been preserved and regression-tested.
-   Database changes are represented by migrations.
-   Server-side authorization and relevant RLS policies are verified.
-   Gig completion is based on confirmation by both actual participants.
-   Gig history and ratings are derived from valid persisted
    relationships.
-   Every gig-originated conversation retains its correct gig context.
-   Block and report work without unnecessary moderation infrastructure.
-   Mobile and desktop interfaces are polished and consistent.
-   The final end-to-end test report is complete.
-   `AGENT_IMPLEMENTATION_TRACK.md` reflects the final implementation
    and remaining known issues.

## 5. Final handoff requirements

At completion, update `AGENT_IMPLEMENTATION_TRACK.md` with:

1.  Summary of all six completed workstreams.
2.  Architecture and database changes.
3.  Migration names and relevant schema changes.
4.  API routes/services added or changed.
5.  Frontend routes/components added or changed.
6.  Authorization and RLS changes.
7.  Tests run and their actual results.
8.  Known issues and deferred work.
9.  Exact commands required to run the project.
10. Final Git status and current branch.

Do not claim that the application is production-ready merely because the
build passes. Report what was actually implemented and tested.

**Execution priority:** Correctness and preservation of existing
functionality first; clean UX second; optional polish last. Do not spend
time building deferred features.
