import { afterEach, describe, expect, it } from "vitest";
import { assertSafeTestTarget } from "../helpers/safeTestEnv.js";

describe("safeTestEnv preflight", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("fails closed when ALLOW_TEST_DATA_MUTATION is not true", () => {
    delete process.env.ALLOW_TEST_DATA_MUTATION;
    expect(() => assertSafeTestTarget(process.cwd())).toThrow(
      /ALLOW_TEST_DATA_MUTATION=true/
    );
  });

  it("fails closed when TEST_SUPABASE_PROJECT_REF is missing", () => {
    process.env.ALLOW_TEST_DATA_MUTATION = "true";
    process.env.SUPABASE_URL = "https://abc123.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "dummy";
    process.env.DATABASE_URL = "postgresql://postgres:pw@db.abc123.supabase.co:5432/postgres";
    delete process.env.TEST_SUPABASE_PROJECT_REF;

    expect(() => assertSafeTestTarget(process.cwd())).toThrow(
      /TEST_SUPABASE_PROJECT_REF/
    );
  });

  it("rejects mismatched SUPABASE_URL or denylisted production ref", () => {
    process.env.ALLOW_TEST_DATA_MUTATION = "true";
    process.env.SUPABASE_URL = "https://prodref.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "dummy";
    process.env.DATABASE_URL = "postgresql://postgres:pw@db.prodref.supabase.co:5432/postgres";
    process.env.TEST_SUPABASE_PROJECT_REF = "testref";

    expect(() => assertSafeTestTarget(process.cwd())).toThrow(/does not match/);

    process.env.TEST_SUPABASE_PROJECT_REF = "prodref";
    process.env.PROD_SUPABASE_PROJECT_REFS = "prodref";
    expect(() => assertSafeTestTarget(process.cwd())).toThrow(/PROD_SUPABASE_PROJECT_REFS/);
  });

  it("passes when target ref matches SUPABASE_URL and DATABASE_URL", () => {
    process.env.ALLOW_TEST_DATA_MUTATION = "true";
    process.env.SUPABASE_URL = "https://testref.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "dummy";
    process.env.SUPABASE_ANON_KEY = "dummy-anon";
    process.env.DATABASE_URL = "postgresql://postgres:pw@db.testref.supabase.co:5432/postgres";
    process.env.TEST_SUPABASE_PROJECT_REF = "testref";
    process.env.PROD_SUPABASE_PROJECT_REFS = "prodref";

    const target = assertSafeTestTarget(process.cwd());
    expect(target.projectRef).toBe("testref");
  });
});
