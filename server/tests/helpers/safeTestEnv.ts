import dotenv from "dotenv";
import path from "node:path";

export interface SafeTestTarget {
  projectRef: string;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  supabaseAnonKey: string;
  databaseUrl: string;
}

/**
 * Fail-closed preflight for any test that mutates Supabase Auth, Storage, or PostgreSQL.
 * Requires:
 *  - ALLOW_TEST_DATA_MUTATION=true
 *  - TEST_SUPABASE_PROJECT_REF matching the hostname ref of SUPABASE_URL and DATABASE_URL
 *  - Project ref not present in PROD_SUPABASE_PROJECT_REFS (comma-separated denylist)
 * Never prints secret values.
 */
export function assertSafeTestTarget(serverDir: string): SafeTestTarget {
  dotenv.config({ path: path.resolve(serverDir, ".env.test"), override: false });
  dotenv.config({ path: path.resolve(serverDir, ".env"), override: false });

  if (process.env.ALLOW_TEST_DATA_MUTATION !== "true") {
    throw new Error(
      "Safety stop: ALLOW_TEST_DATA_MUTATION=true is required before running data-mutating tests."
    );
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const databaseUrl = process.env.DATABASE_URL;
  const expectedRef = process.env.TEST_SUPABASE_PROJECT_REF;

  if (!supabaseUrl || !supabaseServiceRoleKey || !databaseUrl) {
    throw new Error(
      "Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or DATABASE_URL in test environment."
    );
  }

  if (!expectedRef || !expectedRef.trim()) {
    throw new Error(
      "Safety stop: TEST_SUPABASE_PROJECT_REF must be explicitly set to verify the non-production target."
    );
  }

  const prodDenylist = (process.env.PROD_SUPABASE_PROJECT_REFS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const actualAuthRef = new URL(supabaseUrl).hostname.split(".")[0];
  if (!actualAuthRef || actualAuthRef !== expectedRef.trim()) {
    throw new Error(
      `Safety stop: SUPABASE_URL project ref (${actualAuthRef}) does not match TEST_SUPABASE_PROJECT_REF (${expectedRef}).`
    );
  }

  if (prodDenylist.includes(actualAuthRef)) {
    throw new Error(
      `Safety stop: project ref (${actualAuthRef}) is listed in PROD_SUPABASE_PROJECT_REFS.`
    );
  }

  const dbHost = new URL(databaseUrl).hostname;
  if (!dbHost.includes(actualAuthRef)) {
    throw new Error(
      `Safety stop: DATABASE_URL host does not match verified project ref (${actualAuthRef}).`
    );
  }

  const supabaseAnonKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    "";

  if (!supabaseAnonKey) {
    throw new Error(
      "Missing SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in test environment."
    );
  }

  return {
    projectRef: actualAuthRef,
    supabaseUrl,
    supabaseServiceRoleKey,
    supabaseAnonKey,
    databaseUrl,
  };
}
