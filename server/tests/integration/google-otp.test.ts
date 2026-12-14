import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getSafeEnv,
  createAdminSupabase,
  createAnonSupabase,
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

describe("Google OAuth Email OTP Verification & RLS Isolation", () => {
  let server: ApiServerHandle;
  let admin: SupabaseClient;
  let anon: SupabaseClient;
  let sql: ReturnType<typeof createSqlClient>;
  let user: TestUserAccount;

  beforeAll(async () => {
    admin = createAdminSupabase(target);
    anon = createAnonSupabase(target);
    sql = createSqlClient(target);
    server = await startTestApiServer(5103);
    user = await provisionTestUser(target, admin, sql, "GoogleOtpTest");
  }, 45000);

  afterAll(async () => {
    if (admin && user?.id) {
      await cleanupTestUsers(admin, [user.id]);
    }
    if (sql) await sql.end();
    if (server) await server.stop();
  }, 30000);

  it("rejects unauthenticated requests to /api/auth/google-otp/* with 401", async () => {
    const s = await apiFetch(server.baseUrl, "/api/auth/google-otp/status");
    expect(s.status).toBe(401);

    const send = await apiFetch(server.baseUrl, "/api/auth/google-otp/send", {
      method: "POST",
      body: JSON.stringify({}),
    });
    expect(send.status).toBe(401);

    const ver = await apiFetch(server.baseUrl, "/api/auth/google-otp/verify", {
      method: "POST",
      body: JSON.stringify({ token: "123456" }),
    });
    expect(ver.status).toBe(401);
  });

  it("validates OTP token format and rejects invalid OTP codes without altering user identity", async () => {
    const badFormat = await apiFetch(
      server.baseUrl,
      "/api/auth/google-otp/verify",
      { method: "POST", body: JSON.stringify({ token: "12ab" }) },
      user.accessToken
    );
    expect(badFormat.status).toBe(400);

    const wrongOtp = await apiFetch(
      server.baseUrl,
      "/api/auth/google-otp/verify",
      { method: "POST", body: JSON.stringify({ token: "000000" }) },
      user.accessToken
    );
    expect(wrongOtp.status).toBe(400);
  });

  it("reports non-OAuth sessions as not requiring additional Google OTP", async () => {
    const statusRes = await apiFetch(
      server.baseUrl,
      "/api/auth/google-otp/status",
      {},
      user.accessToken
    );
    expect(statusRes.status).toBe(200);
    const data = statusRes.json.data as { required: boolean; verified: boolean };
    expect(data.required).toBe(false);
    expect(data.verified).toBe(true);
  });

  it("blocks anon and authenticated PostgREST access to oauth_email_verifications", async () => {
    const { data: anonData, error: anonErr } = await anon
      .from("oauth_email_verifications")
      .select("*")
      .limit(5);
    expect(anonErr !== null || (anonData ?? []).length === 0).toBe(true);

    const { data: authData, error: authErr } = await user.client
      .from("oauth_email_verifications")
      .select("*")
      .limit(5);
    expect(authErr !== null || (authData ?? []).length === 0).toBe(true);
  });
});
