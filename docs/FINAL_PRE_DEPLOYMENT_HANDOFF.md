# FindYourGig — Final Pre-Deployment Handoff

**Objective:** Resolve the known QA findings, add regression coverage, execute final verification, and make an evidence-based deployment decision.

**Deployment status at handoff:** HOLD until both critical concurrency defects are fixed and verified.

---

## 1. Baseline QA results

The following results were reported before this handoff:

| Suite | Reported result |
|---|---|
| Safe non-mutating QA (`npm run test:qa:safe`) | Passed: server unit 9/9, client unit 9/9, TypeScript checks 0 errors, ESLint 0 errors / 0 warnings, Chromium read-only Playwright 26/26 |
| Server integration | Passed: 19/19 across RLS, API and edge-concurrency test files |
| Authenticated 3-user Playwright journeys | Passed: 6/6 |
| Cross-browser read-only run | Chromium 23/23; WebKit 22/23; Firefox blocked because Nightly failed to launch |
| Dependency audit | Client: 5 devDependency vulnerabilities (1 low, 1 moderate, 3 critical); server: 4 devDependency vulnerabilities (4 moderate) |

These are the **baseline results**, not proof that the defects below have been fixed. Re-run the relevant suites after changes.

## 2. Strict implementation rules

1. Do not introduce new product features.
2. Do not redesign unrelated screens or refactor unrelated modules.
3. Do not weaken, skip, delete, quarantine, or loosen existing tests merely to obtain a passing result.
4. Preserve the existing architecture, API contracts, authentication, authorization, RLS protections, and business rules.
5. Inspect the actual implementation and existing tests before changing code.
6. Make database state transitions atomic and safe under concurrency.
7. Never run destructive or mutating tests against production data.
8. Keep test credentials and test-only configuration out of production.
9. Update `AGENT_IMPLEMENTATION_TRACK.md` as work progresses.
10. If a requirement conflicts with existing business rules or architecture, stop and document the conflict rather than silently changing behaviour.

---

## 3. Phase 1 — Critical concurrency defects

### 3.1 `acceptApplication` race condition

**Observed defect:** Concurrent requests to:

```text
POST /api/gigs/:id/applications/:applicationId/accept
```

for two different applications on the same gig sometimes caused the losing request to return `500` or `200` instead of a consistent `409 Conflict`. The database retained only one `ACCEPTED` application, but the API response was incorrect.

**Required work:**

- Trace the route, controller, service, database queries, transaction boundaries, constraints, and error handling.
- Identify the exact race and the source of the incorrect response.
- Enforce the existing business invariant: at most one application can be accepted for a gig.
- Make the acceptance transition atomic under concurrent requests. Use the database's transaction and locking/conditional-update capabilities appropriately.
- Ensure the losing request receives a consistent `409 Conflict`, not an unhandled database error or false success.
- Preserve authentication, authorization, ownership checks, and existing response contracts.
- Do not expose raw database errors or internal details to clients.
- Ensure rollback leaves no partial or contradictory state.

**Regression tests required:**

- Two different applications accepted concurrently for the same gig.
- Exactly one request succeeds and the other receives the documented conflict response.
- Exactly one application is `ACCEPTED` in the database.
- Concurrent requests for different gigs do not block or conflict unnecessarily.
- Invalid application/gig combinations and unauthorized callers remain correctly rejected.
- Repeat the race test enough times to provide meaningful confidence; avoid relying on a single lucky run.

### 3.2 `confirmGigCompletion` lost update

**Observed defect:** Concurrent Creator and Worker requests to:

```text
POST /api/gigs/:id/confirm-completion
```

both returned `200`, while the gig remained `IN_PROGRESS` instead of reaching `COMPLETED`.

**Required work:**

- Trace the completion route, service, persistence logic, transaction boundaries, and current completion business rules.
- Determine how the two confirmations are represented and why concurrent updates overwrite or fail to observe one another.
- Persist each party's confirmation atomically so concurrent requests cannot lose an update.
- Transition the gig to `COMPLETED` only when the existing business rules are satisfied by both required confirmations.
- Return success only when the requested operation was actually persisted or was legitimately idempotent under the established API contract.
- Return a consistent conflict response for stale or invalid state transitions where appropriate.
- Preserve participant authorization and prevent unrelated users from confirming completion.
- Ensure repeated requests do not corrupt state or create duplicate side effects.

**Regression tests required:**

- Creator and Worker confirmations submitted concurrently.
- Both confirmations are retained.
- The gig reaches `COMPLETED` when and only when the existing rules are satisfied.
- Repeated confirmation requests behave consistently with the API's idempotency contract.
- Unauthorized users and invalid gig states are rejected.
- No lost updates under repeated concurrent test runs.

**Phase 1 exit criteria:** Both defects have regression tests; the tests pass repeatedly; persisted state and HTTP responses are correct. Do not proceed to deployment while either critical defect remains.

---

## 4. Phase 2 — Accessibility and responsive UI

