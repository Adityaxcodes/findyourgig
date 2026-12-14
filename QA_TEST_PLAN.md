# FindYourGig — QA Test Plan (Phase 1)

## 1. Testing Architecture
- **E2E Runner:** `@playwright/test` installed in `client/` (`client/playwright.config.ts`)
- **Language:** TypeScript (`client/tests/e2e/*.spec.ts`)
- **Browser Target:** Chromium (`Desktop Chrome` project)
- **Failure Artifacts:** Screenshots (`only-on-failure`), traces (`retain-on-failure`), HTML report (`client/playwright-report/`)
- **Server Startup:** Configured via `webServer` in `client/playwright.config.ts` (`npm run dev` on `http://localhost:3000`, reusing an already running local dev server when not in CI).
- **AI-Assisted QA Workflow:** Playwright Test for deterministic regression checks + Playwright MCP + Antigravity for exploratory UI/flow verification.

## 2. Installation & Execution Commands
- Install dependencies (already installed in `client/`):
  ```bash
  cd client
  npm install -D @playwright/test
  npx playwright install chromium
  ```
- Run E2E tests (headless):
  ```bash
  npm run test:e2e
  # or from client/: npm run test:e2e
  ```
- Run E2E tests (headed):
  ```bash
  cd client && npm run test:e2e:headed
  ```
- View HTML report:
  ```bash
  cd client && npm run test:e2e:report
  ```

## 3. Phase 1 Test Coverage (`client/tests/e2e/smoke.spec.ts`)
All Phase 1 tests are strictly **read-only** and **non-destructive**:
1. **Landing Page Render:** Verifies `/` returns `< 400`, renders main navigation (`Log in`, `Sign up`), and displays hero heading with zero uncaught `pageerror`s and zero 5xx/failed same-origin network requests.
2. **Auth Page Navigation:** Verifies clicking `Log in` and `Sign up` loads `/login` and `/signup` with `Phone` / `Email` tabs, `Full name` field (on `/signup`), and `Continue with Google` button without JS/network errors.
3. **Protected Route Guard:** Verifies unauthenticated visits to `/browse` and `/chat` redirect cleanly to `/login?redirectedFrom=...`.

## 4. Safety Rules
- Never run against production.
- Never execute destructive SQL or mutate real user records.
- Never hardcode credentials or expose Supabase secrets.

## 5. Planned Next Phases (Not Yet Implemented)
- Phase 2: Authenticated E2E journeys using dedicated demo credentials (`findyourgig-demo-credentials.local.json`) for:
  - Location & radius search (`/browse`)
  - Gig creation & lifecycle (`/create-gig`, `/my-gigs`, `/gigs/[id]`)
  - In-app chat & Realtime (`/chat`)
  - Public profiles, reviews, and block/report (`/users/[id]`)


## 6. Implemented Priority 1 & Priority 2 Suites (Verified)
- **Playwright Read-Only E2E (`npm run test:e2e`):**
  - `client/tests/e2e/smoke.spec.ts` (3 tests): Landing page render, main nav to `/login` & `/signup`, `/browse` & `/chat` redirects.
  - `client/tests/e2e/auth-guards.spec.ts` (5 tests): Remaining protected route redirects (`/create-gig`, `/my-gigs`, `/profile`, `/dashboard`, `/gigs/[id]`, `/users/[id]`), client-side validation on `/login` & `/signup` without triggering OTPs, `/auth/callback?error=access_denied` handling, and mobile (`390x844`) zero-overflow check.
- **Vitest Unit Tests (`npm run test:unit`):**
  - `server/tests/unit/timezone.test.ts` (5 tests): `isValidIanaTimezone`, `isValidCalendarDate`, `getTodayInTimezone`, `computeWorkDateExpiryUtc`.
  - `client/tests/unit/auth.test.ts` (9 tests): `formatE164Phone`, `normalizeEmail`, `mapAuthError`.


## 7. Local QA Implementation Plan (Phases 0–8 Complete)
- **Safety Preflight (`server/tests/helpers/safeTestEnv.ts`, `.mjs`):** Fail-closed guard requiring `ALLOW_TEST_DATA_MUTATION=true`, `TEST_SUPABASE_PROJECT_REF`, and `PROD_SUPABASE_PROJECT_REFS` denylist check before mutating Supabase Auth or PostgreSQL.
- **Authenticated E2E (`client/tests/e2e/authenticated-journeys.spec.ts` + `fixtures/authFixture.ts`):** 6 isolated 3-user browser journeys covering profile persistence, browse/radius search, gig creation without coordinate leakage, live Realtime chat & third-party isolation, applications + two-party completion, and public profiles/reviews/reports/blocks.
- **PostgreSQL & RLS Integration (`server/tests/integration/rls.test.ts`):** 8 tests covering `anon` & `authenticated` access across all 8 tables (`users`, `gigs`, `gig_applications`, `conversations`, `messages`, `reviews`, `user_blocks`, `user_reports`) and Supabase Realtime private-message isolation.
- **Express API Integration (`server/tests/integration/api.test.ts`):** 8 tests covering `/api/health`, 404, 401 guards, `/api/auth`, `/api/users`, `/api/locations`, `/api/gigs`, `/api/conversations`, `/api/reviews`, `/api/safety`, and `authRateLimiter` (draft-8 headers + 429).
- **Edge & Concurrency (`server/tests/integration/edge-concurrency.test.ts`):** 3 tests covering concurrent `acceptApplication`, concurrent `confirm-completion`, concurrent `createOrGetConversation`, message boundaries, review boundaries, and soft-deleted gig isolation.
- **Responsive & Cross-Browser (`client/tests/e2e/responsive.spec.ts`, `client/playwright.config.ts`):** Public pages tested across `375`, `390`, `768`, `1024`, `1440` CSS px on Chromium and WebKit (`firefox` blocked by local Playwright Nightly binary).
- **Accessibility & Security (`client/tests/e2e/a11y.spec.ts`, `npm audit`):** `@axe-core/playwright` WCAG 2.1 A/AA checks + local load-time baseline (`< 5000ms`), plus `npm audit` on `client/` and `server/`.
- **Unified Commands:**
  - Safe non-mutating suite: `npm run test:qa:safe`
  - Guarded server integration (RLS + API + Concurrency): `ALLOW_TEST_DATA_MUTATION=true TEST_SUPABASE_PROJECT_REF=ltcugyzfxhedadktkuec npm run test:integration`
  - Guarded authenticated Playwright journeys: `ALLOW_TEST_DATA_MUTATION=true TEST_SUPABASE_PROJECT_REF=ltcugyzfxhedadktkuec npm run test:e2e:auth`


