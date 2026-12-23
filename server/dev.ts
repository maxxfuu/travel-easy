import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import type { IncomingMessage, ServerResponse } from "node:http"
import path from "node:path"
import { Readable } from "node:stream"
import type { ReadableStream } from "node:stream/web"
import { pipeline } from "node:stream/promises"
import { loadEnv, runnerImport, type Plugin } from "vite"
import type { Db } from "./db/client.ts"

type App = { fetch: (request: Request) => Response | Promise<Response> }
type Load = <T>(file: string) => Promise<T>

/** Vite starts its plugins again when a config or .env file changes, but the database must stay the same one. */
const open: Map<string, Promise<Db>> = ((globalThis as Record<symbol, unknown>)[Symbol.for("skyhop:databases")] ??= new Map()) as never

/** Settings that came from .env files, so that an edited one replaces them. */
const fromFiles: Set<string> = ((globalThis as Record<symbol, unknown>)[Symbol.for("skyhop:env")] ??= new Set()) as never

/** Gives the server its own settings from .env files. What's already in the environment wins. */
function readEnv(mode: string, dir: string) {
  for (const name of fromFiles) delete process.env[name]
  fromFiles.clear()
  const env = loadEnv(mode, dir, ["DATABASE_URL", "BETTER_AUTH_", "GOOGLE_CLIENT_", "APPLE_", "RESEND_", "EMAIL_FROM", "NAVITIME_", "YELP_", "GEMINI_", "MONID_", "STRIPE_", "SKYHOP_"])
  for (const [name, value] of Object.entries(env)) {
    if (process.env[name] !== undefined) continue
    process.env[name] = value
    fromFiles.add(name)
  }
}

/** Two processes writing to the same files would damage them. */
function claim(dir: string) {
  const file = path.join(dir, "owner.pid")
  mkdirSync(dir, { recursive: true })
  for (;;) {
    try {
      writeFileSync(file, String(process.pid), { flag: "wx" })
      process.once("exit", () => rmSync(file, { force: true }))
      return
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e
    }
    const owner = Number(readFileSync(file, "utf8"))
    if (owner > 0 && owner !== process.pid && isRunning(owner))
      throw new Error(`${dir} is in use by another dev server (process ${owner}). Stop it, or set SKYHOP_DATA_DIR to another folder.`)
    // Left behind by a server that crashed.
    rmSync(file, { force: true })
  }
}

function isRunning(pid: number) {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM"
  }
}

/** Postgres inside Node, kept in `dir` and brought up to date. */
async function local(dir: string, load: Load): Promise<Db> {
  claim(dir)
  const [{ PGlite }, { drizzle }, { migrate }, schema] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
    load<typeof import("./db/schema.ts")>("server/db/schema.ts"),
  ])
  const db = drizzle(new PGlite(path.join(dir, "postgres")), { schema })
  await migrate(db, { migrationsFolder: path.join(import.meta.dirname, "db/migrations") })
  return db as unknown as Db
}

async function hosted(url: string, load: Load): Promise<Db> {
  const { connect } = await load<typeof import("./db/client.ts")>("server/db/client.ts")
  return connect(url)
}

function database(root: string, load: Load): Promise<Db> {
  // Not POSTGRES_URL: `vercel env pull` writes the real site's into .env.local, and trying things out here must never change it.
  const url = process.env.DATABASE_URL
  const dir = path.resolve(root, process.env.SKYHOP_DATA_DIR || ".data")
  const key = url || dir
  let db = open.get(key)
  if (!db) {
    db = url ? hosted(url, load) : local(dir, load)
    open.set(key, db)
    // Try again on the next request.
    db.catch(() => open.delete(key))
  }
  return db
}

function toRequest(req: IncomingMessage) {
  const headers = new Headers()
  for (let i = 0; i < req.rawHeaders.length; i += 2) if (!req.rawHeaders[i].startsWith(":")) headers.append(req.rawHeaders[i], req.rawHeaders[i + 1])
  const hasBody = req.method !== "GET" && req.method !== "HEAD"
  return new Request(new URL((req as { originalUrl?: string }).originalUrl ?? req.url ?? "/", `http://${req.headers.host ?? "localhost"}`), {
    method: req.method,
    headers,
    ...(hasBody && { body: Readable.toWeb(req), duplex: "half" }),
  } as RequestInit)
}

async function respond(res: ServerResponse, answer: Response) {
  res.statusCode = answer.status
  for (const [name, value] of answer.headers) if (name !== "set-cookie") res.setHeader(name, value)
  const cookies = answer.headers.getSetCookie()
  if (cookies.length > 0) res.setHeader("Set-Cookie", cookies)
  if (answer.body) await pipeline(Readable.fromWeb(answer.body as ReadableStream), res)
  else res.end()
}

/** Serves /api while Vite runs (dev and preview), the way api/index.ts does on the hosted site. */
export function apiServer(): Plugin {
  let root = process.cwd()

  function middleware(load: Load) {
    let made: { from: unknown[]; app: App } | undefined
    /** Nothing loads until the first request. In dev, editing a server file gives a new module, and so a new app. */
    async function current(): Promise<App> {
      const [{ createApp }, { createAuth }] = await Promise.all([
        load<typeof import("./app.ts")>("server/app.ts"),
        load<typeof import("./auth.ts")>("server/auth.ts"),
      ])
      if (made?.from[0] !== createApp || made.from[1] !== createAuth) {
        const db = await database(root, load)
        made = { from: [createApp, createAuth], app: createApp({ db, auth: createAuth(db, { production: false }) }) }
      }
      return made.app
    }
    return async (req: IncomingMessage, res: ServerResponse) => {
      try {
        const app = await current().catch((e: Error) => {
          console.error("api:", e)
          return null
        })
        const unavailable = { error: { code: "unavailable", message: "The local server couldn't start. The terminal says why." } }
        await respond(res, app ? await app.fetch(toRequest(req)) : Response.json(unavailable, { status: 503 }))
      } catch (e) {
        // Usually the browser left before the answer was finished.
        if (!res.destroyed) console.error("api:", e)
        res.destroy()
      }
    }
  }

  return {
    name: "skyhop:api",
    // The local database changes all the time, and none of it is part of the site.
    config: () => ({ server: { watch: { ignored: ["**/.data/**"] } } }),
    configResolved(config) {
      root = config.root
      if (config.envDir !== false) readEnv(config.mode, config.envDir)
    },
    configureServer(server) {
      server.middlewares.use("/api", middleware(<T>(file: string) => server.ssrLoadModule(`/${file}`) as Promise<T>))
    },
    configurePreviewServer(server) {
      const loaded = new Map<string, Promise<unknown>>()
      const load = <T>(file: string) => {
        const module = loaded.get(file) ?? runnerImport<T>(path.join(root, file)).then((r) => r.module)
        loaded.set(file, module)
        return module as Promise<T>
      }
      server.middlewares.use("/api", middleware(load))
    },
  }
}