### 4.1 Serious accessibility findings

**Observed findings:**

- `color-contrast` on `/`, `/login`, and `/signup`.
- `label-content-name-mismatch` on `/`.
- `link-in-text-block` on `/login`.
- The baseline reported zero critical axe violations, but serious findings remain.

**Required work:**

- Inspect each violation and the exact affected element.
- Correct text/background contrast to meet the applicable WCAG 2.1 AA contrast requirement.
- Make accessible names accurately correspond to visible labels.
- Ensure links within text blocks are visually distinguishable without relying only on colour.
- Preserve keyboard accessibility, focus visibility, semantic HTML, and screen-reader usability.
- Preserve the existing FindYourGig visual identity and design tokens.
- Use only the approved Soft Sage, Deep Olive, and Pure Black palette values already defined in `client/design/context.md`.
- Do not introduce new brand colours or gradients.
- Preserve the existing Humane display typography and regular sans-serif interface typography.

**Regression tests required:**

- Re-run axe checks on `/`, `/login`, and `/signup`.
- Assert no serious or critical violations for the affected rules.
- Check keyboard focus and accessible names for the changed controls and links.
- Do not turn real violations into annotations or exclusions just to get a green result.

### 4.2 WebKit signup horizontal overflow

**Observed defect:** WebKit reports `scrollWidth = 380px` and `innerWidth = 375px` on `/signup`, causing 5px horizontal overflow.

**Required work:**

- Reproduce at a 375px viewport in WebKit.
- Identify the actual overflowing element and its layout cause.
- Fix the source of overflow rather than applying a broad `overflow-x: hidden` workaround.
- Check nearby mobile breakpoints and the existing responsive test matrix.
- Ensure the fix does not regress Chromium.

**Regression tests required:**

- WebKit `/signup` at 375px has no unintended horizontal overflow.
- Existing responsive checks pass in Chromium and WebKit.
- Verify the page remains usable and content is not clipped.

---

## 5. Phase 3 — Dependency security and Firefox environment

### 5.1 Dependency audit

**Baseline findings:**

- Client devDependencies: `vitest`, `tinypool`, `cross-spawn`, `minimatch`, and `@vitest/mocker` appear in the reported vulnerability set.
- Server devDependencies: `drizzle-kit`, `esbuild`, and `@esbuild-kit/*` appear in the reported vulnerability set.

**Required work:**

- Run fresh audits in both `client/` and `server/`; do not assume the baseline list is still current.
- Inspect the dependency tree and identify direct versus transitive dependencies.
- Check available patched versions and compatibility with the current Node/toolchain versions.
- Prefer compatible patched updates.
- Do not blindly run `npm audit fix --force`.
- Avoid unnecessary major-version upgrades or unrelated dependency churn.
- Keep package manifests and lockfiles consistent.
- Re-run relevant tests and production builds after updates.
- Document each remaining vulnerability with package, severity, dependency path, whether it affects production runtime or development tooling, available remediation, and reason for deferral.
- Do not describe a vulnerability as harmless solely because it is in a devDependency; assess the actual exposure and build/deployment environment.

**Exit criteria:** Fresh audit results are documented, actionable fixes are applied where safe, and any remaining findings are explicitly assessed.

### 5.2 Firefox Playwright launch failure

**Observed environment issue:** Firefox Nightly binary `firefox-1572` failed to launch on the macOS host with:

```text
Could not find profile folder.
```

**Required work:**

- Inspect Playwright version, browser configuration, installed browser binaries, launch options, and host environment.
- Determine whether the problem is an installation mismatch, unsupported Nightly build, profile path issue, or host-specific failure.
- Use the Playwright-supported browser installation for the project's pinned Playwright version where appropriate.
- Do not change application code to work around a browser installation problem.
- Run the relevant smoke, auth-guard, and responsive suites in Firefox after it launches successfully.
- If the current host remains incompatible, use a reliable compatible CI or alternative environment and document the exact limitation.
- Never report Firefox as passed if the browser did not launch or the tests did not execute.

---

## 6. Phase 4 — PostgREST permission review

**Observed behaviour:** Direct authenticated PostgREST queries return `42501 permission denied` for `users`, `gigs`, and `gig_applications`. The reported application operations route through Express.

**Required work:**

- Inspect actual database grants, RLS policies, API exposure, and the intended data-access architecture.
- Verify whether Express is deliberately the only supported application data-access path for these tables.
- Confirm that the application does not rely on direct client-side PostgREST reads or writes for these tables.
- Do not add broad `GRANT SELECT TO authenticated` permissions simply to remove the error.
- Preserve least-privilege access and existing RLS protections.
- If direct access is intentionally unsupported, document that as an intentional defense-in-depth decision.
- If a legitimate application workflow requires direct access, design the narrowest appropriate grant and RLS policy, then test it explicitly.
- Record the decision and its security implications in the QA report and implementation track.

---

## 7. Phase 5 — Final regression verification

After all fixes, execute the following commands using the intended **test Supabase project**, never production.

