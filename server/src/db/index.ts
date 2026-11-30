import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

const connectionString = process.env.DATABASE_URL;

// Lazy or guarded initialization so the server can still boot and report clear config errors
const sqlClient = connectionString
  ? postgres(connectionString, {
      prepare: false, // Required for Supabase Transaction/Session pooler compatibility
    })
  : null;

export const db = sqlClient ? drizzle(sqlClient, { schema }) : null;

export function getDb() {
  if (!db) {
    throw new Error(
      "DATABASE_URL is not configured in server/.env. Cannot execute database queries."
    );
  }
  return db;
}
