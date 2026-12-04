import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('DATABASE_URL is not set in server/.env');
  process.exit(1);
}

const sql = postgres(DATABASE_URL, { prepare: false });

async function run() {
  try {
    const migrationPath = path.resolve(process.cwd(), 'drizzle/0003_in_app_chat.sql');
    const migrationSql = fs.readFileSync(migrationPath, 'utf8');

    console.log('Applying 0003_in_app_chat.sql...');
    await sql.unsafe(migrationSql);

    console.log('\nVerifying tables...');
    const tables = await sql`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name IN ('conversations', 'messages')
      ORDER BY table_name
    `;
    console.log(JSON.stringify(tables, null, 2));

    console.log('\nVerifying RLS policies...');
    const policies = await sql`
      SELECT tablename, policyname, cmd, roles
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename IN ('conversations', 'messages')
      ORDER BY tablename, policyname
    `;
    console.log(JSON.stringify(policies, null, 2));

    console.log('\nVerifying supabase_realtime publication...');
    const pubTables = await sql`
      SELECT schemaname, tablename
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND tablename IN ('conversations', 'messages')
      ORDER BY tablename
    `;
    console.log(JSON.stringify(pubTables, null, 2));

    // Record migration idempotently if drizzle.__drizzle_migrations exists
    const migTable = await sql`
      SELECT to_regclass('drizzle.__drizzle_migrations') AS tbl
    `;
    if (migTable[0]?.tbl) {
      const existing = await sql`
        SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = '0003_in_app_chat' LIMIT 1
      `;
      if (existing.length === 0) {
        await sql`
          INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
          VALUES ('0003_in_app_chat', EXTRACT(EPOCH FROM NOW())::bigint)
        `;
        console.log('\nMigration recorded in drizzle.__drizzle_migrations!');
      } else {
        console.log('\nMigration already recorded in drizzle.__drizzle_migrations.');
      }
    }

    console.log('\nDone!');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

run();
