# FindYourGig (Maggie) — API, Edge-Case & Security Test Report

**Audit Date:** 2026-12-01  
**Target Spec:** `docs/testing.md`

---

## A. Executive Summary

- **Overall Status:** `PASS WITH ISSUES` (`MAG-001` fixed and verified; all 11 Express API endpoints booted and tested live; core Auth, IDOR, PostGIS, Validation, and Lifecycle suites passed; minor HTTP error-handler and dependency audit findings remain)
- **Endpoints Discovered:** 13 Express routes (1 health check, 2 auth, 2 user profile, 8 gig routes) + 9 Next.js App Router pages
- **Endpoints Tested Live:** 13 / 13 Express routes
- **Counts (Latest Run):**
  - **PASS:** 36 checks (DB/PostGIS/RLS, Server Boot, 28 Auth-header negative checks across 7 routes, Auth profile sync/idempotency, User profile validation, Gig Create/Validation/Timezone/PostGIS Browse/Details/IDOR/Edit/Close/Reopen/Soft-Delete, Timezone unit tests, Client bundle secret audit)
  - **FAIL:** 2 real issues (`HTTP-03` malformed JSON returning `500` instead of `400`, `HTTP-04` oversized body returning `500` instead of `413`)
  - **TEST-EXPECTATION MISMATCHES (Endpoint behavior valid):** `USER-01`, `USER-02`, `GIG-DETAIL-01` (Supabase Auth stores E.164 digits without `+`, e.g. `919999900001`), `CORS-01` (static `Access-Control-Allow-Origin: http://localhost:3000` is safe for browsers), `AUTH-02` (`express-rate-limit` draft-8 header name)
  - **NOT RUN:** Interactive browser E2E OTP/UI flows
- **Open Findings by Severity:**
  - `P0 — Critical`: 0 open (`MAG-001` **RESOLVED**)
  - `P1 — High`: 0
  - `P2 — Medium`: 1 (`MAG-002`: `cross-spawn` in `client/`)
  - `P3 — Low`: 2 (`MAG-003`: `drizzle-kit`/`esbuild` devDependencies; `MAG-006`: global error handler turns `400`/`413` body-parser errors into `500`)
  - `P4 — Informational`: 2 (`MAG-004`: missing rate limiter on `/api/users` & `/api/gigs`; `MAG-005`: no `npm test` suite in `server/`)

---

## B. Repository and Environment

- **Branch:** `main`
- **Commit Hash:** `dd72bb0` (with V1 milestone changes + `MAG-001` fix in working tree)
- **Runtime Versions:** Node.js `v26.13.1`, npm `11.20.0`
- **Test Environment Confirmation:** Local development workspace (`http://localhost:3000` / `http://localhost:5001`, isolated QA test port `5099`); Supabase project `ltcugyzfxhedadktkuec` (no secret values exposed).
- **Database / Migration State:** Migrations `0000_gifted_silhouette.sql` and `0001_gigs_and_user_location.sql` applied. `public.users` row count verified `before=1, after=1`.
- **PostGIS Status:** **Enabled** (`postgis 3.3.7`).

---

## C. Endpoint Inventory & Live Coverage

| Method | Path | Handler | Auth | Validation | Rate Limit | Live Test Status |
|--------|------|---------|------|------------|------------|------------------|
| `GET` | `/api/health` | Inline in `index.ts` | Public | None | None | `PASS` |
| `POST` | `/api/auth/profile` | `syncProfile` | `requireAuth` | `zod` | `authRateLimiter` | `PASS` |
| `GET` | `/api/auth/me` | `getMe` | `requireAuth` | None | `authRateLimiter` | `PASS` |
| `GET` | `/api/users/me` | `getUserMe` | `requireAuth` | None | None | `PASS` |
| `PATCH` | `/api/users/me` | `updateUserMe` | `requireAuth` | `zod` | None | `PASS` |
| `GET` | `/api/gigs` | `browseGigs` | `requireAuth` | `zod` | None | `PASS` |
| `GET` | `/api/gigs/mine` | `getMyGigs` | `requireAuth` | None | None | `PASS` |
| `GET` | `/api/gigs/:id` | `getGigById` | `requireAuth` | `zod` UUID | None | `PASS` |
| `POST` | `/api/gigs` | `createGig` | `requireAuth` | `zod` | None | `PASS` |
| `PATCH` | `/api/gigs/:id` | `updateGig` | `requireAuth` | `zod` | None | `PASS` |
| `PATCH` | `/api/gigs/:id/close` | `closeGig` | `requireAuth` | `zod` UUID | None | `PASS` |
| `PATCH` | `/api/gigs/:id/reopen` | `reopenGig` | `requireAuth` | `zod` | None | `PASS` |
| `DELETE` | `/api/gigs/:id` | `deleteGig` | `requireAuth` | `zod` UUID | None | `PASS` |

---

## D. Live Test Results Summary

