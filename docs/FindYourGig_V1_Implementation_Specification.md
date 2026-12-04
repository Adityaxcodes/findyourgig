# FindYourGig V1 --- Final Implementation Specification

**Document purpose:** Product and engineering blueprint for implementing
FindYourGig V1.\
**Audience:** Opus / implementation agent, frontend and backend
developers.\
**Status:** Product decisions finalized; implementation may begin after
inspecting the existing repository.

------------------------------------------------------------------------

## 1. Product definition

FindYourGig is a hyperlocal, two-sided gig marketplace connecting people
who need temporary work completed with people looking for temporary work
opportunities.

A single authenticated account can perform both capabilities:

-   **Gig creator:** publishes and manages work opportunities.
-   **Gig worker:** discovers gigs and contacts creators.

These are not separate account types. Do not introduce permanent
`CREATOR` or `WORKER` roles.

### Core product rules

1.  One account per user.
2.  One Supabase authentication system.
3.  One Supabase PostgreSQL database for application data.
4.  Users can publish multiple gigs and browse gigs published by others.
5.  Users can only edit, close, reopen or delete their own gigs.
6.  Marketplace functionality requires authentication.
7.  No in-app payments, applications, hiring workflow or messaging in
    V1.
8.  After successful authentication and profile completion, users land
    on Browse Gigs.

------------------------------------------------------------------------

## 2. Existing project context and technology decisions

The existing project is named **FindYourGig**.

Known architecture and decisions:

-   Repository: `Adityaxcodes/findyourgig`
-   Frontend directory: `client/`
-   Backend directory: `server/`
-   Frontend: Next.js + TypeScript
-   Backend: Express.js + TypeScript
-   Authentication: Supabase Phone OTP, with Vonage used for SMS
    delivery
-   Database: Supabase PostgreSQL
-   ORM: Drizzle ORM
-   Styling: preserve the existing design system and established visual
    identity
-   Existing authentication has been implemented and tested; do not
    replace or unnecessarily modify it.

### Visual identity constraints

Preserve the existing FindYourGig design context:

-   Use only Soft Sage, Deep Olive and Pure Black as the established
    brand palette.
-   Do not introduce additional brand colors or gradients.
-   Humane is the display font already selected for the brand.
-   Use a regular sans-serif for interface/body text.
-   Inspect `client/design/context.md` and existing styles/components
    before changing UI.
-   Reuse existing components and conventions where practical.

### Architecture

``` text
Next.js frontend (client/)
        |
        | HTTPS / REST API + Supabase access token
        v
Express.js backend (server/)
        |
        | Supabase token verification
        | business logic / validation / authorization
        | Drizzle ORM
        v
Supabase PostgreSQL
        |
        +-- Supabase-managed auth.users
        +-- public.users (application profiles)
        +-- public.gigs (marketplace listings)

Supabase Storage
        |
        +-- profile photos
```

Responsibilities:

  Technology         Responsibility
  ------------------ ---------------------------------------------------
  Next.js            Pages, navigation, forms and UI
  Express.js         API, business logic, validation and authorization
  TypeScript         Type safety
  Supabase Auth      Phone OTP and JWT sessions
  PostgreSQL         Application data
  Drizzle ORM        Schema, migrations and database queries
  PostGIS            Geographic distance calculations
  Supabase Storage   Profile photos

**Important:** Supabase Auth and application data use the same Supabase
PostgreSQL project, but authentication-managed records and application
tables have different responsibilities. Do not create a separate
PostgreSQL database unless the existing project inspection proves that
the current architecture differs.

Never expose the Supabase service-role key or database connection
credentials to the browser.

------------------------------------------------------------------------

## 3. Final route specification

  Route           Page                     Access
  --------------- ------------------------ ---------------
  `/`             Marketing landing page   Public
  `/login`        Existing user login      Public
  `/signup`       New user registration    Public
  `/verify-otp`   OTP verification         Public
  `/browse`       Gig discovery            Authenticated
  `/gigs/[id]`    Individual gig details   Authenticated
  `/create-gig`   Publish a gig            Authenticated
  `/my-gigs`      Manage own gigs          Authenticated
  `/profile`      User profile             Authenticated

