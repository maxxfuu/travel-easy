import { Hono } from "hono"
import { findFares } from "../fares.js"
import { ApiFailure, type Env } from "../http.js"
import { requireUser } from "../session.js"
import { dailyLimit, sharedLimit } from "../usage.js"
import { findStays } from "../stays.js"
import { findSitePhoto } from "../site-photo.js"
import { findYelpPhoto } from "../yelp.js"

/** Questions the planner can't ask other services itself. Only for people who are logged in, as they cost quota. */
export const lookups = new Hono<Env>()

/** Far more places than anyone looks at in a day. */
const photos = dailyLimit("photos", 1000, "That's a lot of photos for one day. Try again tomorrow.")
const NO_PHOTOS = "Photos aren't available right now."
const sitePhotos = sharedLimit("site-photos", 20_000, NO_PHOTOS)
/** Yelp allows our key only so many a day. */
const yelpPhotos = sharedLimit("yelp-photos", 3000, NO_PHOTOS)

const query = (url: string) => new URL(url).searchParams

for (const path of ["/fares", "/stays", "/site-photo", "/yelp-photo"]) {
  lookups.use(path, async (c, next) => {
    // A link on another website would arrive with the person's cookie.
    const site = c.req.header("Sec-Fetch-Site")
    if (site && site !== "same-origin") throw new ApiFailure("forbidden", "This request came from another site.")
    await next()
  })
  lookups.use(path, requireUser)
}

lookups.get("/fares", async (c) => c.json(await findFares(c.var.db, query(c.req.url), c.var.user.id)))
lookups.get("/stays", async (c) => {
  const found = await findStays(c.var.db, query(c.req.url), c.var.user.id)
  // Prices move, but not when someone goes back to an area a few minutes later.
  c.header("Cache-Control", "private, max-age=300")
  return c.json(found)
})
lookups.get("/yelp-photo", async (c) => {
  await photos(c.var.db, c.var.user.id)
  if (process.env.YELP_API_KEY) await yelpPhotos(c.var.db)
  return c.json(await findYelpPhoto(query(c.req.url)))
})
lookups.get("/site-photo", async (c) => {
  await photos(c.var.db, c.var.user.id)
  await sitePhotos(c.var.db)
  const found = await findSitePhoto(query(c.req.url).get("url") ?? "")
  // A site that didn't answer may do so next time.
  if (found.image) c.header("Cache-Control", "private, max-age=86400")
  return c.json(found)
})
