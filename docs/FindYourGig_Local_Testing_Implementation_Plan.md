# FindYourGig --- Local Testing & QA Implementation Plan

**Purpose:** Give Antigravity one precise implementation specification
for completing a reliable, repeatable local testing environment for
FindYourGig.

**Scope:** Testing infrastructure and test coverage only. This task does
**not** authorize product redesign, feature changes, production
deployment, or CI/CD setup.

**Execution rule:** Work phase by phase, verify each phase, update
`AGENT_IMPLEMENTATION_TRACK.md`, and stop at approval boundaries
described below.

------------------------------------------------------------------------

## 1. Project context and current baseline

FindYourGig is a hyperlocal gig marketplace with a Next.js client, an
Express/TypeScript server, Supabase Auth, PostgreSQL/PostGIS, and
realtime chat.

The current reported testing baseline is:

  ------------------------------------------------------------------------
  Area                                Reported baseline
  ----------------------------------- ------------------------------------
  Client Playwright E2E               8/8 passed; Chromium; read-only
                                      smoke/auth-guard coverage

  Vitest unit tests                   14/14 passed across client and
                                      server

  Backend chat E2E script             Passed before the latest V3
                                      block-related additions

  V3 backend journey script           Passed for synthetic Owner, Worker
                                      and Third Party accounts

  Server build                        TypeScript build passed

  Client checks                       TypeScript, ESLint and Next.js
                                      production build passed

  Known lint warnings                 4 pre-existing unused-variable
                                      warnings in
                                      `findyourgig-landing.tsx`

  Known gaps                          Authenticated browser journeys,
                                      systematic RLS tests, broader API
                                      integration coverage, cross-browser
                                      coverage,
                                      performance/accessibility/security
                                      checks
  ------------------------------------------------------------------------

**Important:** Treat the above as a reported baseline, not as proof that
the current checkout still passes. First run the existing commands and
record the actual result. Do not silently change the baseline or weaken
tests to make it pass.

### Existing product constraints that tests must preserve

-   Location UI must never show latitude or longitude.
-   A user can use device location or search for a location using
    provider autocomplete.
-   Typed location text is only a search query. The user must select a
    valid suggestion before proceeding.
-   Arbitrary free-text locations must not be saved or submitted as
    valid locations.
-   Coordinates remain internal for storage, geospatial matching and
    radius calculations.
-   Preserve the existing location implementation. Audit it before
    changing anything.
-   Existing design system: Soft Sage, Deep Olive and Pure Black only;
    no new colors or gradients. Humane is the display font; use the
    existing interface font elsewhere.
-   Do not introduce product features such as payments, identity
    verification or other functionality outside the current
    implementation.

------------------------------------------------------------------------

## 2. Non-negotiable safety and change constraints

### 2.1 Protect the application

1.  Do not redesign screens or change product behavior as part of this
    task.
2.  Do not rewrite working features, business logic, API routes,
    authentication flows or database structures just to make tests
    easier.
3.  Do not remove, weaken or bypass validation, authorization,
    middleware, RLS, rate limits or security controls.
4.  Do not change existing API contracts unless a verified defect makes
    a change unavoidable and approval is obtained first.
5.  Do not make unrelated refactors or formatting-only changes.
6.  Do not weaken assertions, skip failing tests, or increase retries
    simply to obtain a green result.
7.  Do not fix application defects discovered by tests without first
    reporting the evidence, affected behavior and proposed fix. Wait for
    explicit approval before changing product code.

### 2.2 Protect Supabase and data

1.  **Never run automated tests against production Supabase.**
2.  Before running any test that creates, updates or deletes remote
    data, positively identify the target Supabase project using its
    project URL/ID and the test environment configuration.
3.  Use a dedicated non-production test Supabase project or a local
    Supabase environment. Prefer a dedicated test project if local
    Supabase is not already part of the repository workflow.
4.  Do not assume that an environment named `development` is safe.
    Verify the actual project target.
5.  Never reset, truncate, drop, reseed or overwrite a shared database.
6.  Never modify migrations, schema, RLS policies, triggers or database
    functions merely to simplify tests.
7.  Create uniquely identifiable synthetic test users and records.
    Cleanup must delete only resources created by the current test run
    and must be scoped by recorded IDs.
8.  Cleanup must run in a `finally`/teardown path where possible. Also
    document safe manual cleanup for interrupted runs.
9.  Do not use a Supabase service-role key to test RLS enforcement.
    Service-role access bypasses RLS and invalidates the test.