### Navigation behavior

-   Successful login → `/browse`
-   Successful signup → profile completion if required, then `/browse`
-   Logo click → `/browse` when authenticated
-   Create Gig → `/create-gig`
-   My Gigs → `/my-gigs`
-   Profile → `/profile`
-   Logout → `/login`

Protect authenticated routes. If an unauthenticated user requests a
protected route, redirect to login and preserve the intended destination
where practical.

Do not create separate dashboards or authentication flows for creators
and workers.

------------------------------------------------------------------------

## 4. Page specifications

### 4.1 Browse Gigs --- `/browse`

**Purpose:** Help authenticated users discover available work
opportunities.

#### Navigation

-   FindYourGig logo
-   Browse Gigs
-   Create Gig
-   My Gigs
-   Profile/avatar

#### Location selector

-   Request device/browser location permission when appropriate.
-   Default search radius: **10 km**.
-   Allow manual location selection.
-   Allow users to change their selected search location.
-   Provide radius options: 5 km, 10 km, 20 km and 50 km.
-   Preserve the selected search location and radius during the browsing
    session.
-   If location permission is denied or unavailable, provide manual
    location selection.
-   The worker's selected search location is separate from their profile
    location. Changing the search location must not silently update the
    profile.

#### Search

Search gig title and description by keyword.

#### Filters

  Filter          Behavior
  --------------- -------------------------------------
  Keyword         Search title and description
  Category        Select predefined category or Other
  Payment range   Minimum and maximum amount
  Payment type    Fixed, hourly, daily, negotiable
  Work date       Specific date or date range
  Radius          5, 10, 20 or 50 km

#### Gig cards

Display:

-   Gig title
-   Category
-   Short description
-   Payment amount and payment type
-   Work date
-   Duration
-   Distance from selected search location
-   Creator's full name

Do not display creator phone numbers on browse cards.

#### Discovery eligibility

A gig is discoverable only when all conditions hold:

-   Status is `OPEN`.
-   It is not soft-deleted.
-   Its expiry timestamp is later than the current time.
-   It is within the selected radius.
-   It matches the active filters.

A user's own gigs may appear in Browse Gigs if they satisfy the same
discovery conditions. Clearly identify the user's own listings.

#### Empty/error states

Support:

-   No gigs available.
-   No gigs within selected radius.
-   No gigs matching filters.
-   Location unavailable.
-   Network failure.
-   Loading state and retry.

Provide clear-filter and radius-adjustment actions.

#### Excluded from V1

-   Saved gigs/wishlists
-   AI recommendations
-   Social-media-style feed
-   Applications
-   Personalized ranking
-   In-app messaging

------------------------------------------------------------------------

### 4.2 Gig Details --- `/gigs/[id]`

**Purpose:** Present the complete information a worker needs before
contacting the creator.

#### Sections

1.  **Overview:** title, category, description.
2.  **Work details:** location/locality, date, start time, duration.
3.  **Payment:** amount, payment type and payment terms.
4.  **Requirements:** required skills, experience and additional
    instructions.
5.  **Creator:** creator's full name and phone number.

#### Contact behavior

-   Display the creator's phone number on the details page.
-   Use a clickable `tel:` link on supported devices.
-   On desktop, allow the number to be copied.
-   Only authenticated users can retrieve gig details.
-   Do not show a misleading Contact Creator action when the
    authenticated user is viewing their own gig.

#### Status behavior

-   Open: show full details and contact information.
-   Closed: show closed status; it is not an available opportunity.
-   Expired: show expired status.
-   Deleted: return an unavailable/not-found response.

The API must enforce access and visibility rules. Do not rely only on
hiding UI elements.

**Phone privacy disclosure:** Creators must be told before publishing
that their phone number will be visible to authenticated marketplace
users who open their gig details.

