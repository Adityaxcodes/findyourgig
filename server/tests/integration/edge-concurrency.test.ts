import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getSafeEnv,
  createAdminSupabase,
  createSqlClient,
  provisionTestUser,
  cleanupTestUsers,
  type TestUserAccount,
} from "../helpers/integrationFixture.js";
import {
  startTestApiServer,
  apiFetch,
  type ApiServerHandle,
} from "../helpers/apiServerFixture.js";

const target = getSafeEnv();

describe("Phase 5: Edge Cases, Input Boundaries & Concurrency", () => {
  let server: ApiServerHandle;
  let admin: SupabaseClient;
  let sql: ReturnType<typeof createSqlClient>;
  let creator: TestUserAccount;
  let workerA: TestUserAccount;
  let workerB: TestUserAccount;

  beforeAll(async () => {
    admin = createAdminSupabase(target);
    sql = createSqlClient(target);
    server = await startTestApiServer(5102);

    creator = await provisionTestUser(target, admin, sql, "EdgeCreator");
    workerA = await provisionTestUser(target, admin, sql, "EdgeWorkerA");
    workerB = await provisionTestUser(target, admin, sql, "EdgeWorkerB");
  }, 45000);

  afterAll(async () => {
    const ids = [creator?.id, workerA?.id, workerB?.id].filter(Boolean);
    if (admin && ids.length > 0) {
      await cleanupTestUsers(admin, ids);
    }
    if (sql) {
      await sql.end();
    }
    if (server) {
      await server.stop();
    }
  }, 30000);

  async function createOpenGig(title: string): Promise<string> {
    const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const res = await apiFetch(
      server.baseUrl,
      "/api/gigs",
      {
        method: "POST",
        body: JSON.stringify({
          title,
          description: "Edge/concurrency test gig with valid description.",
          category: "DELIVERY_LOGISTICS",
          locationName: "Hyderabad, Telangana",
          latitude: 17.4483,
          longitude: 78.3915,
          workDate: futureDate,
          startTime: "10:00",
          duration: 3,
          durationUnit: "HOURS",
          paymentType: "FIXED",
          paymentAmount: 500,
          workTimezone: "Asia/Kolkata",
        }),
      },
      creator.accessToken
    );
    expect(res.status).toBe(201);
    return (res.json.data as { id: string }).id;
  }

  it("handles concurrent application acceptance and completion repeatedly with strict 409 and zero lost updates", async () => {
    // Run 5 iterations to verify deterministic behavior under concurrency
    for (let i = 0; i < 5; i++) {
      const gigId = await createOpenGig(`Concurrent Race Gig #${i + 1}`);

      const appARes = await apiFetch(
        server.baseUrl,
        `/api/gigs/${gigId}/apply`,
        { method: "POST", body: JSON.stringify({ note: "Worker A" }) },
        workerA.accessToken
      );
      const appBRes = await apiFetch(
        server.baseUrl,
        `/api/gigs/${gigId}/apply`,
        { method: "POST", body: JSON.stringify({ note: "Worker B" }) },
        workerB.accessToken
      );
      expect(appARes.status).toBe(201);
      expect(appBRes.status).toBe(201);

      const appAId = (appARes.json.data as { id: string }).id;
      const appBId = (appBRes.json.data as { id: string }).id;

      // Unauthorized caller must be rejected with 403
      const unauthAccept = await apiFetch(
        server.baseUrl,
        `/api/gigs/${gigId}/applications/${appAId}/accept`,
        { method: "POST" },
        workerA.accessToken
      );
      expect(unauthAccept.status).toBe(403);

      // Race two accept requests concurrently on the same gig
      const [resA, resB] = await Promise.all([
        apiFetch(
          server.baseUrl,
          `/api/gigs/${gigId}/applications/${appAId}/accept`,
          { method: "POST" },
          creator.accessToken
        ),
        apiFetch(
          server.baseUrl,
          `/api/gigs/${gigId}/applications/${appBId}/accept`,
          { method: "POST" },
          creator.accessToken
        ),
      ]);

      const statuses = [resA.status, resB.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      const acceptedRows = await sql`
        SELECT id, worker_id FROM public.gig_applications
        WHERE gig_id = ${gigId} AND status = 'ACCEPTED'
      `;
      expect(acceptedRows).toHaveLength(1);

      const acceptedWorkerToken =
        resA.status === 200 ? workerA.accessToken : workerB.accessToken;

      // Race creator & accepted worker completion confirmations concurrently
      const [c1, c2] = await Promise.all([
        apiFetch(
          server.baseUrl,
          `/api/gigs/${gigId}/confirm-completion`,
          { method: "POST" },
          creator.accessToken
        ),
        apiFetch(
          server.baseUrl,
          `/api/gigs/${gigId}/confirm-completion`,
          { method: "POST" },
          acceptedWorkerToken
        ),
      ]);
      expect(c1.status).toBe(200);
      expect(c2.status).toBe(200);

      const [dbGig] = await sql`
        SELECT status, owner_confirmed_at, worker_confirmed_at
        FROM public.gigs WHERE id = ${gigId}
      `;
      expect(dbGig.status).toBe("COMPLETED");
      expect(dbGig.owner_confirmed_at).not.toBeNull();
      expect(dbGig.worker_confirmed_at).not.toBeNull();

      // Repeated confirmation is idempotent (200)
      const repeatConfirm = await apiFetch(
        server.baseUrl,
        `/api/gigs/${gigId}/confirm-completion`,
        { method: "POST" },
        creator.accessToken
      );
      expect(repeatConfirm.status).toBe(200);
    }

    // Concurrent accepts on two DIFFERENT gigs must both succeed (200 & 200)
    const gig1 = await createOpenGig("Independent Gig 1");
    const gig2 = await createOpenGig("Independent Gig 2");
    const [a1, a2] = await Promise.all([
      apiFetch(
        server.baseUrl,
        `/api/gigs/${gig1}/apply`,
        { method: "POST", body: JSON.stringify({ note: "G1" }) },
        workerA.accessToken
      ),
      apiFetch(
        server.baseUrl,
        `/api/gigs/${gig2}/apply`,
        { method: "POST", body: JSON.stringify({ note: "G2" }) },
        workerB.accessToken
      ),
    ]);
    const [acc1, acc2] = await Promise.all([
      apiFetch(
        server.baseUrl,
        `/api/gigs/${gig1}/applications/${(a1.json.data as { id: string }).id}/accept`,
        { method: "POST" },
        creator.accessToken
      ),
      apiFetch(
        server.baseUrl,
        `/api/gigs/${gig2}/applications/${(a2.json.data as { id: string }).id}/accept`,
        { method: "POST" },
        creator.accessToken
      ),
    ]);
    expect(acc1.status).toBe(200);
    expect(acc2.status).toBe(200);

    // Confirming an OPEN gig returns 409
    const openGig = await createOpenGig("Unassigned Open Gig");
    const invalidConfirm = await apiFetch(
      server.baseUrl,
      `/api/gigs/${openGig}/confirm-completion`,
      { method: "POST" },
      creator.accessToken
    );
    expect(invalidConfirm.status).toBe(409);
  }, 60000);

  it("deduplicates concurrent conversation creation for the same gig + worker", async () => {
    const gigId = await createOpenGig("Concurrent Chat Gig");

    const [r1, r2] = await Promise.all([
      apiFetch(
        server.baseUrl,
        "/api/conversations",
        { method: "POST", body: JSON.stringify({ gigId }) },
        workerA.accessToken
      ),
      apiFetch(
        server.baseUrl,
        "/api/conversations",
        { method: "POST", body: JSON.stringify({ gigId }) },
        workerA.accessToken
      ),
    ]);

    expect([200, 201]).toContain(r1.status);
    expect([200, 201]).toContain(r2.status);
    const id1 = (r1.json.data as { id: string }).id;
    const id2 = (r2.json.data as { id: string }).id;
    expect(id1).toBe(id2);

    // Boundary checks on chat messages: whitespace-only & >2000 chars
    const emptyMsg = await apiFetch(
      server.baseUrl,
      `/api/conversations/${id1}/messages`,
      { method: "POST", body: JSON.stringify({ body: "   \n\t  " }) },
      workerA.accessToken
    );
    expect(emptyMsg.status).toBe(400);

    const longMsg = await apiFetch(
      server.baseUrl,
      `/api/conversations/${id1}/messages`,
      { method: "POST", body: JSON.stringify({ body: "x".repeat(2001) }) },
      workerA.accessToken
    );
    expect(longMsg.status).toBe(400);
  });

  it("enforces review boundaries and soft-deleted gig isolation", async () => {
    const gigId = await createOpenGig("Boundary & Delete Gig");

    // Review on OPEN gig must be rejected
    const openReview = await apiFetch(
      server.baseUrl,
      "/api/reviews",
      {
        method: "POST",
        body: JSON.stringify({ gigId, rating: 5, comment: "Premature" }),
      },
      workerA.accessToken
    );
    expect([400, 403, 409]).toContain(openReview.status);

    // Out-of-range ratings (0 and 6) must be 400
    for (const badRating of [0, 6]) {
      const r = await apiFetch(
        server.baseUrl,
        "/api/reviews",
        {
          method: "POST",
          body: JSON.stringify({ gigId, rating: badRating }),
        },
        workerA.accessToken
      );
      expect(r.status).toBe(400);
    }

    // Soft-delete gig and verify Worker receives 404 and cannot apply
    const delRes = await apiFetch(
      server.baseUrl,
      `/api/gigs/${gigId}`,
      { method: "DELETE" },
      creator.accessToken
    );
    expect(delRes.status).toBe(200);

    const fetchDeleted = await apiFetch(
      server.baseUrl,
      `/api/gigs/${gigId}`,
      {},
      workerA.accessToken
    );
    expect(fetchDeleted.status).toBe(404);

    const applyDeleted = await apiFetch(
      server.baseUrl,
      `/api/gigs/${gigId}/apply`,
      { method: "POST", body: JSON.stringify({ note: "After delete" }) },
      workerA.accessToken
    );
    expect([400, 404]).toContain(applyDeleted.status);
  });
});
