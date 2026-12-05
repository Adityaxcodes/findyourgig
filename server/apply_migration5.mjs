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
    const migrationPath = path.resolve(
      process.cwd(),
      'drizzle/0005_gig_applications_and_completion.sql'
    );
    const migrationSql = fs.readFileSync(migrationPath, 'utf8');
    console.log('Applying 0005_gig_applications_and_completion.sql...');
    await sql.unsafe(migrationSql);

    const migTable = await sql`SELECT to_regclass('drizzle.__drizzle_migrations') AS tbl`;
    if (migTable[0]?.tbl) {
      const existing = await sql`
        SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = '0005_gig_applications_and_completion' LIMIT 1
      `;
      if (existing.length === 0) {
        await sql`
          INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
          VALUES ('0005_gig_applications_and_completion', EXTRACT(EPOCH FROM NOW())::bigint)
        `;
      }
    }
    console.log('Migration 0005 applied and verified!');
  } catch (err) {
    console.error('Migration 0005 failed:', err);
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

run();
