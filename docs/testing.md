# Maggie / FindYourGig --- API, Edge-Case & Security Test Plan

> **Purpose:** Use this document as the QA execution brief for an
> autonomous coding agent (Antigravity). Audit the existing
> implementation, discover every real endpoint, test the complete API
> surface and critical user journeys, and produce an evidence-based
> report.
>
> **Project:** Maggie / FindYourGig\
> **Frontend:** Next.js\
> **Backend:** Express + TypeScript\
> **Auth / database:** Supabase Auth + Supabase PostgreSQL\
> **ORM:** Drizzle\
> **Geospatial search:** PostGIS (verify that the extension and
> implementation actually exist before testing them)

------------------------------------------------------------------------

## 0. Agent operating instructions --- read first

You are acting as an independent senior QA engineer and
application-security tester. Your first responsibility is to understand
the current code. Do not assume that this document describes the exact
state of the repository.

### Mandatory rules

1.  **Inspect before testing.** Read the project instructions, README,
    environment templates, server entry point, all route files,
    middleware, validators/schemas, Drizzle schema, migrations, database
    helpers, frontend API calls, and package scripts.
2.  **Discover endpoints from source code.** Build an inventory of every
    registered HTTP method + path, including health checks, auth,
    user/profile, gig, and any admin/internal routes. Include routes
    mounted under prefixes. Do not invent missing routes.
3.  **Separate reality from expectations.** Mark every feature as:
    -   `IMPLEMENTED` --- found in code and reachable;
    -   `PARTIAL` --- code exists but is incomplete or not wired;
    -   `PLANNED / MISSING` --- expected product behavior but no
        implementation found;
    -   `BLOCKED` --- cannot test due to missing credentials, external
        service, migration, or environment.
4.  **Do not make unapproved product changes.** This is a test/audit
    task, not a feature-building task. Do not silently change business
    logic, schema, migrations, auth configuration, environment
    variables, or dependencies to make tests pass.
5.  **Never run destructive tests against production.** Confirm the
    Supabase project and API base URL are a development/test
    environment. If this cannot be established, perform read-only
    inspection and report that write/delete tests are blocked.
6.  **Use dedicated test accounts and test records.** Do not alter or
    delete real user data. Do not use the existing four populated user
    profiles as disposable test data.
7.  **Protect secrets.** Never print, commit, paste into reports, or
    expose `SUPABASE_SERVICE_ROLE_KEY`, access tokens, refresh tokens,
    OTPs, database passwords, or full `.env` contents. Report only
    variable names and whether they are configured.
8.  **No real-world abuse.** Do not spam OTP delivery, brute-force
    credentials, flood endpoints, run denial-of-service tests, or send
    high-volume load tests. Rate-limit checks must be low-volume and
    controlled.
9.  **Do not weaken security to get a green test.** Never disable auth,
    RLS, validation, rate limits, CORS, or database constraints for test
    convenience.
10. **Do not treat a passing HTTP status as sufficient.** Verify
    response shape, database state, ownership, side effects, and absence
    of sensitive data.
11. **Do not fabricate test results.** Every result must include the
    request/test performed and observed evidence. If not executed, label
    it `NOT RUN`.
12. **Preserve existing work.** Do not reset branches, rewrite Git
    history, delete user files, or overwrite unrelated changes.

### Before any write test

-   Identify the active API base URL and Supabase project.
-   Confirm that the environment is non-production.
-   Confirm that migrations are already applied to the test database.
-   Create or identify at least two disposable test users: **User A**
    and **User B**.
-   Record test-created row IDs so they can be cleaned up safely.
-   If any condition is uncertain, stop write tests and report the
    blocker.

------------------------------------------------------------------------

## 1. Product and architecture context

Maggie is a hyperlocal gig marketplace. A user can create gigs and can
also discover/apply to the product as a worker; there are no permanent
creator/worker account roles. The backend must derive the authenticated
user's identity from a verified Supabase JWT, never from a
client-supplied `user_id`.

Known architectural expectations:

-   Next.js client communicates with an Express API.
-   Supabase Auth handles phone OTP authentication and issues the
    session/JWT.
-   Supabase PostgreSQL stores application data as well as
    Supabase-managed auth data.
-   Drizzle is used by the server for application database access.
-   A public `users` profile row is linked to `auth.users(id)`.
-   The existing profile table was previously observed to contain `id`,
    `full_name`, `phone`, `created_at`, and `updated_at`, with four
    populated phone records. Preserve those records.
