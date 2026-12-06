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
import { startTestApiServer, apiFetch, type ApiServerHandle } from "../helpers/apiServerFixture.js";

const target = getSafeEnv();

describe("Phase 4: Express API Integration Tests", () => {
  let server: ApiServerHandle;
  let admin: SupabaseClient;
  let sql: ReturnType<typeof createSqlClient>;
  let creator: TestUserAccount;
  let worker: TestUserAccount;
  let thirdParty: TestUserAccount;

  let gigId: string;
  let applicationId: string;
  let conversationId: string;

  beforeAll(async () => {
    admin = createAdminSupabase(target);
    sql = createSqlClient(target);
    server = await startTestApiServer(5101);

    creator = await provisionTestUser(target, admin, sql, "APICreator");
    worker = await provisionTestUser(target, admin, sql, "APIWorker");
    thirdParty = await provisionTestUser(target, admin, sql, "APIThird");
  }, 45000);

  afterAll(async () => {
    const ids = [creator?.id, worker?.id, thirdParty?.id].filter(Boolean);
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

  it("returns 200 on /api/health and 404 on unknown routes", async () => {
    const health = await apiFetch(server.baseUrl, "/api/health");
    expect(health.status).toBe(200);
    expect(health.json.success).toBe(true);

    const notFound = await apiFetch(server.baseUrl, "/api/nonexistent-route");
    expect(notFound.status).toBe(404);
    expect(notFound.json.success).toBe(false);
  });

  it("rejects unauthenticated requests with 401 across all protected route groups", async () => {
    const routes = [
      "/api/auth/me",
      "/api/users/me",
      "/api/gigs",
      "/api/conversations",
      "/api/locations/search?q=Hyderabad",
      "/api/reviews/gig/00000000-0000-0000-0000-000000000000/mine",
      "/api/safety/blocks/status/00000000-0000-0000-0000-000000000000",
    ];

    for (const route of routes) {
      const res = await apiFetch(server.baseUrl, route);
      expect(res.status).toBe(401);
    }
  });

  it("handles /api/auth/me, /api/users/me, PATCH /api/users/me, and public profile 200/400/404", async () => {
    const me = await apiFetch(server.baseUrl, "/api/auth/me", {}, creator.accessToken);
    expect(me.status).toBe(200);
    expect(me.json.success).toBe(true);

    const badPatch = await apiFetch(
      server.baseUrl,
      "/api/users/me",
      { method: "PATCH", body: JSON.stringify({ fullName: "" }) },
      creator.accessToken
    );
    expect(badPatch.status).toBe(400);

    const goodPatch = await apiFetch(
      server.baseUrl,
      "/api/users/me",
      {
        method: "PATCH",
        body: JSON.stringify({ bio: "Updated API bio" }),
      },
      creator.accessToken
    );
    expect(goodPatch.status).toBe(200);

    const missingUser = await apiFetch(
      server.baseUrl,
      "/api/users/00000000-0000-0000-0000-000000000000",
      {},
      worker.accessToken
    );
    expect(missingUser.status).toBe(404);

    const publicProfile = await apiFetch(
      server.baseUrl,
      `/api/users/${creator.id}`,
      {},
      worker.accessToken
    );
    expect(publicProfile.status).toBe(200);

    // Regression: two new email-only users (Supabase returns phone: "") must both sync cleanly with phone: null
    const emailUser1 = await provisionTestUser(target, admin, sql, "EmailSync1");
    const emailUser2 = await provisionTestUser(target, admin, sql, "EmailSync2");
    try {
      await sql`DELETE FROM public.users WHERE id IN (${emailUser1.id}, ${emailUser2.id})`;
      const s1 = await apiFetch(
        server.baseUrl,
        "/api/auth/profile",
        { method: "POST", body: JSON.stringify({ fullName: "Email User One" }) },
        emailUser1.accessToken
      );
      const s2 = await apiFetch(
        server.baseUrl,
        "/api/auth/profile",
        { method: "POST", body: JSON.stringify({ fullName: "Email User Two" }) },
        emailUser2.accessToken
      );
      expect(s1.status).toBe(201);
      expect(s2.status).toBe(201);
      expect((s1.json.user as { phone: string | null }).phone).toBeNull();
      expect((s2.json.user as { phone: string | null }).phone).toBeNull();
    } finally {
      await cleanupTestUsers(admin, [emailUser1.id, emailUser2.id]);
    }
  });

  it("validates /api/locations/search and /api/locations/reverse without coordinate leakage", async () => {
    const shortQuery = await apiFetch(
      server.baseUrl,
      "/api/locations/search?q=a",
      {},
      creator.accessToken
    );
    expect(shortQuery.status).toBe(400);

    const badCoords = await apiFetch(
      server.baseUrl,
      "/api/locations/reverse?lat=abc&lng=78.39",
      {},
      creator.accessToken
    );
    expect(badCoords.status).toBe(400);

    const rev = await apiFetch(
      server.baseUrl,
      "/api/locations/reverse?lat=17.4483&lng=78.3915",
      {},
      creator.accessToken
    );
    expect(rev.status).toBe(200);
    const data = rev.json.data as Record<string, unknown> | undefined;
    const label = String(data?.label ?? data?.locationName ?? "");
    expect(label.length).toBeGreaterThan(0);
    expect(label).not.toMatch(/17\.4483/);
  });

  it("enforces Gig CRUD validation (400), 404, 403 ownership, and radius browse (200)", async () => {
    const invalidGig = await apiFetch(
      server.baseUrl,
      "/api/gigs",
      { method: "POST", body: JSON.stringify({ title: "x" }) },
      creator.accessToken
    );
    expect(invalidGig.status).toBe(400);

    const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const createRes = await apiFetch(
      server.baseUrl,
      "/api/gigs",
      {
        method: "POST",
        body: JSON.stringify({
          title: "API Integration Gig",
          description: "Testing Express POST /api/gigs with valid Zod payload.",
          category: "DELIVERY_LOGISTICS",
          locationName: "Hyderabad, Telangana",
          latitude: 17.4483,
          longitude: 78.3915,
          workDate: futureDate,
          startTime: "10:00",
          duration: 3,
          durationUnit: "HOURS",
          paymentType: "FIXED",
          paymentAmount: 750,
          workTimezone: "Asia/Kolkata",
        }),
      },
      creator.accessToken
    );
    expect(createRes.status).toBe(201);
    const createdData = createRes.json.data as { id: string };
    gigId = createdData.id;
    expect(gigId).toBeTruthy();

    const notFoundGig = await apiFetch(
      server.baseUrl,
      "/api/gigs/00000000-0000-0000-0000-000000000000",
      {},
      worker.accessToken
    );
    expect(notFoundGig.status).toBe(404);

    const badUuid = await apiFetch(
      server.baseUrl,
      "/api/gigs/not-a-uuid",
      {},
      worker.accessToken
    );
    expect(badUuid.status).toBe(400);

    const forbiddenEdit = await apiFetch(
      server.baseUrl,
      `/api/gigs/${gigId}`,
      { method: "PATCH", body: JSON.stringify({ title: "Unauthorized edit" }) },
      worker.accessToken
    );
    expect(forbiddenEdit.status).toBe(403);

    const browseRes = await apiFetch(
      server.baseUrl,
      "/api/gigs?latitude=17.4483&longitude=78.3915&radius=10",
      {},
      worker.accessToken
    );
    expect(browseRes.status).toBe(200);
    const browseData = browseRes.json.data as {
      items?: Array<{ id: string }>;
      maxRadiusKm?: number;
    };
    const list = browseData?.items ?? [];
    expect(list.some((g) => g.id === gigId)).toBe(true);
    expect(typeof browseData?.maxRadiusKm).toBe("number");
    expect(browseData!.maxRadiusKm!).toBeGreaterThanOrEqual(50);

    // 0 km endpoint is accepted by /api/gigs
    const zeroRadiusRes = await apiFetch(
      server.baseUrl,
      "/api/gigs?latitude=17.4483&longitude=78.3915&radius=0",
      {},
      worker.accessToken
    );
    expect(zeroRadiusRes.status).toBe(200);
  });

  it("handles conversations, applications (409 duplicate), accept (403/200), completion, and reviews", async () => {
    // Worker starts conversation
    const convRes = await apiFetch(
      server.baseUrl,
      "/api/conversations",
      { method: "POST", body: JSON.stringify({ gigId }) },
      worker.accessToken
    );
    expect([200, 201]).toContain(convRes.status);
    conversationId = (convRes.json.data as { id: string }).id;

    // ThirdParty blocked from reading conversation
    const thirdConv = await apiFetch(
      server.baseUrl,
      `/api/conversations/${conversationId}`,
      {},
      thirdParty.accessToken
    );
    expect(thirdConv.status).toBe(403);

    // Creator cannot apply to own gig
    const selfApply = await apiFetch(
      server.baseUrl,
      `/api/gigs/${gigId}/apply`,
      { method: "POST", body: JSON.stringify({ note: "Self apply" }) },
      creator.accessToken
    );
    expect([400, 403]).toContain(selfApply.status);

    // Worker applies -> 201, duplicate -> 200 (idempotent)
    const applyRes = await apiFetch(
      server.baseUrl,
      `/api/gigs/${gigId}/apply`,
      { method: "POST", body: JSON.stringify({ note: "Ready to help" }) },
      worker.accessToken
    );
    expect(applyRes.status).toBe(201);
    applicationId = (applyRes.json.data as { id: string }).id;

    const dupApply = await apiFetch(
      server.baseUrl,
      `/api/gigs/${gigId}/apply`,
      { method: "POST", body: JSON.stringify({ note: "Duplicate" }) },
      worker.accessToken
    );
    expect(dupApply.status).toBe(200);

    // ThirdParty cannot accept
    const thirdAccept = await apiFetch(
      server.baseUrl,
      `/api/gigs/${gigId}/applications/${applicationId}/accept`,
      { method: "POST" },
      thirdParty.accessToken
    );
    expect(thirdAccept.status).toBe(403);

    // Creator accepts -> 200
    const acceptRes = await apiFetch(
      server.baseUrl,
      `/api/gigs/${gigId}/applications/${applicationId}/accept`,
      { method: "POST" },
      creator.accessToken
    );
    expect(acceptRes.status).toBe(200);

    // Two-party completion
    const c1 = await apiFetch(
      server.baseUrl,
      `/api/gigs/${gigId}/confirm-completion`,
      { method: "POST" },
      creator.accessToken
    );
    expect(c1.status).toBe(200);

    const c2 = await apiFetch(
      server.baseUrl,
      `/api/gigs/${gigId}/confirm-completion`,
      { method: "POST" },
      worker.accessToken
    );
    expect(c2.status).toBe(200);
    expect((c2.json.data as { status: string }).status).toBe("COMPLETED");

    // Review: valid 201, duplicate 409
    const rev1 = await apiFetch(
      server.baseUrl,
      "/api/reviews",
      {
        method: "POST",
        body: JSON.stringify({ gigId, rating: 5, comment: "Great API test!" }),
      },
      worker.accessToken
    );
    expect(rev1.status).toBe(201);

    const revDup = await apiFetch(
      server.baseUrl,
      "/api/reviews",
      {
        method: "POST",
        body: JSON.stringify({ gigId, rating: 4, comment: "Dup" }),
      },
      worker.accessToken
    );
    expect(revDup.status).toBe(409);
  });

  it("enforces /api/safety block/unblock, chat block enforcement (403), and reports", async () => {
    const selfBlock = await apiFetch(
      server.baseUrl,
      "/api/safety/blocks",
      { method: "POST", body: JSON.stringify({ targetUserId: worker.id }) },
      worker.accessToken
    );
    expect(selfBlock.status).toBe(400);

    const blockRes = await apiFetch(
      server.baseUrl,
      "/api/safety/blocks",
      { method: "POST", body: JSON.stringify({ targetUserId: creator.id }) },
      worker.accessToken
    );
    expect([200, 201]).toContain(blockRes.status);

    // Sending message while blocked returns 403
    const blockedMsg = await apiFetch(
      server.baseUrl,
      `/api/conversations/${conversationId}/messages`,
      { method: "POST", body: JSON.stringify({ body: "Should be blocked" }) },
      creator.accessToken
    );
    expect(blockedMsg.status).toBe(403);

    const unblockRes = await apiFetch(
      server.baseUrl,
      `/api/safety/blocks/${creator.id}`,
      { method: "DELETE" },
      worker.accessToken
    );
    expect(unblockRes.status).toBe(200);

    const reportRes = await apiFetch(
      server.baseUrl,
      "/api/safety/reports",
      {
        method: "POST",
        body: JSON.stringify({
          reportedUserId: creator.id,
          gigId,
          reason: "OTHER",
          description: "API integration safety report test",
        }),
      },
      worker.accessToken
    );
    expect([200, 201]).toContain(reportRes.status);
  });

  it("enforces authRateLimiter (draft-8 headers and 429 after 60 requests)", async () => {
    const first = await fetch(`${server.baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${thirdParty.accessToken}` },
    });
    expect(first.status).toBe(200);
    expect(first.headers.get("ratelimit-policy")).toBeTruthy();

    let saw429 = false;
    for (let i = 0; i < 65; i++) {
      const r = await fetch(`${server.baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${thirdParty.accessToken}` },
      });
      if (r.status === 429) {
        saw429 = true;
        break;
      }
    }
    expect(saw429).toBe(true);
  });
});