10. Do not print secrets, OTPs, access tokens, refresh tokens, passwords
    or service-role keys in logs, screenshots, traces or reports.

### 2.3 Protect credentials and repository

-   Never hardcode secrets in source code or test files.
-   Use environment variables and a documented `.env.test.example`
    containing placeholders only.
-   Ensure real `.env` files, credentials and test account secrets are
    ignored by Git.
-   Never commit secrets, test-user passwords or personal user data.
-   Redact sensitive values from logs and test artifacts.
-   Do not upgrade major dependency versions, change
    Node/package-manager versions, replace the package manager or
    regenerate lockfiles without a clear necessity and approval.
-   Do not add a dependency if an existing tool can reasonably do the
    job. Explain each new dependency in the final report.

### 2.4 Preserve current test infrastructure

-   Audit existing test files, scripts, fixtures, configuration and
    dependencies before changing them.
-   Reuse the current Playwright, Vitest and existing Node E2E scripts
    where practical.
-   Do not create duplicate testing frameworks or duplicate coverage of
    the same behavior without a reason.
-   Preserve all currently passing tests.
-   Do not delete or rewrite a passing test without explaining why and
    receiving approval.
-   Keep unit, API/integration, database/RLS and browser E2E results
    distinguishable.

### 2.5 Test integrity

-   Tests must exercise real application behavior at the layer they
    claim to test.
-   Do not claim a mocked test verifies a real provider, database, RLS
    policy, realtime channel or OAuth flow.
-   Mocks are permitted for isolated unit tests and controlled
    external-service failure scenarios. Label mocked coverage clearly.
-   Do not bypass authentication or authorization to make authenticated
    browser tests convenient.
-   Use actual user sessions and normal application routes for
    authenticated E2E tests.
-   Do not use service-role credentials for ordinary user journeys.
-   Every defect fixed after approval must receive a regression test.

### 2.6 Stop-and-report approval boundary

Stop and report before proceeding if the work appears to require any of
the following:

-   A production application behavior or UI change.
-   A database schema/migration/RLS/function/trigger change.
-   A change to authentication or authorization behavior.
-   A change to existing API contracts.
-   A destructive database operation or reset.
-   A new external paid service or unexpected infrastructure cost.
-   A major dependency or runtime upgrade.
-   A staging or production deployment.

Do not make these changes autonomously.

------------------------------------------------------------------------

## 3. Required execution workflow

1.  Inspect the repository structure, package scripts, existing tests,
    environment variable names, Supabase configuration, database
    migrations and `AGENT_IMPLEMENTATION_TRACK.md`.
2.  Do not print secret values while inspecting environment files. It is
    acceptable to report whether a variable is present and whether its
    target is safe.
3.  Run the existing test/build/lint commands without modifying files.
    Record exact commands, exit codes, pass/fail counts and known
    warnings.
4.  Create a short implementation plan based on the actual repository.
    Do not ask the user to design the testing strategy; use this
    document as the strategy.
5.  Implement one phase at a time in the order below.
6.  After each phase, run its tests plus relevant existing regression
    tests.
7.  If an application defect is found, stop at that defect, report it
    and continue only with independent testing-infrastructure work that
    does not conceal or alter the defect.
8.  Update `AGENT_IMPLEMENTATION_TRACK.md` after each meaningful change
    and phase.
9.  At the end, provide a factual completion report with exact commands
    and results.

------------------------------------------------------------------------

## 4. Implementation phases

### Phase 0 --- Baseline audit and safe test environment

**Objective:** Establish what exists and guarantee that automated tests
cannot accidentally target production.

Tasks:

1.  Audit current client/server test scripts, Playwright config, Vitest
    config, Node E2E scripts, migrations, environment variable usage and
    current test data lifecycle.
2.  Run the existing baseline:
    -   Client Playwright E2E.
    -   Client and server Vitest tests.
    -   Existing backend chat E2E script.
    -   Existing V3 backend E2E script.
    -   Server TypeScript build.
    -   Client TypeScript check, lint and production build.
3.  Record actual current results; distinguish pre-existing failures
    from regressions.
4.  Identify all test scripts that connect to Supabase or create/delete
    records.
5.  Add a safe test-environment preflight to every
    destructive/integration test entry point:
    -   Require an explicit test-mode opt-in, such as
        `ALLOW_TEST_DATA_MUTATION=true`.
    -   Require a dedicated test Supabase URL/project identifier.
    -   Reject a configured production project using an explicit
        allowlist/denylist check.
    -   Fail closed when the target cannot be verified.
    -   Never print secret values.