## 8. Final Pre-Deployment Verification (2026-12-07)
- **Target non-production Supabase project ref:** `ltcugyzfxhedadktkuec`
- **Production Builds:**
  - `npm run build:server` (`tsc`) -> exit `0`
  - `cd client && npx next build --webpack` -> exit `0` (15/15 routes built)
- **Safe Non-Mutating Suite (`npm run test:qa:safe`, read-only):**
  - Exit `0`: Server unit `9/9`, Client unit `9/9`, Server & Client `tsc --noEmit` `0` errors, ESLint `0` errors / `0` warnings, Chromium Playwright `26/26` (`smoke.spec.ts` 3, `auth-guards.spec.ts` 5, `responsive.spec.ts` 15, `a11y.spec.ts` 3 — 0 serious/critical WCAG 2.1 AA violations).
- **Server Integration Suite (`ALLOW_TEST_DATA_MUTATION=true TEST_SUPABASE_PROJECT_REF=ltcugyzfxhedadktkuec npm run test:integration`, mutates test project `ltcugyzfxhedadktkuec` & cleans up):**
  - Exit `0`: **3/3 files, 19/19 tests passed** (`rls.test.ts` 8/8, `api.test.ts` 8/8, `edge-concurrency.test.ts` 3/3 including 5x repeated concurrency races) in `119.25s`.
- **Authenticated E2E Journeys (`ALLOW_TEST_DATA_MUTATION=true TEST_SUPABASE_PROJECT_REF=ltcugyzfxhedadktkuec npm run test:e2e:auth`, mutates test project `ltcugyzfxhedadktkuec` & cleans up):**
  - Exit `0`: **6/6 passed** on Chromium in `52.9s`.
- **Cross-Browser Read-Only (`cd client && npm run test:e2e -- --project=chromium --project=webkit tests/e2e/smoke.spec.ts tests/e2e/auth-guards.spec.ts tests/e2e/responsive.spec.ts`):**
  - Exit `0`: **46/46 passed** (Chromium `23/23`, WebKit `23/23`) in `14.5s`.
  - **Firefox (`--project=firefox`):** **0/23 BLOCKED** (`firefox-1572` Nightly binary failed to launch with `Could not find profile folder.`).


## 9. Post-Phone-OTP-Removal Regression (2026-12-14)
- **Safe Non-Mutating QA (`npm run test:qa:safe`):** Exit `0` — Server unit `9/9`, Client unit `5/5` (`auth.test.ts`), TypeScript `0` errors, ESLint `0` errors / `0` warnings, Chromium Playwright `26/26` (`smoke.spec.ts` 3, `auth-guards.spec.ts` 5, `responsive.spec.ts` 15, `a11y.spec.ts` 3).
- **Authenticated 3-User E2E (`npm run test:e2e:auth` on non-prod `ltcugyzfxhedadktkuec`):** Exit `0` — `6/6` passed (`1.1m`).
- **Production Builds:** `npm run build:server` -> exit `0`; `cd client && npx next build --webpack` -> exit `0` (`14/14` routes).


## 10. Google OAuth Email OTP Verification Regression (2026-12-14)
- **Unit (`server/tests/unit/googleOtpMiddleware.test.ts`):** `3/3` passed (JWT `session_id` + `amr` extraction, fail-closed on malformed tokens).
- **Integration (`server/tests/integration/google-otp.test.ts` on non-prod `ltcugyzfxhedadktkuec`):** `4/4` passed (`401` unauthenticated, `400` invalid/malformed OTP, non-OAuth status bypass, PostgREST RLS isolation on `oauth_email_verifications`).
- **Safe QA (`npm run test:qa:safe`):** Exit `0` (`12/12` server unit, `5/5` client unit, `0` TS/ESLint errors, `26/26` Chromium Playwright including `/verify-email` unauthenticated guard).
- **Production Builds:** `npm run build:server` -> exit `0`; `cd client && npx next build --webpack` -> exit `0` (`15/15` routes).
