# FindYourGig — Add Email OTP Verification After Google OAuth

## Objective

Keep BOTH authentication options enabled:

1. Continue with Email — existing email OTP authentication.
2. Continue with Google — Google OAuth followed by an additional email OTP verification.

I do NOT want Google OAuth removed.

Currently, Google OAuth authenticates the user and takes them directly to the profile-saving page.

I want Google OAuth users to complete an additional email OTP verification before proceeding.

## Required Google authentication flow

1. User clicks Continue with Google.
2. Google OAuth authentication takes place normally.
3. After successful Google authentication, retrieve the verified email address associated with the Google account.
4. Send a separate OTP to that same email address using the existing Supabase email OTP infrastructure and Brevo SMTP configuration.
5. Show a dedicated OTP verification screen.
6. User enters the OTP.
7. Verify the OTP successfully.
8. Only after successful verification, allow the user to continue into the application.
9. Apply the same profile-completion routing logic used by email OTP authentication:
   - New users without completed profiles → Profile setup.
   - Existing users with completed profiles → Browse Gigs.

## Important authentication and security requirements

This is an additional verification step after Google OAuth, not a replacement for Google OAuth.

Investigate the current Supabase OAuth and email OTP implementation before choosing the technical approach.

CRITICAL:

- Do not assume that calling Supabase `signInWithOtp` after Google OAuth automatically provides additional verification.
- Supabase may replace or alter the existing authentication session when another OTP sign-in is performed.
- Do not accidentally create a second user account.
- Do not lose the original Google-authenticated user's identity.
- Do not allow access to protected application routes before the additional OTP verification succeeds.
- Do not trust a frontend-only boolean to indicate that additional verification has been completed.
- Do not allow users to bypass the OTP step by refreshing the page or manually navigating to protected routes.
- Preserve the original Google account's user ID and profile association.
- Do not weaken RLS policies or expose service-role credentials.

Design a secure implementation that preserves the Google-authenticated identity while enforcing the additional email verification.

If Supabase's standard authentication APIs cannot safely support this exact flow without replacing the session, investigate an appropriate secure server-side verification approach before implementation.

Do not implement a workaround that merely displays an OTP screen without actually enforcing verification.

## Email OTP flow

The existing Continue with Email flow must remain unchanged and fully functional.

Both authentication methods must eventually reach the same authenticated application state and profile-routing logic.

## UI requirements

- Keep the Continue with Google button.
- Keep the existing email OTP option.
- Display the Google account's email on the additional OTP screen.
- Provide OTP resend functionality with cooldown.
- Provide appropriate error handling.
- Provide a way to cancel and restart Google authentication.
- Preserve the existing FindYourGig design system.
- Ensure mobile responsiveness.

## Testing requirements

Test:

1. Email OTP login still works.
2. Google OAuth still works.
3. Google OAuth triggers the additional email OTP.
4. The OTP reaches the correct Google account email.
5. Correct OTP allows the user to continue.
6. Incorrect OTP is rejected.
7. Expired OTP is rejected.
8. OTP resend works.
9. Refreshing during verification cannot bypass verification.
10. Existing users reach Browse Gigs after verification.
11. New users reach profile setup after verification.
12. Google authentication does not create duplicate application profiles.
13. The original Google user ID remains associated with the correct profile.
14. Unverified Google sessions cannot access protected application APIs.

Use only the existing non-production Supabase project for mutating tests.

## Documentation

Update `AGENT_IMPLEMENTATION_TRACK.md` and relevant QA documentation.

## Mandatory final report

Include a section titled **Simple Explanation for the Developer**.

Explain:

- How Google OAuth works.
- Why it previously bypassed the OTP screen.
- How the additional email OTP verification works.
- How the original Google identity and session are preserved.
- How the system prevents bypassing verification.
- What files were changed.
- What tests passed and failed.
- Any remaining configuration requirements.

Do not claim success until the entire Google OAuth → Email OTP → Profile routing flow has been tested.

Do not modify unrelated functionality.