**Location privacy:** Show the selected locality/address needed to
understand the work location, but do not expose raw latitude/longitude
in API responses unnecessarily. Avoid encouraging publication of private
residential addresses. The exact public-address policy should be
confirmed before launch if users may post home addresses.

------------------------------------------------------------------------

### 4.3 Create Gig --- `/create-gig`

**Purpose:** Allow any authenticated user to publish a work opportunity.

#### Section A --- Basic information

  Field             Type                       Required
  ----------------- -------------------------- ----------------------
  Gig title         Text, max 150 characters   Yes
  Category          Dropdown                   Yes
  Custom category   Text, conditional          If category is Other
  Description       Textarea                   Yes

Initial predefined categories:

-   Delivery & Logistics
-   Event Assistance
-   Household Work
-   Cleaning
-   Construction & Labour
-   Retail & Sales
-   Food & Hospitality
-   Technical & IT
-   Education & Tutoring
-   Office & Administrative
-   Photography & Media
-   Other

Maintain category values centrally so frontend and backend do not drift.
If `Other` is selected, require a custom category description.

Suggested stable enum/code values:

``` text
DELIVERY_LOGISTICS
EVENT_ASSISTANCE
HOUSEHOLD_WORK
CLEANING
CONSTRUCTION_LABOUR
RETAIL_SALES
FOOD_HOSPITALITY
TECHNICAL_IT
EDUCATION_TUTORING
OFFICE_ADMINISTRATIVE
PHOTOGRAPHY_MEDIA
OTHER
```

#### Section B --- Work location

  Field                               Type                       Required
  ----------------------------------- -------------------------- ----------
  Work location/address or locality   Location selector + text   Yes
  Latitude                            Geographic coordinate      Yes
  Longitude                           Geographic coordinate      Yes

The gig location is where the work is performed. It is not automatically
the creator's current location.

Validate latitude and longitude ranges. Store a spatial point for
discovery.

#### Section C --- Schedule

  Field           Type                     Required
  --------------- ------------------------ ----------
  Work date       Date picker              Yes
  Start time      Time picker              Yes
  Duration        Positive numeric value   Yes
  Duration unit   Hours or days            Yes

V1 supports one scheduled work date per gig. Do not implement recurring
schedules or multi-day date ranges in V1.

#### Section D --- Payment

Payment types:

-   Fixed
-   Hourly
-   Daily
-   Negotiable

  Field            Type               Required
  ---------------- ------------------ ----------------------------
  Payment type     Dropdown           Yes
  Payment amount   Positive numeric   Required except negotiable
  Payment terms    Textarea           Optional

Currency: INR (₹).

Rules:

-   Fixed, hourly and daily payment require a positive amount.
-   Negotiable payment must not require an amount; store amount as
    `NULL`.
-   Do not treat zero as a valid payment amount.

#### Section E --- Requirements

  Field                     Required
  ------------------------- ----------
  Required skills           Optional
  Experience                Optional
  Additional instructions   Optional

#### Section F --- Submission

-   Preview
-   Publish Gig
-   Cancel

#### Submission behavior

1.  Validate inputs in the frontend for usability.
2.  Send request to Express.
3.  Verify Supabase access token in Express.
4.  Derive creator ID from the verified identity.
5.  Validate request again on the backend.
6.  Calculate and persist expiry timestamp from work date and work
    timezone.
7.  Insert gig through Drizzle.
8.  Return the created gig.
9.  Show confirmation.
10. Navigate to the created gig or My Gigs.

Never accept `creator_id` as an authoritative value from the frontend.

------------------------------------------------------------------------

### 4.4 My Gigs --- `/my-gigs`

**Purpose:** Let users manage all gigs they have published.

Tabs:

  Tab       Contents
  --------- ----------------------------
  Open      Active gigs
  Closed    Manually closed gigs
  Expired   Automatically expired gigs

Each gig should support applicable actions:

-   View
-   Edit
-   Close
-   Reopen
-   Delete

All queries and mutations must be restricted to the authenticated
creator ID.

#### Action rules

