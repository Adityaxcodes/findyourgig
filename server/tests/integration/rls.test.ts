import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getSafeEnv,
  createAdminSupabase,
  createAnonSupabase,
  createAuthedSupabase,
  createSqlClient,
  provisionTestUser,
  cleanupTestUsers,
  type TestUserAccount,
} from "../helpers/integrationFixture.js";

const target = getSafeEnv();

describe("Phase 3: PostgreSQL, Supabase RLS & Realtime Security", () => {
  let admin: SupabaseClient;
  let anon: SupabaseClient;
  let sql: ReturnType<typeof createSqlClient>;
  let creator: TestUserAccount;
  let worker: TestUserAccount;
  let thirdParty: TestUserAccount;

  let openGigId: string;
  let closedGigId: string;
  let applicationId: string;
  let conversationId: string;
  let messageId: string;
  let reviewId: string;
  let blockId: string;
  let reportId: string;

  beforeAll(async () => {
    admin = createAdminSupabase(target);
    anon = createAnonSupabase(target);
    sql = createSqlClient(target);

    creator = await provisionTestUser(target, admin, sql, "RLSCreator");
    worker = await provisionTestUser(target, admin, sql, "RLSWorker");
    thirdParty = await provisionTestUser(target, admin, sql, "RLSThird");

    const today = new Date().toISOString().slice(0, 10);
    const expiresAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();

    const [openGig] = await sql`
      INSERT INTO public.gigs (
        creator_id, title, description, category, location_name,
        latitude, longitude, work_date, start_time, duration,
        duration_unit, payment_type, payment_amount, work_timezone,
        expires_at, status
      ) VALUES (
        ${creator.id}, 'RLS Open Gig', 'Open gig for RLS verification',
        'Delivery', 'Hyderabad, Telangana', 17.4483, 78.3915,
        ${today}, '10:00:00', 4, 'HOURS', 'FIXED', 500, 'Asia/Kolkata',
        ${expiresAt}, 'OPEN'
      )
      RETURNING id
    `;
    openGigId = openGig.id;

    const [closedGig] = await sql`
      INSERT INTO public.gigs (
        creator_id, title, description, category, location_name,
        latitude, longitude, work_date, start_time, duration,
        duration_unit, payment_type, payment_amount, work_timezone,
        expires_at, status
      ) VALUES (
        ${creator.id}, 'RLS Completed Gig', 'Completed gig for RLS verification',
        'Delivery', 'Hyderabad, Telangana', 17.4483, 78.3915,
        ${today}, '10:00:00', 4, 'HOURS', 'FIXED', 600, 'Asia/Kolkata',
        ${expiresAt}, 'COMPLETED'
      )
      RETURNING id
    `;
    closedGigId = closedGig.id;

    const [app] = await sql`
      INSERT INTO public.gig_applications (gig_id, worker_id, note, status)
      VALUES (${openGigId}, ${worker.id}, 'I can do this gig', 'PENDING')
      RETURNING id
    `;
    applicationId = app.id;

    const [conv] = await sql`
      INSERT INTO public.conversations (gig_id, creator_id, worker_id)
      VALUES (${openGigId}, ${creator.id}, ${worker.id})
      RETURNING id
    `;
    conversationId = conv.id;

    const [msg] = await sql`
      INSERT INTO public.messages (conversation_id, sender_id, body)
      VALUES (${conversationId}, ${worker.id}, 'Private RLS message')
      RETURNING id
    `;
    messageId = msg.id;

    const [rev] = await sql`
      INSERT INTO public.reviews (gig_id, reviewer_id, reviewee_id, rating, comment)
      VALUES (${closedGigId}, ${worker.id}, ${creator.id}, 5, 'Great RLS creator')
      RETURNING id
    `;
    reviewId = rev.id;

    const [blk] = await sql`
      INSERT INTO public.user_blocks (blocker_id, blocked_id)
      VALUES (${creator.id}, ${worker.id})
      RETURNING id
    `;
    blockId = blk.id;

    const [rep] = await sql`
      INSERT INTO public.user_reports (reporter_id, reported_user_id, gig_id, reason, description)
      VALUES (${worker.id}, ${creator.id}, ${openGigId}, 'OTHER', 'RLS test report')
      RETURNING id
    `;
    reportId = rep.id;
  }, 30000);

  afterAll(async () => {
    const ids = [creator?.id, worker?.id, thirdParty?.id].filter(Boolean);
    if (admin && ids.length > 0) {
      await cleanupTestUsers(admin, ids);
    }
    if (sql) {
      await sql.end();
    }
  }, 30000);

  it("blocks anon access across all 8 application tables", async () => {
    const tables = [
      "users",
      "gigs",
      "gig_applications",
      "conversations",
      "messages",
      "reviews",
      "user_blocks",
      "user_reports",
    ];
    for (const table of tables) {
      const { data, error } = await anon.from(table).select("*").limit(5);
      // Either permission denied error or 0 rows returned due to RLS
      expect(error !== null || (data ?? []).length === 0).toBe(true);
    }
  });

  it("blocks direct PostgREST access on users table (42501 / RLS)", async () => {
    const { data: own, error: ownErr } = await creator.client
      .from("users")
      .select("id")
      .eq("id", creator.id);
    expect(ownErr?.code).toBe("42501");
    expect(own).toBeNull();

    const { data: other, error: otherErr } = await creator.client
      .from("users")
      .select("id")
      .eq("id", worker.id);
    expect(otherErr?.code).toBe("42501");
    expect(other).toBeNull();

    const { data: updatedOther, error: updErr } = await thirdParty.client
      .from("users")
      .update({ bio: "Hacked bio" })
      .eq("id", creator.id)
      .select("id");
    expect(updErr).not.toBeNull();
    expect(updatedOther).toBeNull();
  });

  it("blocks direct PostgREST access on gigs table (42501 / RLS)", async () => {
    const { data: workerOpen, error: workerOpenErr } = await worker.client
      .from("gigs")
      .select("id")
      .eq("id", openGigId);
    expect(workerOpenErr?.code).toBe("42501");
    expect(workerOpen).toBeNull();

    const { data: workerUpdate, error: updErr } = await worker.client
      .from("gigs")
      .update({ title: "Hijacked" })
      .eq("id", openGigId)
      .select("id");
    expect(updErr).not.toBeNull();
    expect(workerUpdate).toBeNull();

    // ThirdParty cannot insert a gig spoofing creator_id
    const { error: spoofErr } = await thirdParty.client.from("gigs").insert({
      creator_id: creator.id,
      title: "Spoofed Gig",
      description: "Should fail",
      category: "Delivery",
      location_name: "Hyderabad",
      latitude: 17.4,
      longitude: 78.3,
      work_date: new Date().toISOString().slice(0, 10),
      start_time: "10:00:00",
      duration: 2,
      duration_unit: "HOURS",
      payment_amount: 100,
      payment_type: "FIXED",
      work_timezone: "Asia/Kolkata",
      expires_at: new Date(Date.now() + 86400000).toISOString(),
      status: "OPEN",
    });
    expect(spoofErr).not.toBeNull();
  });

  it("blocks direct PostgREST access on gig_applications (42501 on gigs) & direct writes", async () => {
    const { data: workerApps, error: workerAppsErr } = await worker.client
      .from("gig_applications")
      .select("id")
      .eq("id", applicationId);
    expect(workerAppsErr?.code).toBe("42501");
    expect(workerApps).toBeNull();

    // Creator & ThirdParty cannot read via PostgREST because gigs lacks GRANT SELECT TO authenticated
    const { data: creatorApps, error: creatorAppsErr } = await creator.client
      .from("gig_applications")
      .select("id")
      .eq("id", applicationId);
    expect(creatorAppsErr?.code).toBe("42501");
    expect(creatorApps).toBeNull();

    const { data: thirdApps, error: thirdAppsErr } = await thirdParty.client
      .from("gig_applications")
      .select("id")
      .eq("id", applicationId);
    expect(thirdAppsErr !== null || (thirdApps ?? []).length === 0).toBe(true);

    const { error: insertErr } = await thirdParty.client
      .from("gig_applications")
      .insert({
        gig_id: openGigId,
        worker_id: thirdParty.id,
        note: "Direct insert attempt",
      });
    expect(insertErr).not.toBeNull();
  });

  it("enforces conversations and messages participant-only access", async () => {
    const { data: creatorConv } = await creator.client
      .from("conversations")
      .select("id")
      .eq("id", conversationId);
    expect(creatorConv).toHaveLength(1);

    const { data: thirdConv } = await thirdParty.client
      .from("conversations")
      .select("id")
      .eq("id", conversationId);
    expect(thirdConv ?? []).toHaveLength(0);

    const { data: workerMsgs } = await worker.client
      .from("messages")
      .select("id")
      .eq("id", messageId);
    expect(workerMsgs).toHaveLength(1);

    const { data: thirdMsgs } = await thirdParty.client
      .from("messages")
      .select("id")
      .eq("id", messageId);
    expect(thirdMsgs ?? []).toHaveLength(0);

    const { error: directMsgErr } = await thirdParty.client.from("messages").insert({
      conversation_id: conversationId,
      sender_id: thirdParty.id,
      body: "Unauthorized direct insert",
    });
    expect(directMsgErr).not.toBeNull();
  });

  it("allows authenticated SELECT on reviews and blocks direct INSERT", async () => {
    const { data: thirdRev } = await thirdParty.client
      .from("reviews")
      .select("id")
      .eq("id", reviewId);
    expect(thirdRev).toHaveLength(1);

    const { error: insertErr } = await thirdParty.client.from("reviews").insert({
      gig_id: closedGigId,
      reviewer_id: thirdParty.id,
      reviewee_id: creator.id,
      rating: 1,
      comment: "Fake direct review",
    });
    expect(insertErr).not.toBeNull();
  });

  it("enforces user_blocks blocker-only SELECT and private user_reports isolation", async () => {
    // Blocker sees own block
    const { data: blockerRows } = await creator.client
      .from("user_blocks")
      .select("id")
      .eq("id", blockId);
    expect(blockerRows).toHaveLength(1);

    // Blocked user does NOT see who blocked them
    const { data: blockedRows } = await worker.client
      .from("user_blocks")
      .select("id")
      .eq("id", blockId);
    expect(blockedRows ?? []).toHaveLength(0);

    // Third party sees 0 blocks
    const { data: thirdRows } = await thirdParty.client
      .from("user_blocks")
      .select("id")
      .eq("id", blockId);
    expect(thirdRows ?? []).toHaveLength(0);

    // user_reports: private moderation table — nobody (even reporter) can SELECT or INSERT directly
    const { data: reporterReports } = await worker.client
      .from("user_reports")
      .select("id")
      .eq("id", reportId);
    expect(reporterReports ?? []).toHaveLength(0);

    const { error: reportInsertErr } = await worker.client
      .from("user_reports")
      .insert({
        reporter_id: worker.id,
        reported_user_id: thirdParty.id,
        reason: "SPAM",
      });
    expect(reportInsertErr).not.toBeNull();
  });

  it("prevents thirdParty from receiving Supabase Realtime events for private messages", async () => {
    const receivedByThirdParty: unknown[] = [];

    const rtClient = createAuthedSupabase(target, thirdParty.accessToken);
    await rtClient.realtime.setAuth(thirdParty.accessToken);

    const channel = rtClient
      .channel(`rls-leak-check-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          receivedByThirdParty.push(payload);
        }
      );

    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 3000);
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          clearTimeout(timer);
          resolve();
        }
      });
    });

    // Insert a private message into creator/worker conversation
    await sql`
      INSERT INTO public.messages (conversation_id, sender_id, body)
      VALUES (${conversationId}, ${creator.id}, 'Secret realtime payload')
    `;

    // Wait 2.5s to ensure no event leaks to thirdParty
    await new Promise((r) => setTimeout(r, 2500));
    await rtClient.removeChannel(channel);

    expect(receivedByThirdParty).toHaveLength(0);
  }, 15000);
});
