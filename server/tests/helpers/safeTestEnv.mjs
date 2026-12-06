import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

export function assertSafeTestTarget(serverDir) {
  dotenv.config({ path: path.resolve(serverDir, '.env.test'), override: false });
  dotenv.config({ path: path.resolve(serverDir, '.env'), override: false });

  if (process.env.ALLOW_TEST_DATA_MUTATION !== 'true') {
    throw new Error(
      'Safety stop: ALLOW_TEST_DATA_MUTATION=true is required before running data-mutating tests.'
    );
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const databaseUrl = process.env.DATABASE_URL;
  const expectedRef = process.env.TEST_SUPABASE_PROJECT_REF;

  if (!supabaseUrl || !supabaseServiceRoleKey || !databaseUrl) {
    throw new Error(
      'Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or DATABASE_URL in test environment.'
    );
  }

  if (!expectedRef || !expectedRef.trim()) {
    throw new Error(
      'Safety stop: TEST_SUPABASE_PROJECT_REF must be explicitly set to verify the non-production target.'
    );
  }

  const prodDenylist = (process.env.PROD_SUPABASE_PROJECT_REFS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const actualAuthRef = new URL(supabaseUrl).hostname.split('.')[0];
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

  let supabaseAnonKey =
    process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseAnonKey) {
    const clientEnvPath = path.resolve(serverDir, '../client/.env.local');
    if (fs.existsSync(clientEnvPath)) {
      const content = fs.readFileSync(clientEnvPath, 'utf8');
      const match = content.match(/^NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=(.+)$/m);
      if (match) supabaseAnonKey = match[1].trim().replace(/^["']|["']$/g, '');
    }
  }

  if (!supabaseAnonKey) {
    throw new Error(
      'Missing SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.'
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