6.  Add `.env.test.example` with variable names and placeholder values
    only. Do not invent actual credentials.
7.  Ensure `.env.test`, local secret files and generated sensitive
    artifacts are ignored by Git.
8.  Document how to configure a dedicated test Supabase project without
    copying production data or credentials.

**Acceptance criteria:**

-   Existing tests have a recorded baseline.
-   Every data-mutating integration script verifies its target before
    doing work.
-   Unknown or production targets are rejected before any mutation.
-   No secrets are exposed or committed.
-   No application behavior or database schema has been changed.

**Stop condition:** If a safe non-production Supabase target is not
available, do not run remote mutation tests. Finish the safe
audit/unit/browser-read-only work and report exactly what configuration
is needed.

### Phase 1 --- Reliable test infrastructure and reporting

**Objective:** Make current tests easy to run, diagnose and repeat.

Tasks:

1.  Keep the existing frameworks and conventions.
2.  Add or normalize scripts at the appropriate package level for:
    -   Unit tests.
    -   Existing browser E2E tests.
    -   Existing backend integration/E2E scripts.
    -   TypeScript checks.
    -   Lint.
    -   Production build.
3.  Add a root-level orchestration command only if it fits the current
    repository structure. Do not assume a monorepo tool is needed.
4.  Provide a single local command for the safe test suite and separate
    commands for each suite.
5.  Configure Playwright to retain useful failure evidence: trace on
    failure, screenshot on failure and video on failure or first retry,
    as appropriate. Ensure artifacts do not expose secrets or personal
    data.
6.  Configure readable test output and machine-readable reports where
    supported by existing tooling.
7.  Use condition-based waits rather than arbitrary sleeps.
8.  Keep tests independent and repeatable. Use deterministic fixtures
    and unique test-run identifiers.
9.  Review the four reported ESLint warnings. Remove them only if
    genuinely unused and safe to remove; do not alter UI behavior or
    silence rules globally.

**Acceptance criteria:**

-   Documented commands work from a clean checkout after dependencies
    and test environment are configured.
-   Failure output identifies the failing test and preserves useful
    diagnostics.
-   Existing passing tests remain passing.
-   Reports and artifacts do not leak secrets.

### Phase 2 --- Authenticated Playwright browser journeys

**Objective:** Verify the critical user experience through a real
browser, not only API scripts.

Use three isolated synthetic users:

-   **Creator:** creates and manages a gig.
-   **Worker:** discovers a gig, applies and communicates.
-   **Third party:** attempts unauthorized access and verifies
    isolation/block behavior.

Use separate Playwright browser contexts for separate users. Do not
share cookies or sessions between users.

Implement coverage for these journeys, based on the actual routes and
current product behavior:

1.  **Authentication/session**
    -   Authenticated session establishment using the project's
        supported safe test mechanism.
    -   Unauthenticated access redirects to login as expected.
    -   Authenticated users can access permitted routes.
    -   Logout/session expiry behavior where supported.
    -   Do not fake a successful real OTP or Google OAuth test. Separate
        mocked/provider-sandbox coverage from real provider
        verification.
2.  **Profile**
    -   View and update permitted profile fields.
    -   Verify persisted values after reload.
    -   Verify unauthorized users cannot edit another user's profile.
3.  **Browse and location**
    -   Browse page loads for an authenticated user.
    -   Device-location permission granted, denied and unavailable
        states, where testable.
    -   Manual autocomplete suggestions appear and a valid suggestion
        can be selected.
    -   Typed text without selecting a valid suggestion cannot be
        submitted or saved as a location.
    -   Radius filtering returns nearby gigs and excludes out-of-radius
        gigs using controlled test locations.
    -   Latitude and longitude are never displayed in the UI.
    -   Do not replace the existing location provider or implementation
        for test convenience.
4.  **Create/manage gigs**
    -   Valid gig creation.
    -   Required-field and invalid-input validation.
    -   Creator can view/manage their own gig.
    -   Another user cannot modify a gig they do not own.
    -   Date/time and status boundaries that are implemented in the
        application.
5.  **Applications and completion**
    -   Worker can apply to an eligible gig.
    -   Duplicate or invalid application is rejected according to
        current rules.
    -   Creator can accept/reject where supported.
    -   Unauthorized third party cannot make owner-only changes.
    -   Completion requires the actual implemented confirmation flow
        from the relevant parties.