-   Open gig: view, edit, close, delete.
-   Closed gig: view, edit, reopen if eligible, delete.
-   Expired gig: view, edit, reopen only after selecting a valid future
    work date, delete.
-   Deleted gig: excluded from normal lists and cannot be reopened
    through normal V1 operations.

Use soft deletion rather than immediately removing the record. Preserve
`deleted_at` for auditability and safe handling.

Do not implement worker applications, applicant management,
shortlisting, hiring or revenue dashboards.

------------------------------------------------------------------------

### 4.5 Profile --- `/profile`

**Purpose:** Maintain basic user identity.

  Field                   Source                Editable
  ----------------------- --------------------- ----------
  Full name               Application profile   Yes
  Phone number            Supabase Auth         No
  Location                Application profile   Yes
  Profile photo           Supabase Storage      Yes
  Account creation date   System                No

Actions:

-   View profile
-   Edit full name
-   Change profile location
-   Upload/change profile photo
-   Save changes
-   Log out

Phone number must come from the authenticated Supabase identity and must
not be independently editable through the profile form.

Create or complete the application profile after signup if it does not
exist.

Do not implement KYC, public ratings, reviews, reputation scores or
verified badges in V1.

------------------------------------------------------------------------

## 5. Database specification

Inspect the existing database and Drizzle schema before creating
migrations. Reuse or reconcile existing tables rather than blindly
creating duplicates.

### 5.1 Supabase-managed `auth.users`

Supabase manages authentication records, including:

-   User UUID
-   Phone number
-   Phone verification state
-   Authentication metadata
-   Creation timestamp

Do not create or modify Supabase-managed auth records manually through
Drizzle.

### 5.2 Application table: `public.users`

One application profile per Supabase Auth user.

  Column                PostgreSQL type    Constraint
  --------------------- ------------------ ----------------------------
  `id`                  UUID               PK, FK to `auth.users(id)`
  `full_name`           VARCHAR(100)       Required
  `location_name`       VARCHAR(255)       Optional
  `latitude`            DOUBLE PRECISION   Optional
  `longitude`           DOUBLE PRECISION   Optional
  `profile_photo_url`   TEXT               Optional
  `created_at`          TIMESTAMPTZ        Default now()
  `updated_at`          TIMESTAMPTZ        Updated on modification

The profile ID must equal the Supabase Auth UUID.

Do not store a second independently editable phone number in this table.
Retrieve it from the verified Supabase identity when needed.

Use an appropriate profile-creation strategy after signup. It must be
safe to retry and must not create duplicate profiles.

### 5.3 Application table: `public.gigs`

One row per gig.

  Column                      PostgreSQL type         Constraint
  --------------------------- ----------------------- --------------------------
  `id`                        UUID                    PK
  `creator_id`                UUID                    FK to `public.users(id)`
  `title`                     VARCHAR(150)            Required
  `description`               TEXT                    Required
  `category`                  VARCHAR(60)             Required
  `custom_category`           VARCHAR(100)            Conditional
  `location_name`             VARCHAR(255)            Required
  `latitude`                  DOUBLE PRECISION        Required
  `longitude`                 DOUBLE PRECISION        Required
  `location_point`            GEOGRAPHY(POINT,4326)   Spatial value
  `work_date`                 DATE                    Required
  `start_time`                TIME                    Required
  `duration`                  NUMERIC(8,2)            Positive
  `duration_unit`             VARCHAR(10)             `HOURS` / `DAYS`
  `payment_type`              VARCHAR(20)             Required
  `payment_amount`            NUMERIC(12,2)           Nullable for negotiable
  `payment_terms`             TEXT                    Optional
  `required_skills`           TEXT\[\]                Optional
  `experience`                TEXT                    Optional
  `additional_instructions`   TEXT                    Optional
  `work_timezone`             VARCHAR(64)             Required
  `expires_at`                TIMESTAMPTZ             Required
  `status`                    VARCHAR(20)             Required
  `created_at`                TIMESTAMPTZ             Default now()
  `updated_at`                TIMESTAMPTZ             Updated on modification
  `deleted_at`                TIMESTAMPTZ             Nullable

