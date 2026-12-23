import { Hono } from "hono"
import { findFares } from "../fares.js"
import { ApiFailure, type Env } from "../http.js"
import { requireUser } from "../session.js"
import { dailyLimit } from "../usage.js"
import { findSitePhoto } from "../site-photo.js"
import { findYelpPhoto } from "../yelp.js"

/** Questions the planner can't ask other services itself. Only for people who are logged in, as they cost quota. */
export const lookups = new Hono<Env>()

/** Far more places than anyone looks at in a day. Everyone shares what Yelp allows. */
const photos = dailyLimit("photos", 1000, "That's a lot of photos for one day. Try again tomorrow.")

const query = (url: string) => new URL(url).searchParams

for (const path of ["/fares", "/site-photo", "/yelp-photo"]) {
  lookups.use(path, async (c, next) => {
    // A link on another website would arrive with the person's cookie.
    const site = c.req.header("Sec-Fetch-Site")
    if (site && site !== "same-origin") throw new ApiFailure("forbidden", "This request came from another site.")
    await next()
  })
  lookups.use(path, requireUser)
}

lookups.get("/fares", async (c) => c.json(await findFares(c.var.db, query(c.req.url), c.var.user.id)))
lookups.get("/yelp-photo", async (c) => {
  await photos(c.var.db, c.var.user.id)
  return c.json(await findYelpPhoto(query(c.req.url)))
})
lookups.get("/site-photo", async (c) => {
  await photos(c.var.db, c.var.user.id)
  const found = await findSitePhoto(query(c.req.url).get("url") ?? "")
  // A site that didn't answer may do so next time.
  if (found.image) c.header("Cache-Control", "private, max-age=86400")
  return c.json(found)
})