6.  **Chat/realtime**
    -   Creator and worker open the correct gig-related conversation.
    -   Messages appear in both browser contexts.
    -   Sender identity cannot be spoofed.
    -   Read receipts/unread state work where implemented.
    -   Third party cannot read or send messages in the conversation.
    -   Verify disconnect/reconnect behavior if the existing client
        supports it.
7.  **Public profile, ratings, reports and blocks**
    -   Public profile and permitted gig history load.
    -   Ratings can be submitted only under the existing eligibility
        rules.
    -   Duplicate/ineligible ratings are rejected.
    -   Report submission follows the current flow.
    -   Blocking prevents the currently specified interactions;
        unblocking restores only the behavior the product currently
        permits.

**Implementation rules:**

-   Use Playwright fixtures for synthetic users, browser contexts and
    cleanup.
-   Use stable accessible selectors (`getByRole`, labels, test IDs only
    where necessary).
-   Avoid selectors tied to fragile CSS structure.
-   Do not put secrets into test source or snapshots.
-   Keep tests isolated; tests must not depend on execution order.
-   Keep external OTP/Google provider tests separate. Use provider
    sandbox/test credentials only if configured. Never send repeated
    real OTPs or use personal accounts as automated fixtures.

**Acceptance criteria:**

-   The critical authenticated journeys above have browser-level
    coverage.
-   Creator, Worker and Third Party sessions are isolated.
-   Unauthorized behavior is tested in the browser where relevant.
-   Test data is cleaned safely.
-   Any untestable provider-dependent scenario is documented as
    unverified, not marked passed.

### Phase 3 --- PostgreSQL, Supabase RLS and realtime security tests

**Objective:** Verify database access controls independently of
service-role bypass.

Tasks:

1.  Inspect migrations and enumerate the actual application tables (the
    current project has been reported as having eight relevant tables;
    confirm the real list rather than hardcoding an assumed list).
2.  Build a table-by-table access matrix for:
    -   `anon` role.
    -   `authenticated` user A.
    -   `authenticated` user B.
    -   Owner/creator.
    -   Worker/participant.
    -   Unrelated third party.
3.  For every relevant table, test the intended
    SELECT/INSERT/UPDATE/DELETE behavior under the correct role and JWT
    claims.
4.  Cover ownership and participant isolation, including attempts to
    read or modify another user's records.
5.  Test foreign keys, unique constraints, not-null/check constraints
    and relevant triggers/functions.
6.  Test that user A cannot access user B's private data unless the
    product explicitly allows it.
7.  Test realtime subscription authorization and verify that unrelated
    users receive no private events.
8.  Use authenticated user JWTs and the actual `anon` role. Never use
    service-role credentials as proof of RLS enforcement.
9.  Prefer a repeatable SQL test harness or existing Supabase testing
    facilities if already installed. Do not add a second database test
    framework unnecessarily.
10. Keep test records isolated and clean only the records created by the
    test.

**Acceptance criteria:**

-   A documented access matrix exists for all relevant tables.
-   Positive and negative access cases are tested.
-   Tests use the correct role/JWT context and cannot silently run as
    service role.
-   Realtime isolation is tested.
-   No RLS policy or schema change is made without approval.

### Phase 4 --- Express API integration tests

**Objective:** Cover backend HTTP behavior systematically.

Tasks:

1.  Audit existing API routes and middleware. Build a route inventory
    with authentication and authorization requirements.
2.  Reuse Vitest. Add Supertest only if it is not already available and
    is the simplest fit.
3.  Test each important route for:
    -   Valid request and expected status/body.
    -   Missing/invalid authentication.
    -   Invalid/missing fields and malformed IDs.
    -   Unauthorized owner/participant/third-party access.
    -   Missing, deleted or unavailable records.
    -   Duplicate requests and idempotency where relevant.
    -   Database/provider error handling.
    -   Correct error status and response shape.
4.  Include rate-limit tests only for routes where rate limiting is
    actually implemented.
5.  Ensure API tests use the non-production test environment and safe
    fixtures.
6.  Do not mock the database for tests claimed to be API/database
    integration tests. Mocks may be used for isolated unit tests or
    explicit provider-failure tests.

**Acceptance criteria:**

-   Critical routes have a documented test matrix.
-   Authentication, validation and authorization failures are covered.
-   Error responses do not leak secrets or internal stack traces.
-   Existing API behavior and contracts remain unchanged unless
    approved.

### Phase 5 --- Regression, edge-case and concurrency tests