-   Profile location/photo fields were discussed as nullable additions;
    verify actual migrations/schema before expecting them.
-   PostGIS/geospatial search was proposed, but its extension and
    migration must be verified. Do not assume PostGIS is enabled.
-   No in-app payments, identity verification, or permanent
    creator/worker roles are part of the current V1 scope.
-   Do not invent application, chat, payment, rating, or verification
    endpoints if they are not implemented.

### Expected V1 API surface --- verify against actual source

These paths were part of the agreed API direction. They are **expected
contracts to investigate, not proof that they currently exist**.

  ------------------------------------------------------------------------
  Method                  Expected path            Expected purpose
  ----------------------- ------------------------ -----------------------
  GET                     `/api/users/me`          Read the authenticated
                                                   user's profile

  PATCH                   `/api/users/me`          Update the
                                                   authenticated user's
                                                   editable profile fields

  GET                     `/api/gigs`              List/search gigs,
                                                   potentially with
                                                   location/radius filters

  GET                     `/api/gigs/:id`          Fetch one gig

  POST                    `/api/gigs`              Create a gig

  PATCH                   `/api/gigs/:id`          Update an owned gig

  POST or PATCH           `/api/gigs/:id/close`    Close an owned gig;
                                                   verify actual method

  POST or PATCH           `/api/gigs/:id/reopen`   Reopen an owned gig;
                                                   verify actual method

  DELETE                  `/api/gigs/:id`          Delete an owned gig, if
                                                   supported

  POST                    `/api/auth/profile`      Create/sync the public
                                                   profile after
                                                   successful auth, if
                                                   still used

  GET                     `/api/auth/me`           Return the
                                                   authenticated
                                                   user/profile, if still
                                                   used
  ------------------------------------------------------------------------

The currently known frontend routes `/`, `/login`, `/signup`, and
`/dashboard` are **web pages, not API endpoints**. Test their access
behavior separately from the API.

There may be other endpoints. Discover and test all actual registered
routes.

------------------------------------------------------------------------

## 2. Phase 1 --- repository and endpoint discovery

### 2.1 Inspect the codebase

Inspect, at minimum:

-   Root and server/client `package.json` scripts and dependencies.
-   Server bootstrap and route registration.
-   Every route/controller/service/repository.
-   Authentication/JWT middleware and error handling.
-   Zod (or other) request validators.
-   Drizzle schema and generated migrations.
-   Supabase client initialization and environment variable usage.
-   RLS policies and SQL functions used by the app.
-   Frontend fetch/axios calls and form submission handlers.
-   CORS, Helmet/security headers, rate limiting, logging, and global
    error middleware.
-   Tests already present and their fixtures.

Do not print secret values while inspecting environment files.

### 2.2 Produce an endpoint inventory

Create a table in the report:

  ---------------------------------------------------------------------------------
  Method   Path     Handler   Auth        Validation   Rate     Database   Status
                              required?                limit    effects    
  -------- -------- --------- ----------- ------------ -------- ---------- --------

  ---------------------------------------------------------------------------------

For every route, note: - Whether it is actually mounted and reachable. -
Whether it requires a valid Supabase access token. - Whether it
validates path, query, headers, and body. - Whether it uses the
authenticated JWT subject (`sub`) as user identity. - Whether it
performs database reads/writes. - Whether authorization checks resource
ownership. - Whether errors use a consistent response format. - Whether
any route is unintentionally public.

### 2.3 Establish the test commands

Discover existing scripts first. Prefer the repository's existing test
runner and lint/typecheck/build scripts. Do not add a new test framework
unless necessary and approved.

Run safe baseline checks: - Existing unit tests. - TypeScript
typecheck. - Lint. - Production build.

Record command, exit code, and relevant failure output. Do not "fix"
unrelated pre-existing errors as part of this audit.

------------------------------------------------------------------------

## 3. Test data and fixtures

Use only disposable test identities and records in a confirmed
non-production environment.

### Users

-   **User A:** valid authenticated test account with a public profile.
-   **User B:** separate valid authenticated test account with a public
    profile.
-   **Unauthenticated client:** no Authorization header.
-   **Invalid-token client:** malformed, expired, or deliberately
    invalid token.
-   **Wrong-audience/issuer token:** only if it can be safely generated
    in a controlled test; never forge a token and treat it as valid.

### Gig fixtures

Create gig records only if the actual schema and create endpoint exist.
Use realistic, clearly marked test data, e.g. title prefixed with
`[QA TEST]`.

