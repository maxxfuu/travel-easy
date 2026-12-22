/** Every /api address except /api/stays, as one Vercel function (vercel.json sends them here). In development server/dev.ts does this. */
import type { ApiError } from "../shared/api.js"
import { createApp } from "../server/app.js"
import { createAuth } from "../server/auth.js"
import { connect } from "../server/db/client.js"
import { appUrl } from "../server/db/connection.js"

let app: ReturnType<typeof createApp> | undefined

/** Made on the first request, then kept for as long as this instance runs. */
function start() {
  const url = appUrl()
  if (!url) throw new Error("DATABASE_URL or POSTGRES_URL is missing.")
  const db = connect(url)
  return createApp({ db, auth: createAuth(db, { production: true }) })
}

/** The request as the browser sent it, even if the address is the rewrite's (/api?__path=me). */
function original(request: Request) {
  const url = new URL(request.url)
  const path = url.searchParams.get("__path")
  if (path === null) return request
  url.searchParams.delete("__path")
  if (/^\/api(\/index)?\/?$/.test(url.pathname)) url.pathname = `/api/${path}`
  return new Request(url, request)
}

async function handle(request: Request): Promise<Response> {
  try {
    app ??= start()
  } catch (e) {
    console.error("api: can't start.", (e as Error).message)
    const answer: ApiError = { error: { code: "unavailable", message: "Accounts aren't available right now. Try again later." } }
    return Response.json(answer, { status: 503, headers: { "Cache-Control": "no-store" } })
  }
  return app.fetch(original(request))
}

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST, handle as PUT }