**Objective:** Test failure conditions likely to cause real production
defects.

Prioritize cases relevant to existing features:

-   Empty, whitespace-only, overlong, malformed and unexpected input.
-   Invalid IDs, missing records and deleted records.
-   Duplicate applications, messages, ratings or submissions.
-   Rapid repeated clicks/submissions.
-   Concurrent updates to gig/application/completion state.
-   Two users attempting conflicting state transitions.
-   Session expiration during an operation.
-   Network interruption and retry behavior.
-   Realtime disconnect/reconnect and duplicate event handling.
-   Location permission denied, no results, invalid suggestion and
    out-of-radius results.
-   Timezone/date boundaries and expired gigs.
-   Database/provider failures and safe recovery.

Rules:

-   Add a regression test for every confirmed defect that is fixed with
    approval.
-   Do not add speculative tests that require changing product rules.
-   Do not use arbitrary timing sleeps to simulate concurrency; use
    controlled synchronization where possible.

**Acceptance criteria:**

-   Critical state transitions and duplicate/concurrent operations have
    meaningful coverage.
-   Tests are deterministic and repeatable.
-   Any race condition that cannot be reproduced reliably is documented
    with evidence.

### Phase 6 --- Browser and responsive coverage

**Objective:** Catch browser-specific and layout regressions without
making the suite unnecessarily slow.

Tasks:

1.  Keep Chromium as the full browser E2E baseline.
2.  Add Firefox and WebKit smoke coverage for critical routes and
    authentication guards.
3.  Cover responsive widths: 375, 390, 768, 1024 and 1440 CSS pixels.
4.  Check for horizontal overflow and major layout failures on landing,
    login, signup, browse, create-gig and chat pages where available.
5.  Keep the full authenticated journey suite on Chromium initially;
    expand to other browsers only where justified by observed
    compatibility risk.
6.  Do not change the visual design to satisfy arbitrary screenshot
    differences. Investigate actual functional/layout regressions.

**Acceptance criteria:**

-   Chromium full suite passes.
-   Firefox and WebKit critical smoke tests pass, or documented
    environment-specific blockers exist.
-   Responsive checks cover the listed widths on the agreed critical
    pages.

### Phase 7 --- Performance, accessibility and security checks

**Objective:** Establish useful baseline checks without introducing
expensive or production-risky testing.

Tasks:

1.  **Accessibility:** Add automated axe-core checks to key pages if
    compatible with the current Playwright setup. Check landing, login,
    signup and the main authenticated pages. Fix only
    test/infrastructure issues automatically; report application defects
    for approval.
2.  **Performance:** Capture a repeatable Lighthouse baseline for key
    public pages and, where practical, authenticated pages. Record
    metrics and environment. Do not invent arbitrary pass thresholds;
    propose thresholds based on the measured baseline and obtain
    approval before enforcing them.
3.  **Load:** Add a small, controlled k6 or equivalent smoke/load
    scenario only if the test environment can safely support it. Start
    with low concurrency and a short duration. Never load-test
    production. Do not create large volumes of messages/users/data.
4.  **Security:** Run dependency audit and a safe baseline scanner such
    as OWASP ZAP against a local or dedicated test deployment only.
    Avoid destructive/active scans unless explicitly approved.
5.  Report findings with severity, evidence and affected component. Do
    not automatically change application code or security configuration.

**Acceptance criteria:**

-   Accessibility, performance, load and security checks have repeatable
    documented commands.
-   Baseline results and environment are recorded.
-   No scan targets production.
-   No arbitrary thresholds are introduced without approval.
-   Findings are reported separately from test-infrastructure failures.

### Phase 8 --- Unified local QA workflow and documentation

**Objective:** Make the test environment usable by the developer every
day and ready for a later CI workflow.

Tasks:

1.  Provide clear commands, adapted to the repository's actual package
    layout, for:
    -   Unit tests.
    -   Client browser E2E.
    -   API integration tests.
    -   Database/RLS tests.
    -   Cross-browser smoke tests.
    -   Accessibility checks.
    -   Performance/load/security checks.
    -   TypeScript, lint and production build.
    -   A safe local QA command that runs the appropriate
        non-destructive suites.
2.  Do not make a single default command silently mutate a remote
    database. Remote integration/RLS tests must require explicit opt-in
    and preflight checks.
3.  Make test execution order clear. Separate fast tests from suites
    requiring Supabase or external services.
4.  Document prerequisites, environment variables, test-account setup,
    how to run tests, how to inspect reports, cleanup behavior and
    troubleshooting.
