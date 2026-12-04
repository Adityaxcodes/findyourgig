import postgres from 'postgres';

const DATABASE_URL = 'postgresql://postgres:whyneedapass06@db.ltcugyzfxhedadktkuec.supabase.co:5432/postgres';
const sql = postgres(DATABASE_URL, { prepare: false });

async function run() {
  try {
    console.log('Dropping old status constraint...');
    await sql`ALTER TABLE "gigs" DROP CONSTRAINT IF EXISTS "gigs_status_valid"`;
    
    console.log('Adding new status constraint...');
    await sql`ALTER TABLE "gigs" ADD CONSTRAINT "gigs_status_valid" CHECK ("status" IN ('OPEN', 'CLOSED', 'EXPIRED', 'DELETED', 'IN_PROGRESS', 'REMOVED', 'COMPLETED'))`;
    
    console.log('Adding is_listed column...');
    await sql`ALTER TABLE "gigs" ADD COLUMN IF NOT EXISTS "is_listed" boolean NOT NULL DEFAULT true`;
    
    console.log('Adding completed_at column...');
    await sql`ALTER TABLE "gigs" ADD COLUMN IF NOT EXISTS "completed_at" timestamp with time zone`;
    
    console.log('Creating index...');
    await sql`CREATE INDEX IF NOT EXISTS "gigs_is_listed_status_idx" ON "gigs" ("is_listed", "status")`;
    
    console.log('\nVerifying columns...');
    const result = await sql`
      SELECT column_name, data_type, is_nullable, column_default 
      FROM information_schema.columns 
      WHERE table_name = 'gigs' AND table_schema = 'public' 
      ORDER BY ordinal_position
    `;
    console.log(JSON.stringify(result, null, 2));
    
    console.log('\nVerifying constraints...');
    const constraints = await sql`
      SELECT conname, pg_get_constraintdef(oid) as definition
      FROM pg_constraint
      WHERE conrelid = 'public.gigs'::regclass
    `;
    console.log(JSON.stringify(constraints, null, 2));
    
    console.log('\nVerifying indexes...');
    const indexes = await sql`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename = 'gigs' AND schemaname = 'public'
    `;
    console.log(JSON.stringify(indexes, null, 2));
    
    // Record the migration
    await sql`INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('0002_gig_lifecycle', EXTRACT(EPOCH FROM NOW())::bigint)`;
    console.log('\nMigration recorded!');
  } catch (e) {
    console.error(e);
  } finally {
    await sql.end();
  }
}

run();