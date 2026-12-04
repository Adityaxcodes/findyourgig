import postgres from 'postgres';
import 'dotenv/config';

const sql = postgres(process.env.DATABASE_URL, { prepare: false });

try {
  const result = await sql`
    SELECT column_name, data_type, is_nullable, column_default 
    FROM information_schema.columns 
    WHERE table_name = 'gigs' AND table_schema = 'public' 
    ORDER BY ordinal_position
  `;
  console.log(JSON.stringify(result, null, 2));
  
  const constraints = await sql`
    SELECT conname, pg_get_constraintdef(oid) as definition
    FROM pg_constraint
    WHERE conrelid = 'public.gigs'::regclass
  `;
  console.log('\nConstraints:');
  console.log(JSON.stringify(constraints, null, 2));
  
  const indexes = await sql`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE tablename = 'gigs' AND schemaname = 'public'
  `;
  console.log('\nIndexes:');
  console.log(JSON.stringify(indexes, null, 2));
} catch (e) {
  console.error(e);
} finally {
  await sql.end();
}