5.  Update `AGENT_IMPLEMENTATION_TRACK.md` with:
    -   Architecture and test strategy.
    -   Completed phases.
    -   Files changed.
    -   Commands and actual results.
    -   New dependencies and reasons.
    -   Known failures and limitations.
    -   Safe setup/cleanup instructions.
    -   Exact next steps.
6.  Do not configure GitHub Actions, branch protection, Vercel
    deployment, staging deployment or production deployment in this
    task. The local suite should be ready for a separate CI/CD task
    later.

**Acceptance criteria:**

-   A developer can follow the documentation from a clean checkout.
-   Commands are accurate and verified.
-   Safe local tests can run without remote data mutation.
-   Remote mutation suites are explicit, guarded and documented.
-   The implementation handoff is current.

------------------------------------------------------------------------

## 5. Priority if time or environment is constrained

Do not sacrifice safety or test integrity to complete every phase
quickly.

**Must complete first:** 1. Phase 0 --- safe environment and baseline.
2. Phase 1 --- reliable infrastructure. 3. Phase 2 --- authenticated
critical browser journeys. 4. Phase 3 --- RLS/database security. 5.
Phase 4 --- API integration.

**Then complete:** 6. Phase 5 --- regression/concurrency. 7. Phase 6 ---
cross-browser/responsive. 8. Phase 7 ---
accessibility/performance/security baselines. 9. Phase 8 --- unified
commands and documentation.

If an external service, provider account, browser installation or safe
test database is unavailable, do not fake a passing result. Mark that
coverage **BLOCKED** or **NOT RUN**, explain the missing prerequisite
and continue with independent work.

------------------------------------------------------------------------

## 6. Definition of done

The task is complete only when all of the following are true:

-   [ ] Existing baseline tests have been rerun and results recorded.
-   [ ] No test can mutate a production database; unsafe/unknown targets
    fail closed.
-   [ ] Existing passing tests remain passing, or every regression is
    clearly reported.
-   [ ] Authenticated browser journeys cover the critical Creator,
    Worker and Third Party workflows.
-   [ ] Location autocomplete/radius behavior is tested without exposing
    coordinates or accepting arbitrary unselected text.
-   [ ] API integration tests cover critical success, validation,
    authentication and authorization paths.
-   [ ] All relevant database tables have an RLS access matrix and
    meaningful positive/negative tests.
-   [ ] Realtime private-data isolation is tested.
-   [ ] Regression and important concurrency cases are covered.
-   [ ] Chromium full suite and Firefox/WebKit smoke tests have results.
-   [ ] Responsive checks cover the agreed viewport widths.
-   [ ] Accessibility, performance, load and security checks have
    documented baselines or explicit blockers.
-   [ ] Unified commands and setup/troubleshooting documentation are
    verified.
-   [ ] `AGENT_IMPLEMENTATION_TRACK.md` is updated.
-   [ ] No production deployment or GitHub Actions/CI/CD configuration
    was performed.
-   [ ] No unapproved application, schema, RLS, authentication or API
    behavior changes were made.

A phase is **not complete** merely because files were created. It is
complete only after its acceptance criteria have been run and the actual
results recorded.

------------------------------------------------------------------------

## 7. Required final report from Antigravity

At the end, return a concise but complete report with:

1.  **Status by phase:** COMPLETE / PARTIAL / BLOCKED / NOT STARTED.
2.  **Baseline vs final:** exact test counts and build/lint results.
3.  **Commands:** exact commands to run each suite and the unified safe
    QA command.
4.  **Coverage:** journeys, routes, tables, RLS cases and browsers
    covered.
5.  **Files changed:** grouped by test infrastructure, tests and
    documentation.
6.  **Dependencies:** every added package and its purpose.
7.  **Failures and defects:** distinguish test failures, infrastructure
    failures and actual application defects.
8.  **Security:** which Supabase project/environment was used; confirm
    no production mutation; explain RLS tests' role/JWT setup without
    revealing secrets.
9.  **Limitations:** every skipped, blocked, mocked or unverified
    scenario.
10. **Handoff:** location and summary of
    `AGENT_IMPLEMENTATION_TRACK.md`, plus exact next steps for a
    separate GitHub Actions CI task.

**Final instruction:** Follow this document as the implementation
specification. Make reasonable repository-specific decisions without
asking the user to redesign the plan. Ask for approval only at the
explicit stop-and-report boundaries. Do not claim completion without
executed verification evidence.