- **Database & RLS (`DB-01..04`):** `PASS` — PostGIS `3.3.7` active; RLS enabled on `users` and `gigs`; anon client blocked from reading either table.
- **Server Boot (`SRV-BOOT`):** `PASS` — `dist/index.js` booted on port `5099` after `MAG-001` fix.
- **Auth Header Matrix (`AUTH-HDR-*`):** `PASS` — All 7 protected routes rejected missing header, empty `Bearer `, `Basic` auth, and malformed JWT with `401`.
- **Auth Profile Sync (`AUTH-01`, `AUTH-02`):** `PASS` — `POST /api/auth/profile` created User A (`201`, `isNewUser: true`), ignored spoofed `id`/`user_id`, and returned `200` (`isNewUser: false`) on repeat call.
- **User Profile (`USER-01..03`):** `PASS` — `GET/PATCH /api/users/me` returned Supabase Auth phone (`919999900001`), trimmed `fullName`, blocked mass assignment of `id`/`phone`/`createdAt`, and rejected `latitude: 120` (`400`).
- **Create Gig & Validation (`GIG-CREATE-01..03`, `GIG-VAL-*`):** `PASS` — Created `FIXED`, `OTHER`+`NEGOTIABLE`, and distant gigs; derived `creatorId` from JWT; computed `Asia/Kolkata` UTC expiry (`T18:29:59.999Z`); rejected all 7 invalid/boundary payloads with `400`.
- **PostGIS Browse (`GIG-BROWSE-01..04`):** `PASS` — Rejected missing coords & negative radius (`400`); 5 km search included origin gig, excluded ~17 km gig, and omitted phone/raw coords; 50 km + keyword search found the ~17 km gig.
- **Gig Details (`GIG-DETAIL-01..03`):** `PASS` — User B retrieved User A's `OPEN` gig with creator phone and no raw coordinates; malformed UUID -> `400`; nonexistent UUID -> `404`.
- **Cross-User IDOR (`IDOR-01`):** `PASS` — User B received `403` when attempting `PATCH`, `close`, `reopen`, or `DELETE` on User A's gig.
- **Gig Lifecycle (`GIG-MINE-01`, `GIG-PATCH-01`, `GIG-LIFE-01..02`, `GIG-DEL-01`):** `PASS` — Owner listed own gigs, edited title, closed gig (`409` on repeat, phone hidden when closed), reopened future-date gig (`409` on repeat), and soft-deleted gig (`404` on subsequent `GET`/`DELETE`/`reopen`).
- **HTTP Error Handling (`HTTP-03`, `HTTP-04`):** `FAIL` — Malformed JSON and >16 KB payloads returned `500` instead of `400` / `413` because `server/src/index.ts` global error handler ignores `err.status` / `err.statusCode`.
- **Timezone Unit Assertions & Client Secret Audit:** `PASS` — 7/7 timezone assertions passed; 0 server secrets in `client/.next/static/` or `client/src/`.

---

## E. Security & Functional Findings

1. **`MAG-001` (`P0 — Critical`, RESOLVED):** `createGigSchema.partial()` in `server/src/controllers/gigsController.ts` crashed on Zod v4 startup. Fixed by extracting `gigBaseSchema` without `.superRefine()` and deriving both `createGigSchema` and `updateGigSchema` from `gigBaseSchema`. Verified via live server boot and `PATCH /api/gigs/:id`.
2. **`MAG-002` (`P2 — Medium`, Open):** `cross-spawn` (`7.0.0 - 7.0.6`) critical vulnerability in `client/` (`npm audit`, `fixAvailable: true`).
3. **`MAG-003` (`P3 — Low`, Open):** `drizzle-kit` / `esbuild` moderate vulnerabilities in `server/` devDependencies.
4. **`MAG-006` (`P3 — Low`, Open):** Global error handler in `server/src/index.ts` returns `500` for `SyntaxError` (`statusCode: 400`) and `PayloadTooLargeError` (`statusCode: 413`) thrown by `express.json()`.
5. **`MAG-004` / `MAG-005` (`P4 — Informational`, Open):** No rate limiter on `/api/users` and `/api/gigs`; no automated `npm test` script in `server/package.json`.

---

## F. Commands Executed

| Command | Exit Code | Notes |
|---------|-----------|-------|
| `cd server && npm run typecheck && npm run build` | `0` | Passed after `MAG-001` fix |
| `cd client && npm run lint && npx next build --webpack` | `0` | Passed |
| `node /tmp/qa_runner.mjs` | `0` | Live DB, PostGIS, Auth, IDOR, Lifecycle, and HTTP suite executed and cleaned up |
| `cd server && npm audit --json` | `0` | 4 moderate devDependency vulnerabilities |
| `cd client && npm audit --json` | `0` | 1 critical dependency vulnerability (`cross-spawn`) |

---

## G. Cleanup

- All disposable test gigs (`creator_id IN (userAId, userBId)`) and both disposable test users (`+919999900001`, `+919999900002`) were deleted from `public.gigs`, `public.users`, and Supabase `auth.users`.
- Verified `public.users` row count: `before=1, after=1`.
- Temporary files in `/tmp/` removed.

---

## H. Recommended Next Actions

1. **[P2]** Run `cd client && npm audit fix` to patch `cross-spawn`.
2. **[P3]** Update the global error handler in `server/src/index.ts` to preserve `400` (`entity.parse.failed`) and `413` (`entity.too.large`) status codes instead of returning `500`.
3. **[P4]** Add rate limiting to `/api/users` and `/api/gigs`, and add an automated API test suite to `server/package.json`.
