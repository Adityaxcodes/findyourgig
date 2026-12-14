import { describe, expect, it } from "vitest";
import { decodeSupabaseJwtClaims } from "../../src/middleware/auth.js";

function makeFakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.signature`;
}

describe("decodeSupabaseJwtClaims", () => {
  it("extracts session_id and oauth amr method from Google OAuth JWT", () => {
    const token = makeFakeJwt({
      sub: "user-123",
      session_id: "sess-abc-999",
      amr: [{ method: "oauth", timestamp: 1797000000 }],
    });
    const claims = decodeSupabaseJwtClaims(token);
    expect(claims.sessionId).toBe("sess-abc-999");
    expect(claims.amrMethods).toContain("oauth");
  });

  it("extracts otp amr method without oauth for email OTP JWT", () => {
    const token = makeFakeJwt({
      sub: "user-456",
      session_id: "sess-email-1",
      amr: [{ method: "otp", timestamp: 1797000000 }],
    });
    const claims = decodeSupabaseJwtClaims(token);
    expect(claims.sessionId).toBe("sess-email-1");
    expect(claims.amrMethods).toEqual(["otp"]);
    expect(claims.amrMethods.includes("oauth")).toBe(false);
  });

  it("fails closed on malformed tokens", () => {
    expect(decodeSupabaseJwtClaims("")).toEqual({ sessionId: null, amrMethods: [] });
    expect(decodeSupabaseJwtClaims("not-a-jwt")).toEqual({ sessionId: null, amrMethods: [] });
    expect(decodeSupabaseJwtClaims("a.invalid-base64!.c")).toEqual({ sessionId: null, amrMethods: [] });
  });
});