### 7.1 Safe non-mutating QA

```bash
npm run test:qa:safe
```

Verify server/client unit tests, TypeScript checks, client ESLint, and read-only Chromium Playwright tests.

### 7.2 Server integration tests

```bash
ALLOW_TEST_DATA_MUTATION=true TEST_SUPABASE_PROJECT_REF=ltcugyzfxhedadktkuec npm run test:integration
```

Verify RLS, Express API, concurrency, fixtures, and cleanup.

### 7.3 Authenticated E2E journeys

```bash
ALLOW_TEST_DATA_MUTATION=true TEST_SUPABASE_PROJECT_REF=ltcugyzfxhedadktkuec npm run test:e2e:auth
```

Verify the authenticated multi-user journeys and ensure all test data is isolated and cleaned up.

### 7.4 Cross-browser read-only tests

```bash
cd client && npm run test:e2e -- tests/e2e/smoke.spec.ts tests/e2e/auth-guards.spec.ts tests/e2e/responsive.spec.ts
```

Record separate, exact results for Chromium, Firefox, and WebKit. Include test counts and any skipped, blocked, or failed tests.

### 7.5 Additional release checks

- Run fresh dependency audits in `client/` and `server/`.
- Run the repository's actual production build commands for client and server. Inspect `package.json` scripts first; do not invent script names.
- Confirm TypeScript checks pass.
- Confirm ESLint passes without errors or warnings.
- Confirm the authenticated user journeys still work.
- Verify no regression in authentication, gig creation, gig browsing, applications, application acceptance, messaging, and completion.
- Verify test fixtures and temporary data are cleaned up.
- Verify test-only configuration and credentials cannot leak into production.
- Verify required production environment variables are documented and configured in the deployment platform.
- Confirm the deployed build does not depend on local-only files, development servers, or test credentials.

**Important:** The integration and authenticated E2E commands permit test-data mutation. Confirm the project reference is the intended test project before running them. Never point these commands at production.

---

## 8. Phase 6 — Documentation updates

Update the following existing files:

### `QA_BUG_REPORT.md`

For every finding, record:

- Original severity and observed behaviour.
- Root cause.
- Fix implemented.
- Regression test added or updated.
- Final status: `FIXED`, `UNRESOLVED`, or `ACCEPTED RISK`.
- Evidence and any remaining limitation.

Do not mark an issue fixed without verification.

### `QA_TEST_PLAN.md`

Record:

- Exact command executed.
- Environment and browser versions where relevant.
- Test counts: passed, failed, skipped, and blocked.
- Exit code.
- Whether a suite was read-only or mutated test data.
- Test project reference used for mutating suites (do not include secrets).
- Any limitations.

### `AGENT_IMPLEMENTATION_TRACK.md`

Continuously record:

- Work completed and current status.
- Architecture and codebase context discovered.
- Important implementation decisions.
- Files changed.
- Tests added and commands executed.
- Known issues and unresolved risks.
- Exact next steps and final deployment recommendation.

---

## 9. Final release report — required format

At completion, provide a concise report containing:

1. **Deployment recommendation:** `READY FOR DEPLOYMENT` or `NOT READY FOR DEPLOYMENT`.
2. **Concurrency fixes:** Root cause, implementation, regression tests, and observed results for both defects.
3. **Accessibility and responsive fixes:** Findings resolved and remaining violations.
4. **Dependency security:** Fresh audit summary and remaining risks.
5. **Browser verification:** Separate Chromium, Firefox, and WebKit results.
6. **Permission review:** Final PostgREST/RLS decision and rationale.
7. **Files changed:** Complete list.
8. **Build verification:** Exact production build commands and results.
9. **Test verification:** Exact commands, counts, failures, skips, and blocked suites.
10. **Unresolved issues:** Explicitly list every remaining defect or accepted risk.
11. **Documentation:** Confirm the three QA/handoff documents were updated.

### Deployment decision rules

Recommend **NOT READY FOR DEPLOYMENT** if:

- Either critical concurrency defect remains unresolved.
- A concurrency regression test fails or has not been executed.
- Production builds fail.
- There is an unresolved critical security issue.
- A required test suite is blocked and no reliable alternative verification has been completed.
- The final report cannot establish that mutating tests used a non-production environment.

Do not claim all tests passed if any test was skipped, blocked, or never executed. Do not conceal unresolved security or accessibility findings. Distinguish verified fixes from accepted risks and environment limitations.

---

## 10. Final instruction to the implementation agent

Perform this as a focused final stabilization pass. Inspect first, make the smallest safe changes, add regression tests, run verification, and update the project handoff documents.

Do not deploy automatically and do not claim deployment readiness prematurely. Finish by presenting the complete release report and an explicit evidence-based deployment recommendation.

**Definition of done:** Both critical concurrency defects are fixed and regression-tested; accessibility and responsive findings are addressed; security and permissions are reviewed; production builds succeed; relevant tests are verified; documentation is current; and every remaining limitation is disclosed.
