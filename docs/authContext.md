# FindYourGig — Complete Phone OTP Authentication Implementation

Implement the complete authentication system for FindYourGig using the existing project architecture.

## Existing technology stack
- Frontend: Next.js App Router, React, TypeScript
- Backend: Node.js, Express, TypeScript
- Authentication: Supabase Auth (Phone OTP)
- Database: Supabase PostgreSQL
- ORM: Drizzle ORM
- Location support: PostGIS

## 1. Frontend integration
Connect the existing landing page, signup page and login page.

- Landing page navigation should lead to the correct signup/login routes.
- Signup collects full name and phone number.
- Login collects phone number.
- Country code defaults to India (+91).
- After submitting the phone number, display an OTP verification screen.
- OTP screen must support verification, resend OTP, countdown, loading states and error messages.
- Maintain the existing visual design, typography, colors and responsive layouts.
- Do not unnecessarily redesign the existing pages.

## 2. Supabase authentication
Implement phone-based authentication using Supabase Auth.

- Configure OTP requests.
- Implement OTP verification.
- Handle invalid and expired OTPs.
- Implement resend OTP with appropriate cooldown.
- Handle signup and login correctly.
- Handle unregistered phone numbers gracefully.
- Maintain authenticated sessions across page refreshes.
- Implement logout and session refresh.

Do not implement custom OTP generation or store OTP codes in our database.

## 3. PostgreSQL profile integration
Create or update the application users table using Drizzle ORM.

Suggested fields:
- id: UUID referencing Supabase Auth user ID
- full_name
- phone
- created_at
- updated_at

After successful signup and OTP verification, create the application profile.

For existing users, retrieve their existing profile rather than creating duplicates.

Ensure the profile ID matches the Supabase Auth UUID.

Implement appropriate unique constraints, foreign keys and Row Level Security policies.

## 4. Backend integration
- Implement Express authentication middleware.
- Verify Supabase access tokens on protected API requests.
- Use Drizzle ORM for application database operations.
- Never trust user IDs supplied by the frontend for authorization.
- Never expose the Supabase service-role key to the frontend.
- Validate and sanitize incoming data.
- Add appropriate request rate limiting and error handling.

## 5. Route protection
- Protect authenticated dashboard routes.
- Redirect unauthenticated users to login.
- Redirect authenticated users away from login/signup where appropriate.
- Ensure logout clears the authenticated session.
- Handle expired sessions gracefully.

## 6. Testing
Test:
- Successful signup
- Successful login
- Invalid OTP
- Expired OTP
- OTP resend
- Duplicate account prevention
- Unregistered login number
- Profile creation
- Session persistence
- Logout
- Protected route access
- Unauthorized API requests

## Important implementation instructions
1. First inspect the existing repository, folder structure, installed dependencies and environment configuration.
2. Do not assume that Supabase, Drizzle or Express is already configured.
3. Identify missing configuration before implementing.
4. Present an implementation plan and explain any architectural issues before making major changes.
5. Preserve existing landing, signup and login UI.
6. Do not introduce unnecessary dependencies.
7. Do not hardcode secrets or credentials.
8. Keep frontend, backend, database and authentication responsibilities separated.
9. Implement incrementally and verify each stage.
10. Document all required environment variables and Supabase dashboard configuration.

The goal is a production-minded, secure phone OTP authentication system, not merely a UI demonstration.

## Supabase Project Setup & Environment Configuration

A Supabase project has been created for FindYourGig.

The project provides the managed PostgreSQL database and Supabase Auth service. Use this existing project; do not create another Supabase project or a separate PostgreSQL database.

### Environment Configuration

Create and configure:

- `client/.env.local`
- `client/.env.local.example`
- `server/.env`
- `server/.env.example`

Required configuration:

**Frontend:**
- Supabase project URL
- Supabase publishable key

**Backend:**
- Supabase project URL
- Supabase server-side secret key, if required by the chosen architecture
- PostgreSQL connection string for Drizzle ORM

### Security Requirements

1. Never expose server-side secrets or database credentials to the frontend.
2. Never commit actual environment files or credentials to GitHub.
3. Use placeholders in example environment files.
4. Do not invent credential values.
5. Verify that all required environment variables exist without printing their values.
6. Reuse the existing Supabase project and PostgreSQL database.

### Database Migration Safety

- Generate Drizzle migrations locally.
- Review generated SQL before execution.
- Do not apply migrations to the remote Supabase database without explicit approval.
- Do not perform destructive database operations without explicit approval.

### Manual Dashboard Configuration

Document the required Supabase Dashboard configuration, including phone authentication, SMS provider setup, OTP settings and database connection details.