/** Which address is used for what, and that nothing leaves this computer unencrypted. */
import { X509Certificate } from "node:crypto"
import { rootCertificates } from "node:tls"
import pg from "pg"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { appUrl, connection, migrationUrl } from "../server/db/connection.js"

const POOLER = "postgres://postgres.abc:secret@aws-1-us-east-1.pooler.supabase.com"
const NAMES = ["DATABASE_URL", "DATABASE_URL_UNPOOLED", "POSTGRES_URL", "POSTGRES_URL_NON_POOLING", "DATABASE_CA"]
beforeEach(() => NAMES.forEach((name) => vi.stubEnv(name, "")))
afterEach(() => void vi.unstubAllEnvs())
const set = (env: Record<string, string>) => Object.entries(env).forEach(([name, value]) => vi.stubEnv(name, value))
/** What `pg` makes of an address. */
const client = (url: string) => new pg.Client(connection(url)) as pg.Client & { ssl: false | { ca: string[]; rejectUnauthorized: boolean } }

describe("which address", () => {
  test("ours, or the ones Supabase's integration adds", () => {
    expect([appUrl(), migrationUrl()]).toEqual(["", undefined])
    set({ POSTGRES_URL: `${POOLER}:6543/postgres`, POSTGRES_URL_NON_POOLING: `${POOLER}:5432/postgres` })
    expect([appUrl(), migrationUrl()]).toEqual([`${POOLER}:6543/postgres`, `${POOLER}:5432/postgres`])
    // Ours may be another database, so the integration's isn't mixed in.
    set({ DATABASE_URL: "postgres://localhost/mine" })
    expect([appUrl(), migrationUrl()]).toEqual(["postgres://localhost/mine", "postgres://localhost/mine"])
    set({ DATABASE_URL_UNPOOLED: "postgres://localhost/unpooled" })
    expect(migrationUrl()).toBe("postgres://localhost/unpooled")
  })

  test.each(NAMES.slice(0, 4))("tables are never updated through port 6543, even from %s", (name) => {
    set({ [name]: `${POOLER}:6543/postgres?sslmode=require&supa=base-pooler.x` })
    expect(migrationUrl()).toBe(`${POOLER}:5432/postgres?sslmode=require&supa=base-pooler.x`)
  })

  test("a bad address is an error that doesn't repeat the password", () => {
    expect(() => connection("postgres://me:sec/ret@example.com:5432/x")).toThrow(/^The database address can't be read/)
    expect(() => connection("postgres://me:sec/ret@example.com:5432/x")).not.toThrow(/sec/)
  })
})

describe("encryption", () => {
  test.each(["", "?sslmode=require&supa=base-pooler.x", "?pgbouncer=true", "?sslmode=disable", "?sslmode=no-verify", "?ssl=0", "?ssl=false", "?uselibpqcompat=true&sslmode=require", "?sslrootcert=/none"])(
    "always checked away from this computer: %s",
    (query) => {
      const made = client(`${POOLER}:6543/postgres${query}`)
      expect(made).toMatchObject({ host: "aws-1-us-east-1.pooler.supabase.com", port: 6543, user: "postgres.abc", password: "secret", database: "postgres" })
      expect(made.ssl).toMatchObject({ rejectUnauthorized: true })
    },
  )

  test("not needed on this computer, unless asked for", () => {
    for (const url of ["postgres://localhost/x", "postgres://127.0.0.1:55432/x", "postgres://[::1]/x", "postgres:///x?host=/tmp"]) expect(client(url).ssl, url).toBe(false)
    expect(client("postgres://localhost/x?sslmode=require").ssl).toMatchObject({ rejectUnauthorized: true })
    // `host` in the query is the one that counts.
    expect(client("postgres://localhost/x?host=db.example.com").ssl).toMatchObject({ rejectUnauthorized: true })
  })

  test("Supabase's authority is trusted beside the usual ones, and one more if it's set", () => {
    set({ DATABASE_CA: "-----BEGIN\\nEND-----" })
    const { ca } = client(`${POOLER}/postgres`).ssl as { ca: string[] }
    expect(ca).toHaveLength(rootCertificates.length + 2)
    expect(ca.at(-1)).toBe("-----BEGIN\nEND-----")
    const cert = new X509Certificate(ca.at(-2)!)
    expect(cert.subject).toContain("CN=Supabase Root 2021 CA")
    expect(cert.fingerprint256).toBe("80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA")
  })
})