Suggested status values:

``` text
OPEN
CLOSED
EXPIRED
DELETED
```

Prefer soft deletion with `deleted_at`; decide whether `DELETED` is
stored as a status or whether deletion is represented solely by
`deleted_at`, and keep the implementation consistent. Do not create two
competing sources of truth.

### 5.4 Geographic data

Store both latitude/longitude and a PostGIS geography point:

-   Latitude/longitude are convenient for application inputs and
    display.
-   `GEOGRAPHY(POINT,4326)` supports distance calculations in meters.
-   Keep the point synchronized with coordinates on every insert/update.
-   Use a GiST index on the geography point.
-   Use PostGIS distance functions for radius filtering and distance
    returned to the client.

Confirm PostGIS is enabled in the Supabase project before creating
migrations.

### 5.5 Constraints and indexes

Implement database constraints where practical:

-   Profile ID matches an Auth user.
-   Valid category and payment type.
-   Positive duration.
-   Positive amount when payment is not negotiable.
-   `payment_amount IS NULL` for negotiable payment.
-   Valid coordinate ranges.
-   Required custom category when category is Other.
-   Valid status and duration unit.
-   Required work timezone and expiry timestamp.

Suggested indexes:

-   `gigs(creator_id)`
-   `gigs(status)`
-   `gigs(work_date)`
-   `gigs(expires_at)`
-   GiST index on `gigs(location_point)`
-   Additional composite indexes based on the actual browse query and
    query plan.

------------------------------------------------------------------------

## 6. Gig lifecycle and automatic expiry

**Final product decision:** A gig expires at the end of its selected
work date, using the gig's work-location timezone.

Example: A gig scheduled for 5 December in Hyderabad remains eligible
throughout that local calendar date and expires at the end of 5 December
in the selected timezone.

### Lifecycle

``` text
                Creator publishes
                       |
                       v
                     OPEN
                    /    \
           Creator closes  Work-date expiry
                  |              |
                  v              v
                CLOSED        EXPIRED
                  |              |
            Eligible reopen   Set new future
                  |            work date
                  v              |
                 OPEN <----------+
```

### Expiry implementation

Use two safeguards:

**1. Discovery eligibility check**

Every browse query must enforce:

``` sql
status = 'OPEN'
AND deleted_at IS NULL
AND expires_at > CURRENT_TIMESTAMP
```

This ensures expired gigs are not discoverable even if a scheduled
status-update task has not yet run.

**2. Scheduled expiry task**

Run a backend scheduled task that updates eligible records:

``` text
OPEN -> EXPIRED
```

Use the stored `expires_at` timestamp. Do not rely on the server's local
timezone.

The task must not change manually closed gigs into expired gigs unless
product logic explicitly requires it. For V1, only `OPEN` gigs need the
automatic transition.

### Reopening rules

-   Closed gig with expiry in the future: creator may reopen.
-   Expired gig: creator must select a new future work date and valid
    schedule before reopening.
-   Deleted gig: cannot be reopened through normal V1 functionality.
-   A past-date gig must never become discoverable merely because its
    status is changed to `OPEN`.

Validate these rules in the backend, not only in the UI.

### Timezone correctness

-   Store a valid IANA timezone for each gig, such as `Asia/Kolkata`.
-   Calculate the end of the selected work date in that timezone.
-   Convert the resulting instant to UTC and store it in `expires_at`.
-   Use timezone-aware date handling; do not assume the server timezone
    equals the gig timezone.
-   Validate that the work date is not in the past at publication time.

------------------------------------------------------------------------

## 7. API specification

All application API requests should use the Express backend.

Authenticated requests use:

``` http
Authorization: Bearer <SUPABASE_ACCESS_TOKEN>
Content-Type: application/json
```

Express must verify the token with Supabase Auth. Do not merely decode
JWT contents. Derive the user ID from the verified identity.

