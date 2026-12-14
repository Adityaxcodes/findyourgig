# FindYourGig — Complete Removal of Phone OTP Authentication

## Objective

Cleanly remove the phone number OTP authentication system from FindYourGig.

Going forward, the application should use **email OTP authentication as its only authentication method**.

The existing email authentication system, including its OTP delivery configuration, must continue working.

This is a cleanup and simplification task, not an authentication redesign.

## Phase 1 — Audit the existing authentication architecture

Before modifying anything, inspect the entire project.

Identify all phone OTP-related functionality, including:

- Login and signup UI.
- Phone number input fields and validation.
- Country code selectors.
- Phone OTP sending functionality.
- Phone OTP verification.
- Supabase phone authentication calls.
- Backend API endpoints and controllers.
- Authentication hooks and contexts.
- Session management.
- Middleware and protected routes.
- Redirect and callback handling.
- Phone-specific error messages.
- Tests and test fixtures.
- Environment variables and configuration.
- Documentation and implementation tracking files.

Search the entire repository for phone authentication references.

Distinguish between:
1. Phone OTP authentication.
2. Phone numbers stored as profile information.
3. Phone numbers used for communication or other application features.

Do not confuse these separate functionalities.

## Phase 2 — Remove phone OTP functionality

Remove all phone OTP authentication functionality cleanly.

This includes:

- Phone OTP login and signup options.
- Phone OTP verification screens and components.
- Phone OTP API calls.
- Phone authentication handlers.
- Phone-specific authentication state.
- Phone OTP validation and error handling.
- Unused phone authentication utilities.
- Unused dependencies, if any are exclusively required for phone OTP.
- Phone OTP-related tests and fixtures.

Remove obsolete code rather than simply hiding it in the interface.

## Phase 3 — Preserve email authentication

Email OTP must remain fully functional.

Verify that:

1. Users can register using their email address.
2. OTP emails are delivered successfully.
3. Users can verify their email OTP.
4. Existing users can log in using email OTP.
5. Sessions are established correctly.
6. Profile initialization works after verification.
7. Authenticated users reach the correct page.
8. Logout works correctly.
9. Protected routes remain protected.
10. Expired and invalid OTPs are handled correctly.

Preserve the existing Supabase email authentication implementation and Brevo SMTP configuration.

Do not introduce email magic links or passwords unless the existing implementation already requires them.

## Phase 4 — Review phone number dependencies

Important: Do not blindly delete phone number fields from the database.

Inspect how phone numbers are used elsewhere.

For example:
- User profile information.
- Gig creator contact information.
- Communication between gig creators and workers.
- Existing database constraints.
- Profile forms and API responses.

Remove phone numbers only from authentication-related functionality.

Preserve unrelated functionality unless it is genuinely obsolete and its removal is explicitly justified.

Do not delete existing user phone data or perform destructive migrations.

If a database change is necessary, explain why and provide a safe migration.

## Phase 5 — Supabase configuration review

Inspect the Supabase authentication configuration and identify whether phone authentication can safely be disabled.

Document the exact dashboard changes required.

Do not modify production authentication settings automatically.

Ensure email OTP continues to work with the existing SMTP configuration.

Do not weaken RLS policies or change unrelated authentication security settings.

## Phase 6 — UI and design cleanup

Clean up the authentication interface.

Requirements:

- Email should be the only authentication identifier.
- Remove phone number input fields from login/signup authentication screens.
- Remove country code selectors.
- Remove phone OTP buttons and instructions.
- Ensure the email OTP interface is clean and consistent.
- Preserve the existing FindYourGig design system.
- Follow `client/design/context.md`.
- Do not introduce new colours, fonts, gradients, or unrelated redesigns.

Check mobile and desktop layouts.

## Phase 7 — Regression testing

Test the complete email authentication flow:

1. New user signup.
2. Email OTP delivery.
3. Valid OTP verification.
4. Invalid OTP.
5. Expired OTP.
6. Existing user login.
7. Session persistence after refresh.
8. Profile initialization.
9. Protected routes.
10. Logout.
11. Redirect after authentication.

Also verify:

- No phone OTP authentication references remain in active application code.
- No broken imports or unused components remain.
- No authentication regressions.
- Existing profile and gig contact functionality still works.

Run the relevant existing test suites, including:

- `npm run test:qa:safe`
- Relevant authentication integration tests.
- TypeScript checks.
- ESLint.
- Relevant Playwright tests.
- Production builds.

Use only the existing non-production Supabase test project for tests that mutate database state.

Never run mutating integration tests against production.

## Strict constraints

- Do not rewrite the entire authentication architecture.
- Do not remove email OTP.
- Do not delete user accounts or existing profile data.
- Do not remove phone number fields that are required by unrelated features.
- Do not weaken authentication security or RLS policies.
- Do not introduce unnecessary dependencies.
- Do not modify unrelated pages or features.
- Do not claim functionality is removed until repository-wide searches and tests verify it.
- Preserve existing project conventions and architecture.

## Documentation

Update:

- `AGENT_IMPLEMENTATION_TRACK.md`
- `QA_BUG_REPORT.md`, if applicable.
- `QA_TEST_PLAN.md`, if applicable.

Record all removed functionality, preserved functionality, configuration changes, and test results.

## Mandatory final report

### 1. Simple Explanation for the Developer

Explain in beginner-friendly language:

- What phone OTP authentication was doing.
- Which parts of the application depended on it.
- What you removed.
- How email OTP authentication works now.
- Why the application continues working after the removal.

Avoid unnecessary technical jargon.

### 2. Implementation Details

List:
- Files modified.
- Files deleted.
- Backend changes.
- Frontend changes.
- Database changes, if any.
- Supabase configuration changes required.

### 3. Verification

Provide:
- Tests executed.
- Pass/fail counts.
- Build results.
- Confirmation that email OTP works end to end.
- Confirmation that phone OTP authentication has been removed.

### 4. Remaining Manual Steps

Clearly list any Supabase dashboard settings I need to change myself.

**Final requirement:** Do not stop after removing the phone OTP interface. Complete the repository-wide cleanup, preserve email authentication, run regression tests, and provide the beginner-friendly explanation before declaring the task complete.