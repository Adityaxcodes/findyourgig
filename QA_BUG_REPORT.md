# FindYourGig — QA Bug Report

## Summary
- **Scope:** Final Pre-Deployment Handoff (`docs/FINAL_PRE_DEPLOYMENT_HANDOFF.md`, Phases 1–6) against non-production Supabase project `ltcugyzfxhedadktkuec`
- **Status:** Both critical concurrency defects, all serious WCAG 2.1 AA accessibility violations on public pages, and the WebKit `375px` `/signup` overflow are **FIXED & VERIFIED**.

## Findings & Resolution Status

### 1. [Critical/Medium -> FIXED] Concurrent `acceptApplication` race returned `500` or `200` instead of `409`
- **Original severity & behaviour:** Concurrent `POST /api/gigs/:id/applications/:applicationId/accept` requests for two applications on the same gig returned `500` or `200` on the losing request instead of `409 Conflict`.
- **Root cause:** `acceptApplication` in `server/src/controllers/gigLifecycleController.ts` read `gig` and `application` outside `db.transaction(...)` without a row-level lock and did not guard updates with `status = 'OPEN'` / `status = 'PENDING'`.
- **Fix implemented:** Moved the entire read, ownership/state check, and updates inside `db.transaction` with `SELECT id FROM public.gigs WHERE id = ${gigId} FOR UPDATE` and conditional `WHERE status = 'OPEN'` / `status = 'PENDING'`, throwing a typed `LifecycleHttpError(409, ...)` on stale/conflicting transitions.
- **Regression test:** `server/tests/integration/edge-concurrency.test.ts` (5 repeated concurrent race iterations + independent-gig concurrency + 403/409 checks).
- **Final status:** **FIXED** (verified 5/5 `[200, 409]` with 1 `ACCEPTED` application in DB).

### 2. [Critical/Medium -> FIXED] Concurrent `confirmGigCompletion` lost update left gig `IN_PROGRESS`
- **Original severity & behaviour:** Concurrent Creator + Worker `POST /api/gigs/:id/confirm-completion` requests both returned `200`, while `gigs.status` remained `IN_PROGRESS` instead of `COMPLETED`.
- **Root cause:** `confirmGigCompletion` in `server/src/controllers/gigLifecycleController.ts` read `gig` without locking and wrote both `ownerConfirmedAt` and `workerConfirmedAt` from its stale snapshot, overwriting the other party's timestamp.
- **Fix implemented:** Wrapped `confirmGigCompletion` in `db.transaction` with `SELECT id FROM public.gigs WHERE id = ${gigId} FOR UPDATE` so concurrent confirmations serialize per gig and preserve both timestamps.
- **Regression test:** `server/tests/integration/edge-concurrency.test.ts` (5 repeated concurrent Creator+Worker completion races, verifying `COMPLETED` + both timestamps non-null + idempotent repeat `200` + `409` on `OPEN` gig).
- **Final status:** **FIXED** (verified 5/5 `COMPLETED` with both timestamps persisted).

### 3. [Low -> FIXED] WebKit `375px` `/signup` 5px horizontal overflow (`380px` vs `375px`)
- **Root cause:** `.signup-panel`, `.signup-fields`, `.signup-field`, and `.phone-input-wrap input` inside CSS Grid/Flex lacked `min-width: 0` / `width: 0; flex: 1 1 0%`, causing WebKit to expand `.signup-field` to `362px` (`right: 380px`).
- **Fix implemented:** Added `min-width: 0`, `box-sizing: border-box`, and `flex: 1 1 0%; width: 0; min-width: 0;` to `.signup-panel`, `.signup-fields`, `.signup-field`, `.phone-input-wrap`, and `.phone-input-wrap input` in `client/src/app/globals.css`.
- **Regression test:** `client/tests/e2e/responsive.spec.ts` (`chromium` + `webkit` across `375`, `390`, `768`, `1024`, `1440` px).
- **Final status:** **FIXED** (`30/30` passed across Chromium + WebKit).

### 4. [Low / Accessibility -> FIXED] Serious WCAG 2.1 AA violations on `/`, `/login`, `/signup`
- **Root cause:** Muted olive-sage hex values fell below `4.5:1` contrast; `.brand` had `aria-label="Maggie home"` instead of visible `"findyourgig."`; `.legal-note a` lacked `text-decoration: underline`.
- **Fix implemented:** Updated `client/src/components/findyourgig-landing.tsx` (`.brand` `<span className="sr-only"> home</span>` + `aria-hidden="true"` on decorative `fyg` badge) and `client/src/app/globals.css` (darkened muted olive text tokens to `#4d5645` / `#404938` / `#5c6356` / `#384231`, increased `.feature-*` opacity to `0.92`, added `text-decoration: underline` on `.legal-note a`).
- **Regression test:** `client/tests/e2e/a11y.spec.ts` asserting **0 serious or critical** `axe-core` WCAG 2.1 A/AA violations.
- **Final status:** **FIXED** (`3/3` passed with 0 serious or critical violations).

### 5. [Info -> ACCEPTED RISK / INTENTIONAL DEFENSE-IN-DEPTH] Direct PostgREST queries return `42501 permission denied` on `users`, `gigs`, `gig_applications`
- **Root cause:** Migrations `0000` and `0001` intentionally omit `GRANT SELECT TO authenticated` on `users` and `gigs`.
- **Review result:** Verified via `grep -rn "\.from(" client/src/` that the client performs **zero** direct PostgREST table queries; all data access goes through Express (`DATABASE_URL`).
- **Final status:** **ACCEPTED RISK (Intentional Defense-in-Depth)** — least-privilege preserved; no broad `GRANT SELECT` added.

### 6. [Info -> ACCEPTED RISK (DevDependencies)] `npm audit` findings in `client/` and `server/`
- **Remediation applied:** Ran `npm audit fix` in `client/`, patching `cross-spawn` (`7.0.6 -> 7.1.2`, critical) and `minimatch` (`11.0.9 -> 11.0.10`, low).
- **Remaining vulnerabilities:**
  - `client/` (3 remaining: `@vitest/mocker <=4.1.11` moderate, `tinypool <=2.1.1` critical, `vitest` transitive): upgrading `vitest` to `5.1.2` conflicts with `client`'s `@types/node@^20` peer dependency. Dev/test runner only; not bundled in Next.js production build.
  - `server/` (4 remaining: `esbuild <=0.24.2` moderate via `@esbuild-kit/*` -> `drizzle-kit@0.31.11`): `--force` would downgrade `drizzle-kit` to `0.18.1` (breaking). CLI schema/migration devDependency only; not executed in Express production runtime.
- **Final status:** **ACCEPTED RISK** (dev/build-tooling only; no production runtime dependency vulnerabilities).

### 7. [Environment Limitation -> UNRESOLVED (Host Blocked)] Playwright `firefox-1572` Nightly fails to launch on macOS host
- **Details:** `firefox-1572/firefox/Nightly.app` exits with `Could not find profile folder.` even with `TMPDIR=/tmp` in standalone `firefox.launch()`.
- **Final status:** **UNRESOLVED (Host Environment Limitation)** — Firefox tests were NOT executed (`0/23 BLOCKED`); Chromium (`23/23`) and WebKit (`23/23`) passed.