### 7.1 Gig APIs

  Method   Endpoint                 Purpose
  -------- ------------------------ ------------------------
  GET      `/api/gigs`              Browse and filter gigs
  GET      `/api/gigs/:id`          Retrieve gig details
  POST     `/api/gigs`              Create gig
  PATCH    `/api/gigs/:id`          Edit own gig
  PATCH    `/api/gigs/:id/close`    Close own gig
  PATCH    `/api/gigs/:id/reopen`   Reopen own gig
  DELETE   `/api/gigs/:id`          Soft-delete own gig

#### Browse request example

``` http
GET /api/gigs?latitude=17.3850&longitude=78.4867&radius=10&category=DELIVERY_LOGISTICS&paymentType=HOURLY&page=1&limit=20
```

Response should include:

-   Matching gig records.
-   Distance from selected coordinates.
-   Pagination metadata.
-   Payment and creator display information needed for cards.

Validate query parameters, cap the maximum radius and page size, and
never interpolate untrusted query values into SQL.

#### Create request example

``` json
{
  "title": "Event Assistance Required",
  "description": "Need assistance managing an event.",
  "category": "EVENT_ASSISTANCE",
  "locationName": "Madhapur, Hyderabad",
  "latitude": 17.4483,
  "longitude": 78.3915,
  "workDate": "2026-12-05",
  "startTime": "09:00",
  "duration": 5,
  "durationUnit": "HOURS",
  "workTimezone": "Asia/Kolkata",
  "paymentType": "FIXED",
  "paymentAmount": 800,
  "paymentTerms": "Paid after completion",
  "requiredSkills": ["Communication"],
  "experience": null,
  "additionalInstructions": null
}
```

`creatorId` must not be accepted as an authoritative client-provided
value.

For negotiable payment:

``` json
{
  "paymentType": "NEGOTIABLE",
  "paymentAmount": null
}
```

### 7.2 Profile APIs

  Method   Endpoint          Purpose
  -------- ----------------- ----------------------
  GET      `/api/users/me`   Retrieve own profile
  PATCH    `/api/users/me`   Update own profile

Use Supabase Storage for profile photo upload, with an appropriate
bucket and user-scoped storage policies. The exact upload mechanism
should be selected after inspecting the existing Supabase client setup.

### 7.3 Response conventions

Success:

``` json
{
  "success": true,
  "data": {},
  "message": "Operation completed successfully"
}
```

Error:

``` json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please check the submitted information",
    "details": {}
  }
}
```

HTTP status conventions:

-   `200` --- successful retrieval/update
-   `201` --- successfully created
-   `400` --- invalid input
-   `401` --- unauthenticated
-   `403` --- authenticated but unauthorized
-   `404` --- resource not found or unavailable
-   `409` --- conflicting state
-   `500` --- unexpected server error

Use consistent error codes and avoid exposing raw database errors.

------------------------------------------------------------------------

## 8. Authentication, authorization and security requirements

### Authentication

-   Preserve the existing Supabase OTP implementation.
-   Send the current Supabase access token with authenticated API
    requests.
-   Verify the token in Express.
-   Reject invalid and expired tokens.
-   Obtain user UUID from verified identity.
-   Do not trust user IDs supplied in request bodies.

### Authorization

-   Users can only modify their own profiles.
-   Users can only modify their own gigs.
-   Users cannot impersonate another creator.
-   Users cannot reopen deleted gigs.
-   Users cannot bypass authorization by changing a URL or request
    payload.
-   All ownership checks must happen on the server.

### Database security

-   Database connection credentials remain server-side.
-   Service-role credentials never enter frontend code.
-   Use parameterized Drizzle operations.
-   Apply appropriate RLS policies, especially for any direct
    browser-to-Supabase access.
-   Keep profile photo storage access user-scoped.
-   Do not expose sensitive profile or authentication metadata.

### Phone number privacy

-   Do not include phone numbers in browse cards.
-   Expose creator phone number only through authenticated gig details.
-   Inform creators that authenticated marketplace users viewing their
    gig details can see their phone number.
