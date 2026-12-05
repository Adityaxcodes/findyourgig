import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) process.exit(1);

const sql = postgres(DATABASE_URL, { prepare: false });

async function run() {
  try {
    const migrationSql = fs.readFileSync(
      path.resolve(process.cwd(), 'drizzle/0008_safety_blocks_reports.sql'),
      'utf8'
    );
    await sql.unsafe(migrationSql);
    const migTable = await sql`SELECT to_regclass('drizzle.__drizzle_migrations') AS tbl`;
    if (migTable[0]?.tbl) {
      const existing = await sql`
        SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = '0008_safety_blocks_reports' LIMIT 1
      `;
      if (existing.length === 0) {
        await sql`
          INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
          VALUES ('0008_safety_blocks_reports', EXTRACT(EPOCH FROM NOW())::bigint)
        `;
      }
    }
    console.log('Migration 0008 applied!');
  } catch (err) {
    console.error('Migration 0008 failed:', err);
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

run();
