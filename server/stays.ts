import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"
import { GET } from "../api/stays.ts"

/** Serves /api/stays while Vite runs (dev and preview), the way Vercel does on the hosted site. */
async function handle(req: IncomingMessage, res: ServerResponse) {
  const site = req.headers["sec-fetch-site"]
  const answer = await GET(new Request(new URL(req.url ?? "/", "http://localhost"), { headers: site ? { "sec-fetch-site": String(site) } : {} }))
  res.writeHead(answer.status, Object.fromEntries(answer.headers))
  res.end(await answer.text())
}

export function staysProxy(): Plugin {
  const middleware = (req: IncomingMessage, res: ServerResponse) => void handle(req, res)
  return {
    name: "travel-easy:stays",
    configureServer: (server) => void server.middlewares.use("/api/stays", middleware),
    configurePreviewServer: (server) => void server.middlewares.use("/api/stays", middleware),
  }
}