-   Source the number from Supabase Auth rather than a separately
    editable profile field.

### Location privacy

-   Use coordinates for geographic calculations.
-   Do not return raw coordinates unnecessarily.
-   Keep a user's search location separate from profile location.
-   Avoid exposing private residential coordinates.
-   Display only the location detail needed for a worker to understand
    where the job is performed.

------------------------------------------------------------------------

## 9. V1 scope boundaries

### Included

-   Phone OTP authentication
-   Single account supporting both capabilities
-   Browse gigs
-   Search and filters
-   Device location with manual selection
-   Default 10 km radius
-   Radius options: 5, 10, 20, 50 km
-   Gig details
-   Creator phone number on details page
-   Create gigs
-   Predefined categories plus Other
-   Fixed, hourly, daily and negotiable payment
-   My Gigs
-   Edit, close, reopen and soft-delete own gigs
-   Automatic expiry at end of work date
-   Basic user profile
-   Profile photo upload
-   Responsive UI
-   Loading, empty, error and not-found states

### Explicitly excluded

-   In-app payments or escrow
-   In-app messaging/chat
-   Gig applications
-   Worker selection/hiring workflow
-   Ratings and reviews
-   KYC or government ID verification
-   Notifications
-   Saved gigs
-   AI recommendations
-   Monetization/subscriptions
-   Admin analytics dashboard
-   Recurring gigs
-   Multi-day date ranges
-   Gig image uploads

Do not add excluded features without explicit approval.

------------------------------------------------------------------------

## 10. Implementation roadmap

Implement in the following order, keeping each milestone independently
testable.

### Milestone 0 --- Repository and architecture inspection

Before changing files:

1.  Inspect the entire relevant project structure.
2.  Read existing authentication implementation.
3.  Inspect frontend routes and shared components.
4.  Inspect Express middleware and API structure.
5.  Inspect existing Drizzle schema and migrations.
6.  Inspect Supabase client initialization and environment variables.
7.  Inspect `client/design/context.md` and current design tokens.
8.  Check whether PostGIS is enabled.
9.  Identify existing functionality that can be reused.
10. Report conflicts between the existing project and this
    specification.

**Do not modify files during this inspection milestone.**

Deliver an inspection report with:

-   Current architecture
-   Existing relevant files
-   Existing database schema
-   Existing auth flow
-   Required migrations
-   Missing dependencies
-   Risks and proposed implementation sequence

Wait for approval before implementation.

### Milestone 1 --- Database foundation

-   Enable/verify PostGIS.
-   Create or reconcile `public.users`.
-   Create or reconcile `public.gigs`.
-   Add foreign keys and constraints.
-   Add spatial and query indexes.
-   Implement Drizzle schema and migrations.
-   Verify migration against the existing database.
-   Implement profile creation strategy.

Do not destroy existing data or reset the database.

### Milestone 2 --- User profile

-   Create/complete profile after signup.
-   Retrieve profile.
-   Update full name and location.
-   Upload/change profile photo.
-   Read phone number from Supabase Auth.
-   Implement logout behavior if not already complete.

### Milestone 3 --- Create Gig

-   Build form using existing design system.
-   Implement client validation.
-   Implement backend validation.
-   Verify Supabase token.
-   Derive creator ID from verified identity.
-   Persist gig through Drizzle.
-   Test all payment types, including negotiable.
-   Test category Other.
-   Test invalid dates, coordinates and amounts.

### Milestone 4 --- My Gigs

-   List authenticated user's gigs.
-   Add Open, Closed and Expired tabs.
-   Implement edit.
-   Implement close.
-   Implement reopen with eligibility rules.
-   Implement soft-delete.
-   Verify ownership restrictions.

### Milestone 5 --- Browse Gigs

-   Implement device location permission.
-   Implement manual location selection.
-   Implement default 10 km radius.
-   Implement PostGIS radius discovery.
-   Implement search.
-   Implement filters.
-   Implement pagination.
-   Display distance and card details.
-   Implement empty/loading/error states.

