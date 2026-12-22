/**
 * Brings the hosted database up to date: `npm run db:migrate`, and before each production build on Vercel.
 * Node runs this file as it is, so it can only import files that import nothing of ours.
 */
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import path from "node:path"
import pg from "pg"
import { connection, migrationUrl } from "./connection.ts"

const LOCK = 7_283_301 // Any fixed number: two builds at once take turns.

async function update(url: string) {
  const client = new pg.Client({ ...connection(url), connectionTimeoutMillis: 15_000 })
  try {
    await client.connect()
    await client.query("set lock_timeout = '60s'")
    await client.query("select pg_advisory_lock($1)", [LOCK])
    try {
      await migrate(drizzle(client), { migrationsFolder: path.join(import.meta.dirname, "migrations") })
    } finally {
      // Said out loud, because a pooler may keep the real connection open after this one closes.
      await client.query("select pg_advisory_unlock($1)", [LOCK]).catch(() => {})
    }
  } finally {
    await client.end().catch(() => {})
  }
}

let url: string | undefined
try {
  url = migrationUrl()
  if (url) {
    await update(url)
    console.log("The database is up to date.")
  } else console.log("No DATABASE_URL or POSTGRES_URL, so there's no database to update.")
} catch (e) {
  console.error("Couldn't update the database:", e instanceof Error ? e.message || (e as NodeJS.ErrnoException).code : e)
  if (url && /@db\.\w+\.supabase\.co[:/]/.test(url)) console.error("This is Supabase's direct address, which Vercel can't reach (IPv6). Use the session pooler's instead.")
  process.exitCode = 1
}