Prepare cases for: - A valid future gig with all required fields. - A
gig with optional fields omitted. - A negotiable-payment gig if
supported. - A gig near the search origin. - A gig outside the selected
radius. - A gig on the radius boundary. - A gig created by User B. - A
closed gig. - An expired/past gig, using a safe test fixture or
controlled clock where supported.

Do not insert malformed data directly into the database merely to bypass
API validation. Database-level tests may use isolated test transactions
or approved fixtures.

### Test location data

Use fixed, synthetic coordinates in a test environment. Do not use a
user's home address or precise personal location. Record the chosen
origin and test coordinates in the report.

------------------------------------------------------------------------

## 4. Authentication and session security tests

Test all auth-related API routes and the actual frontend OTP flow, where
safely possible.

### 4.1 Authorization header cases

For every protected endpoint, test:

  -----------------------------------------------------------------------
  Case                                Expected behavior
  ----------------------------------- -----------------------------------
  No Authorization header             `401` (or documented equivalent);
                                      no data returned

  `Authorization: Bearer` with no     `401`
  token                               

  `Authorization: Basic ...`          `401`

  Empty bearer token                  `401`

  Malformed JWT                       `401`

  Random string as token              `401`

  Expired access token                `401`

  Valid token for User A              Request proceeds subject to
                                      authorization

  Valid token for User B              Request proceeds only for B's
                                      permitted resources

  Token with invalid signature        `401`

  Token from a different Supabase     `401`
  project                             
  -----------------------------------------------------------------------

Do not assume a decoded JWT is a verified JWT. Confirm the backend uses
Supabase's supported verification mechanism or correctly verifies
signatures/claims. It must not trust decoded payloads alone.

### 4.2 Identity spoofing

For create/update/profile requests, attempt to include: - `user_id`
belonging to User B. - `owner_id` belonging to User B. - `creator_id`
belonging to User B. - `id` belonging to another user. - Extra nested
objects containing identity fields.

Expected: the server ignores or rejects client-supplied ownership fields
and derives identity from the verified token. User A must never be able
to create a resource owned by User B.

### 4.3 Session lifecycle

-   OTP signup with a valid phone number.
-   OTP login for an existing account.
-   Incorrect OTP.
-   Expired OTP.
-   Reused OTP.
-   OTP requested repeatedly at a low, controlled rate.
-   Successful login followed by authenticated API request.
-   Refresh session, then call protected API using the refreshed access
    token.
-   Logout, then verify frontend session state is cleared.
-   Verify a revoked/expired session is rejected after the backend's
    verification mechanism recognizes it.

Do not repeatedly request real SMS OTPs. Use Supabase test OTP
configuration or a single controlled test where available. Do not expose
OTP values or tokens in logs/reports.

### 4.4 Profile creation and synchronization

If `/api/auth/profile` exists: - First call for a newly authenticated
user. - Repeat the same call (idempotency). - Call with missing required
fields. - Call with invalid phone/name formats. - Attempt to create a
profile for another auth user. - Simulate an auth user without a public
profile. - Simulate an existing profile and repeat synchronization. -
Verify unique phone behavior and foreign-key behavior. - Verify existing
profile rows are not overwritten or duplicated.