### Milestone 6 --- Gig Details

-   Fetch gig by ID.
-   Display complete gig details.
-   Display creator's phone number to authenticated users.
-   Add mobile `tel:` action and desktop copy action.
-   Handle own gig, closed, expired and deleted states.
-   Protect private fields.

### Milestone 7 --- Integration and hardening

-   Test login/signup and session persistence.
-   Test authenticated route protection.
-   Test token expiration.
-   Test authorization and ID tampering.
-   Test creator ownership.
-   Test location permissions and manual selection.
-   Test radius and filters.
-   Test expiry across timezone boundaries.
-   Test reopening.
-   Test responsive layouts.
-   Test API validation and failure states.
-   Verify no secrets are exposed in frontend bundles or Git.

------------------------------------------------------------------------

## 11. Acceptance criteria

V1 is ready for release only when all of the following are true.

### Account and authentication

-   A user can sign up and log in using the existing OTP flow.
-   The same account can both publish and browse.
-   Authenticated users land on Browse Gigs.
-   Protected routes reject unauthenticated users.

### Profile

-   A profile is associated with the correct Supabase UUID.
-   Full name and location can be updated.
-   Profile photo can be uploaded.
-   Phone number comes from Supabase Auth and is not independently
    editable.

### Publishing

-   Authenticated users can publish valid gigs.
-   Creator ID is derived by the backend.
-   All required fields are validated.
-   Negotiable gigs can have a null payment amount.
-   Other category requires a custom description.
-   Invalid or past work dates are rejected.

### Management

-   Users see only their own gigs in My Gigs.
-   Users can edit and close their own gigs.
-   Users can reopen eligible gigs.
-   Expired gigs require a new future work date before reopening.
-   Users cannot modify another user's gigs.
-   Deletion is soft deletion.

### Discovery

-   Browse defaults to a 10 km radius.
-   Users can use device location or manual location.
-   Users can change the selected location.
-   Search and filters work together.
-   Only eligible open gigs are discoverable.
-   Distance is calculated geographically, not using straight-line
    approximations on latitude/longitude degrees.
-   Pagination works.

### Details and contact

-   Authenticated users can view eligible gig details.
-   Creator name and phone number are displayed.
-   Phone numbers are absent from browse cards.
-   Users cannot contact themselves through a misleading contact action.
-   Deleted or unavailable gigs are handled correctly.

### Security

-   No service-role key or database secret is exposed to the browser.
-   JWTs are verified server-side.
-   Every mutation enforces ownership.
-   Request payloads cannot impersonate another user.
-   Storage policies prevent unauthorized profile-photo access.
-   RLS strategy is documented and tested.

------------------------------------------------------------------------

## 12. Instructions to the implementation agent

You are implementing FindYourGig V1 against this specification.

Follow these rules:

1.  **Inspect before coding.** Do not assume the repository matches this
    document perfectly.
2.  Preserve working Supabase OTP authentication.
3.  Preserve the existing project structure unless a change is
    justified.
4.  Preserve the established FindYourGig design identity.
5.  Do not duplicate existing utilities, components, clients or
    middleware.
6.  Do not introduce unnecessary dependencies.
7.  Do not create duplicate tables or migrations.
8.  Do not reset or destroy existing database data.
9.  Do not expose secrets in frontend code.
10. Do not trust client-supplied user IDs.
11. Validate on both frontend and backend.
12. Enforce ownership and authorization on the backend.
13. Implement one milestone at a time.
14. Test each milestone before moving to the next.
15. Report files changed, migrations created, environment variables
    required, commands to run and tests performed.
16. If an implementation decision conflicts with this specification or
    the existing architecture, explain the conflict and ask before
    making a significant product or architectural change.
17. Do not implement excluded V1 features.

### First action required

Start with **Milestone 0 --- Repository and architecture inspection**.

Do not modify any files yet.

Return a structured inspection report and wait for approval before
implementing the database foundation.

------------------------------------------------------------------------

**End of FindYourGig V1 Implementation Specification**
