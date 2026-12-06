import path from "node:path";
import dotenv from "dotenv";
import postgres from "postgres";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { assertSafeTestTarget, type SafeTestTarget } from "./safeTestEnv.js";

export interface TestUserAccount {
  id: string;
  email: string;
  password: string;
  name: string;
  accessToken: string;
  client: SupabaseClient;
}

export function getSafeEnv(): SafeTestTarget {
  const serverDir = path.resolve(__dirname, "..", "..");
  const clientEnvLocal = path.resolve(serverDir, "..", "client", ".env.local");
  dotenv.config({ path: clientEnvLocal, override: false });
  return assertSafeTestTarget(serverDir);
}

export function createAdminSupabase(target: SafeTestTarget): SupabaseClient {
  return createClient(target.supabaseUrl, target.supabaseServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function createAnonSupabase(target: SafeTestTarget): SupabaseClient {
  return createClient(target.supabaseUrl, target.supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function createAuthedSupabase(
  target: SafeTestTarget,
  accessToken: string
): SupabaseClient {
  return createClient(target.supabaseUrl, target.supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export function createSqlClient(target: SafeTestTarget) {
  return postgres(target.databaseUrl, { prepare: false, max: 3 });
}

export async function provisionTestUser(
  target: SafeTestTarget,
  admin: SupabaseClient,
  sql: ReturnType<typeof createSqlClient>,
  label: string
): Promise<TestUserAccount> {
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `qa-${label.toLowerCase()}-${unique}@findyourgig.test`;
  const password = `QaTest!${unique}#99`;
  const name = `QA ${label} ${unique}`;

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name },
  });
  if (createErr || !created.user) {
    throw new Error(`Failed to create auth user (${label}): ${createErr?.message}`);
  }

  const userId = created.user.id;

  await sql`
    INSERT INTO public.users (id, full_name, bio, location_name, latitude, longitude)
    VALUES (${userId}, ${name}, ${`${label} bio`}, 'Hyderabad, Telangana', 17.4483, 78.3915)
    ON CONFLICT (id) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      bio = EXCLUDED.bio,
      location_name = EXCLUDED.location_name,
      latitude = EXCLUDED.latitude,
      longitude = EXCLUDED.longitude
  `;

  const anon = createAnonSupabase(target);
  const { data: signInData, error: signInErr } =
    await anon.auth.signInWithPassword({ email, password });
  if (signInErr || !signInData.session) {
    throw new Error(`Failed to sign in (${label}): ${signInErr?.message}`);
  }

  const accessToken = signInData.session.access_token;
  return {
    id: userId,
    email,
    password,
    name,
    accessToken,
    client: createAuthedSupabase(target, accessToken),
  };
}

export async function cleanupTestUsers(
  admin: SupabaseClient,
  userIds: string[]
): Promise<void> {
  for (const id of userIds) {
    try {
      await admin.auth.admin.deleteUser(id);
    } catch {
      // Best-effort cleanup
    }
  }
}