If `/api/auth/me` exists: - Valid User A token returns only A's
profile. - Valid User B token returns only B's profile. - No token is
rejected. - Missing profile returns the documented safe result (not
another user's data and not a server crash).

------------------------------------------------------------------------

## 5. User profile endpoint tests

Run these only for endpoints actually discovered.

### GET `/api/users/me`

-   Valid user returns the correct profile.
-   User A cannot receive User B's profile.
-   No token, malformed token, and expired token are rejected.
-   User with no public profile receives a controlled response.
-   Response does not expose internal auth records, access/refresh
    tokens, password hashes, service-role credentials, or unnecessary
    private metadata.
-   Response field names and nullability match the documented contract.

### PATCH `/api/users/me`

Test: - Valid update to every editable field. - Empty body. - All fields
omitted. - Explicit `null` for nullable fields. - Empty strings and
whitespace-only strings. - Leading/trailing whitespace. - Extremely long
strings. - Wrong JSON types (number instead of string, object instead of
string, array instead of string). - Unknown fields. - Attempt to update
`id`, `user_id`, `phone` (if immutable), `created_at`, `updated_at`,
role, or other server-managed fields. - SQL-like strings and HTML/script
payloads as plain input. - Unicode names and non-Latin characters. -
Duplicate phone number if phone is editable. - Concurrent updates to the
same profile. - Verify update affects only the authenticated user's row.

Expected: allowlisted fields only, normalized values where appropriate,
server-managed fields protected, and no mass assignment.

------------------------------------------------------------------------

## 6. Gig API tests

Only execute a case if the relevant route and fields exist. First read
the actual Zod schema, database schema, and API contract; use their real
field names. Do not assume request property names based on this
document.

### 6.1 Create gig --- POST `/api/gigs`

**Valid cases** - Minimum valid gig with required fields only. - Fully
populated valid gig. - Optional fields omitted. - Optional nullable
fields set to `null`. - Negotiable payment if supported. - Custom
category if supported. - Unicode title, description, and instructions. -
Valid future date and start time. - Valid location/address and
coordinates. - Very short but valid description/title at the minimum
allowed boundary. - Maximum allowed string lengths exactly at the
boundary.

**Invalid and boundary cases** - Missing each required field, one at a
time. - Empty body. - `null` body. - Invalid JSON. - Wrong data type for
each field. - Empty strings and whitespace-only strings. -
Title/description exceeding maximum length. - Negative amount. - Zero
amount (verify business rule; do not assume). - Decimal amount,
excessive precision, numeric string, `NaN`, `Infinity`. - Invalid
currency/payment type. - Missing amount for a fixed-payment gig. -
Amount supplied for a negotiable gig (verify contract). - Invalid date,
impossible date, past date, or date far beyond allowed range. - Invalid
time string and timezone offsets. - Negative or zero duration; duration
above allowed maximum. - Invalid category or unsupported enum. - Custom
category missing its required text (if applicable). - Latitude below
`-90` or above `90`. - Longitude below `-180` or above `180`. - One
coordinate missing while the other is present. - Coordinates supplied as
strings, arrays, or objects. - Address missing/too long. - Unknown
properties and unexpected nested objects. - Client-supplied
creator/owner/user ID. - Duplicate/replayed create request.

**Expected behavior** - Validation errors are controlled `4xx`
responses, not `500`. - No row is inserted when validation fails. -
Creator ID is taken from the verified JWT. - Server timestamps are
generated server-side. - A successful create returns a stable ID and
documented response shape. - Sensitive/internal database fields are not
leaked.

### 6.2 List/search gigs --- GET `/api/gigs`

Test the actual supported query parameters. Likely search dimensions
include location, radius, date, category, and pagination, but only test
parameters implemented in the route.

-   No query parameters / default behavior.
-   Valid query values.
-   Unknown query parameters.
-   Empty query values.
-   Repeated query parameters.
-   Wrong types (`radius=abc`, negative values, arrays).
-   Radius at minimum, maximum, zero, negative, and just beyond maximum.
-   Missing latitude/longitude pair.
-   Invalid coordinate bounds.
-   Large page/limit values.
-   Negative page/limit.
-   Sorting by allowed and disallowed fields.
-   Filtering by valid/invalid category.
-   Date range start after end.
-   Date range containing no results.
-   Search with no matching gigs.
-   Search with many matching gigs and pagination.
-   Duplicate records across pages.
-   Stable ordering when multiple records have equal sort values.
-   Ensure closed/expired gigs follow the product's documented
    visibility rules.
-   Ensure results do not expose private creator fields.
-   Ensure the endpoint does not return records outside the requested
    radius.
-   Ensure the API does not silently ignore malformed filters and return
    a misleading unfiltered result.

### 6.3 Geospatial and PostGIS tests

First verify PostGIS is installed in the target test database. If not,
mark geospatial tests `BLOCKED`; do not apply extensions or migrations
without authorization.

If implemented: - Point at the exact search origin has distance
approximately zero. - Point well inside radius is included. - Point well
outside radius is excluded. - Point exactly on the radius boundary
follows a documented inclusive/exclusive rule. - Nearby points are
ordered by distance if the API promises distance ordering. -
Latitude/longitude are not accidentally swapped. - Coordinates around
the antimeridian do not produce invalid distances. - High-latitude
coordinates behave correctly. - Null/missing location is handled
intentionally. - Invalid geometry/SRID is rejected. - Distance units are
consistent (meters vs kilometers). - Radius conversion is correct. -
GiST/geography index exists if expected; inspect query plan on a safe
test dataset. - Query plan uses the spatial index where appropriate; do
not fail solely because a tiny fixture chooses a sequential scan. - No
unbounded full-table scan is introduced for ordinary radius searches.

### 6.4 Read one gig --- GET `/api/gigs/:id`

-   Existing public/visible gig.
-   Nonexistent ID.
-   Malformed ID (UUID or actual ID format).
-   Closed gig.
-   Expired gig.
-   Gig owned by User A viewed by User B.
-   Deleted gig.
-   Missing ID path segment.
-   Ensure creator private phone/profile data is not exposed unless
    explicitly part of the product contract.
-   Ensure database errors do not leak SQL, connection strings, or stack
    traces.

### 6.5 Update gig --- PATCH `/api/gigs/:id`

-   Owner updates one editable field.
-   Owner updates multiple editable fields.
-   Empty patch.
-   Unknown fields.
-   Invalid field types.
-   Invalid date/time/location/payment values.
-   Attempt to change `id`, creator/owner ID, status, timestamps, or
    server-managed fields through the generic update route.
-   User B attempts to update User A's gig.
-   Unauthenticated update.
-   Update nonexistent gig.
-   Update closed/expired gig.
-   Concurrent updates.
-   Verify only intended columns change.
-   Verify `updated_at` changes server-side.
-   Verify failed update leaves the original row unchanged.

Expected: authorization is enforced in the database operation or an
equivalent safe atomic check, not merely in the frontend.

### 6.6 Close and reopen lifecycle

If close/reopen endpoints exist:

-   Owner closes an open gig.
-   Owner closes an already closed gig.
-   Owner reopens a closed gig.
-   Owner reopens an already open gig.
-   User B closes/reopens User A's gig.
-   Unauthenticated close/reopen.
-   Nonexistent gig.
-   Expired gig reopen attempt.
-   Close and reopen concurrently.
-   Verify status transition rules and timestamps.
-   Verify closed gigs are excluded/included from search according to
    documented behavior.
-   Verify no other gig fields are unintentionally changed.

### 6.7 Delete gig --- DELETE `/api/gigs/:id`

If implemented: - Owner deletes own test gig. - User B attempts to
delete User A's gig. - Unauthenticated delete. - Delete nonexistent
ID. - Malformed ID. - Repeated delete. - Verify soft-delete vs
hard-delete behavior from actual implementation. - Verify deleted record
is no longer returned where expected. - Verify foreign-key dependencies
and cleanup behavior. - Confirm the delete affects only the targeted
test row.

Do not delete any non-test record.

------------------------------------------------------------------------

## 7. Authorization and ownership matrix

For every resource-specific endpoint, run the following matrix:

  -----------------------------------------------------------------------
  Actor                   Resource                Expected
  ----------------------- ----------------------- -----------------------
  No token                Any protected resource  Reject

  User A                  User A's resource       Allow if
                                                  operation/state is
                                                  valid

  User A                  User B's private/owned  Deny or return
                          resource                non-disclosing
                                                  not-found

  User B                  User A's resource       Deny or return
                                                  non-disclosing
                                                  not-found

  User A                  Nonexistent resource    Controlled not-found

  Invalid token           Any protected resource  Reject
  -----------------------------------------------------------------------

Check for IDOR (Insecure Direct Object Reference) by substituting
another user's IDs in URL paths, query parameters, request bodies,
nested objects, and batch inputs.

Do not rely on obscurity of UUIDs. Authorization must still be enforced.

------------------------------------------------------------------------

## 8. Database integrity and migration checks

Inspect the actual schema and applied migrations. Verify:

-   `users.id` references `auth.users(id)` if that is the implemented
    design.
-   Existing user records and phone values remain intact.
-   Unique constraints (e.g. phone, where required) are enforced by
    PostgreSQL, not only frontend validation.
-   Required fields have `NOT NULL` constraints where appropriate.
-   Foreign keys and delete behavior are intentional.
-   Check constraints/enums match API validation.
-   `created_at` / `updated_at` defaults and update behavior are
    correct.
-   Gig creator foreign key is valid.
-   Status/payment/category constraints are enforced.
-   Geospatial column type, SRID, and index are correct if PostGIS is
    implemented.
-   Migration is reproducible from a clean test database.
-   Migration does not drop, truncate, rename, or overwrite existing
    user data unexpectedly.
-   Drizzle schema and applied database schema are consistent.
-   RLS policies are enabled and correct for exposed tables.
-   The server's database access pattern does not accidentally bypass
    intended authorization.
-   Service-role credentials are server-only and are not bundled into
    the Next.js client.

**Migration safety:** Do not apply, reset, roll back, or
generate-and-run a migration against a remote database without explicit
user approval. You may inspect migration SQL and report risks. Never use
`drizzle-kit push` against a remote database as a shortcut unless the
project owner has explicitly approved that workflow.

### RLS verification

Where practical, test using the same role/connection path used by the
application and, separately, an end-user-scoped Supabase client.
Verify: - Anonymous users cannot read/write protected profile or gig
rows. - User A cannot read/update/delete User B's protected rows. - User
A can perform permitted operations on their own rows. - RLS is not
mistakenly assumed to protect requests made using a service-role key. -
If service-role access is intentionally used server-side, every required
authorization check exists in the backend.

------------------------------------------------------------------------

## 9. Input validation, injection, and output safety

For every endpoint accepting user-controlled data, test:

-   SQL injection strings (as inert input; do not attempt destructive
    SQL).
-   HTML tags and script payloads.
-   URL-like and `javascript:` strings where URLs are accepted.
-   Null bytes and control characters.
-   Very long strings and deeply nested JSON.
-   Unicode, emoji, combining characters, and right-to-left text.
-   Invalid UTF-8/JSON handling where applicable.
-   Unexpected content types.
-   `Content-Type: text/plain` with JSON-looking body.
-   Oversized request body (within a safe limit).
-   Duplicate JSON keys if the parser supports the case.

Expected: - Parameterized queries/Drizzle query builders are used; no
string-concatenated SQL from user input. - Input is validated
server-side. - Output is safely encoded by the frontend. - No reflected
or stored XSS. - No raw SQL errors or stack traces in public
responses. - Unknown fields are rejected or safely stripped according to
the established validation policy.

------------------------------------------------------------------------

## 10. Rate limits, CORS, and HTTP behavior

### Rate limiting

Discover which endpoints have rate limits and their actual thresholds.
Test only a small number of requests around the configured limit.

-   Normal request volume succeeds.
-   Repeated low-volume requests eventually trigger the documented
    limit.
-   Rate-limit response is controlled (typically `429`).
-   `Retry-After` or equivalent metadata is present if configured.
-   Rate limiting does not accidentally block unrelated users due to a
    shared key.
-   Auth/OTP-related routes have appropriate protection.
-   Rate limiter behavior is not bypassed by trivial header spoofing.

Do not run stress or denial-of-service tests.

### CORS

-   Allowed frontend origin succeeds.
-   Unapproved origin is rejected or receives no permissive CORS
    headers.
-   `Access-Control-Allow-Origin: *` is not combined with credentialed
    requests.
-   Preflight `OPTIONS` behavior is correct.
-   Allowed methods and headers are restricted to what the app needs.
-   Authorization header is allowed only for intended origins.

### HTTP and error handling

-   Correct HTTP methods work.
-   Unsupported method returns `405` or the framework's documented safe
    behavior.
-   Unknown path returns `404`.
-   Invalid JSON returns `400`.
-   Unsupported content type is handled safely.
-   Validation failures return `4xx`, not `500`.
-   Unhandled server errors return a generic message.
-   No stack traces, SQL, environment values, or secrets appear in
    responses.
-   Responses use consistent JSON/error conventions.
-   Health endpoint, if present, does not expose internal configuration
    or secrets.

------------------------------------------------------------------------

## 11. Frontend integration and end-to-end checks

Test the actual pages and browser behavior, not just API requests.

### Public and auth pages

-   `/` loads without console errors.
-   `/login` loads and validates phone input.
-   `/signup` loads and validates required signup fields.
-   Invalid phone input cannot proceed.
-   Loading state prevents accidental duplicate submissions.
-   OTP error, expired OTP, resend, and success states behave correctly
    where implemented.
-   Session survives page refresh where intended.
-   Logout clears session and redirects appropriately.

### Protected dashboard

-   Unauthenticated user visiting `/dashboard` is redirected to login
    (or documented behavior).
-   Authenticated user can open dashboard.
-   Refreshing dashboard does not incorrectly log the user out.
-   User A sees A's profile, not B's.
-   API failures show safe, understandable UI feedback.
-   Empty/loading/error states render correctly.
-   No secrets or service-role credentials appear in browser bundles,
    source maps, network responses, or local storage.
-   Browser console has no unhandled errors.
-   Network requests use the intended backend URL and include the access
    token only where required.

### Gig UI, if implemented

-   Create form blocks invalid submissions.
-   Field-level errors map to the right fields.
-   Double-clicking submit does not create duplicate gigs.
-   Loading and success states are correct.
-   Failed create does not clear the user's form unexpectedly.
-   Gig list handles empty, loading, and error states.
-   Radius/location changes refresh the results correctly.
-   Gig details show only permitted data.
-   Owner-only edit/close/reopen/delete controls are hidden or disabled
    for other users, while backend authorization remains authoritative.
-   Expired/closed state is communicated accurately.

------------------------------------------------------------------------

## 12. Reliability and concurrency

Use a small, controlled number of concurrent requests in the test
environment.

-   Two simultaneous creates do not produce corrupted records.
-   Repeated create submission is handled safely; if no idempotency
    mechanism exists, report duplicate risk.
-   Two simultaneous updates do not partially overwrite unrelated
    fields.
-   Simultaneous close/reopen requests result in a valid final state.
-   Concurrent profile updates do not change another user's profile.
-   Database connection failures return controlled errors.
-   Supabase/network timeout returns a controlled error and does not
    leave the frontend stuck.
-   Retry behavior does not duplicate writes.
-   Server recovers after a failed request and continues serving valid
    requests.

Do not run high-volume load tests. A separate load-testing plan requires
explicit approval and a controlled environment.

------------------------------------------------------------------------

## 13. Expiry, dates, and timezone edge cases

If gig scheduling/expiry exists, inspect the implementation before
testing.

The intended product rule discussed for V1 was that a gig expires at the
end of its selected work date, with expiry calculated server-side.
Verify the actual implementation and document any deviation.

Test: - Work date today. - Work date tomorrow. - Work date in the
past. - End-of-month and year boundary. - Leap day. - Daylight-saving
transition where relevant to the chosen timezone. - India timezone
(`Asia/Kolkata`, UTC+05:30). - Client sends a different timezone. -
Date-only values parsed consistently. - Server and database run in UTC
but display uses intended local timezone. - Gig does not expire early
due to UTC/local conversion. - Gig becomes expired at the correct
boundary. - Expired gigs cannot be reopened if business rules disallow
it. - Search visibility changes consistently after expiry.

Do not change the system clock on a shared machine. Prefer injected
clocks, deterministic unit tests, or isolated fixtures.

------------------------------------------------------------------------

## 14. Security configuration and secret-leak audit

Inspect source, build output, and frontend bundles for:

-   `SUPABASE_SERVICE_ROLE_KEY` or service-role key references in client
    code.
-   Database URLs/passwords in client bundles.
-   Private keys, JWT signing secrets, OTPs, and access/refresh tokens
    in logs.
-   Hardcoded credentials.
-   Overly permissive CORS.
-   Missing auth middleware on protected routes.
-   Trusting user IDs supplied by clients.
-   Insecure JWT verification or acceptance of unsigned tokens.
-   SQL string concatenation.
-   Missing rate limits on sensitive endpoints.
-   Verbose production error responses.
-   Unsafe redirects after login.
-   Sensitive profile/phone data returned unnecessarily.
-   Public storage buckets or exposed secrets, if storage is
    implemented.

Run existing dependency audit commands if available. Report
vulnerabilities with package name, severity, installed version, and
whether a safe update is available. Do not automatically upgrade
dependencies during this audit.

------------------------------------------------------------------------

## 15. API test automation expectations

Use the project's existing test framework where possible. Add or update
tests only if doing so is within the task's scope and does not alter
application behavior.

For each implemented endpoint, create tests for: 1. Happy path. 2.
Missing authentication. 3. Invalid authentication. 4. Invalid/missing
body or query values. 5. Boundary values. 6. Ownership/authorization. 7.
Not-found behavior. 8. Database failure or constraint behavior where
practical. 9. Response shape and sensitive-field exclusion.

### Test isolation

-   Use disposable users and records.
-   Clean up only IDs created by this test run.
-   Prefer transactions/rollback for database-level tests.
-   Never truncate shared tables.
-   Never reset a shared Supabase project.
-   Never run cleanup based on broad filters such as "delete all rows
    with this status".
-   If cleanup cannot be proven to target only test-created rows, do not
    execute it; report the remaining fixture IDs.

### Suggested test naming

Use descriptive names such as: -
`GET /api/gigs rejects requests without a bearer token` -
`POST /api/gigs ignores client-supplied creator ID` -
`PATCH /api/gigs/:id prevents a different user from editing the gig` -
`GET /api/gigs excludes gigs outside the requested radius` -
`PATCH /api/users/me rejects attempts to change server-managed fields`

------------------------------------------------------------------------

## 16. Severity classification

Use these levels in the final report:

  -----------------------------------------------------------------------
  Severity                Meaning                 Examples
  ----------------------- ----------------------- -----------------------
  `P0 — Critical`         Immediate compromise or Auth bypass, cross-user
                          data loss               data modification,
                                                  service-role key
                                                  exposed

  `P1 — High`             Major security or core  IDOR, user can
                          workflow failure        edit/delete another
                                                  user's gig, broken auth
                                                  for all users

  `P2 — Medium`           Important functional or Invalid data accepted,
                          security weakness       incorrect radius
                                                  filtering,
                                                  expiry/timezone bug

  `P3 — Low`              Limited impact or       Inconsistent error
                          usability issue         message, minor
                                                  validation/UI issue

  `P4 — Informational`    Hardening or            Missing optional
                          non-blocking            header, test coverage
                          observation             gap
  -----------------------------------------------------------------------

For each finding include: - ID (e.g. `MAG-001`). - Severity. - Area and
endpoint. - Exact reproduction steps. - Expected result. - Actual
result. - Evidence (sanitized request/response, test name, log
excerpt). - Impact. - Recommended fix. - Whether it is confirmed,
suspected, or blocked.

Do not label something a vulnerability without a reproducible reason.

------------------------------------------------------------------------

## 17. Required final deliverables

Create a report at `TEST_REPORT.md` (or the repository's existing QA
report location) containing:

### A. Executive summary

-   Overall status: `PASS`, `PASS WITH ISSUES`, `FAIL`, or `BLOCKED`.
-   Number of endpoints discovered.
-   Number of endpoints tested.
-   Passed / failed / blocked / not-run counts.
-   P0/P1/P2/P3/P4 findings.

### B. Repository and environment

-   Branch and commit hash.
-   Runtime versions.
-   Test environment confirmation (do not include secrets).
-   Database/migration state.
-   PostGIS status: enabled / disabled / unverified / not applicable.

### C. Endpoint inventory

Include every discovered route and whether it was tested.

### D. Test results

For each test: - Test ID. - Endpoint or feature. - Scenario. - Expected
result. - Actual result. - Status: `PASS`, `FAIL`, `BLOCKED`, or
`NOT RUN`. - Evidence.

### E. Security findings

List reproducible findings by severity.

### F. Missing implementation

List planned/expected behavior that is absent. Do not call missing
features "test failures" unless the implementation was explicitly
required for the current milestone.

### G. Commands executed

List test, lint, typecheck, and build commands with exit status.

### H. Cleanup

List test fixture IDs created and whether each was safely cleaned up.

### I. Recommended next actions

Prioritize fixes by severity. Do not implement them unless separately
instructed.

------------------------------------------------------------------------

## 18. Definition of done

The audit is complete only when:

-   [ ] Every registered API route has been inventoried.
-   [ ] Every implemented route has happy-path and negative-path
    coverage.
-   [ ] Authenticated and unauthenticated behavior has been checked.
-   [ ] Cross-user ownership/IDOR tests have been performed where
    applicable.
-   [ ] Validation and boundary cases have been checked.
-   [ ] Database constraints, migrations, and RLS have been inspected.
-   [ ] PostGIS status has been verified or explicitly marked
    blocked/unverified.
-   [ ] Gig lifecycle and expiry behavior have been tested if
    implemented.
-   [ ] Frontend auth/dashboard integration has been checked.
-   [ ] Secret exposure and common injection risks have been reviewed.
-   [ ] Existing tests, typecheck, lint, and build have been run.
-   [ ] Test data has been safely cleaned up or listed for manual
    cleanup.
-   [ ] `TEST_REPORT.md` contains evidence and honest statuses.
-   [ ] No unapproved schema, production data, auth, or application
    behavior was changed.

------------------------------------------------------------------------

## 19. Final instruction to the agent

Start with **Phase 1: inspect and inventory**. Then create a test matrix
based on the routes and contracts that actually exist. Execute safe
tests in small batches, capture evidence, and update `TEST_REPORT.md` as
you go.

If a required endpoint or feature is missing, report it as
`PLANNED / MISSING` and continue testing the rest of the implemented
application. If a test requires a migration, PostGIS, credentials, or a
production-risking action, mark it `BLOCKED` and explain exactly what is
needed.

**Do not stop after the first failure.** Continue with independent tests
where safe. Do not hide failures, weaken controls, fabricate passing
results, or make unrelated code changes.

At the end, provide a concise summary in chat: 1. What was tested. 2.
What passed. 3. What failed and severity. 4. What was blocked and why.
5. The most important fixes to make next.

The objective is an honest, reproducible quality and security assessment
of the current Maggie codebase --- not a green checkmark at any cost.
