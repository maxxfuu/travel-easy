import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core"
import { drizzle } from "drizzle-orm/node-postgres"
import { attachDatabasePool } from "@vercel/functions/db-connections"
import pg from "pg"
import { connection } from "./connection.js"
import * as schema from "./schema.js"

/** Postgres through any driver: `pg` when hosted, PGlite (Postgres inside Node) in development and tests. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0]

export function connect(url: string): Db {
  // Each serverless instance keeps a few connections; Supabase's pooler shares the real ones out.
  // It may run each transaction on a different one, so nothing here uses named prepared statements or `set`.
  const pool = new pg.Pool({ ...connection(url), max: 5, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 10_000 })
  // Vercel pauses an instance between requests, which would leave its idle connections open. This closes them first.
  attachDatabasePool(pool)
  pool.on("error", (e) => console.error("database:", e.message))
  return drizzle(pool, { schema }) as unknown as Db
}
