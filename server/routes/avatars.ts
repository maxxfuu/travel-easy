import { sql } from "drizzle-orm"
import { Hono } from "hono"
import { avatar } from "../db/schema.js"
import { notFound, type Env } from "../http.js"
import { pictureHeaders } from "./me.js"

export const avatars = new Hono<Env>()

/** Someone else's uploaded picture. Its address can't be guessed, and is only given to those who may see it: see `toPerson`. */
avatars.get("/:version", async (c) => {
  const version = c.req.param("version")
  const [picture] = /^[\da-f]{16}$/.test(version) ? await c.var.db.select().from(avatar).where(sql`left(${avatar.hash}, 16) = ${version}`).limit(1) : []
  if (!picture) throw notFound("picture")
  return c.body(new Uint8Array(picture.data), 200, { ...pictureHeaders(true, picture.hash), "Content-Type": picture.contentType })
})
