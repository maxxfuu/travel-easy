import type { AskSky, FILE_TYPES } from "@shared/api"
import type { z } from "zod"
import { msg } from "./i18n"

/** Images and files on their way to Sky. */

export type SentFile = z.input<typeof AskSky>["files"] extends (infer F)[] | undefined ? F : never

/** What the file picker offers. */
export const ACCEPT = "image/*,application/pdf,text/*,.md,.csv,.json,.ics,.gpx,.kml"
const IMAGE_SIDE = 1280
const PDF_BYTES = 2_000_000
const TEXT_LENGTH = 100_000
const TEXT_NAMES = /\.(txt|md|csv|json|ics|gpx|kml)$/i

const base64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(",")[1] ?? "")
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
const sent = async (type: (typeof FILE_TYPES)[number], blob: Blob): Promise<SentFile> => ({ type, data: await base64(blob) })

/** Small enough to send quickly, and without what a camera notes in it, like where it was taken. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error(msg("This browser can't open that image. Try a JPEG or PNG."))
  })
  const scale = Math.min(1, IMAGE_SIDE / Math.max(image.width, image.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const ctx = canvas.getContext("2d")!
  // JPEG has no see-through parts.
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(msg("This browser can't open that image. Try a JPEG or PNG.")))), "image/jpeg", 0.8))
}

/** Gets a file ready to send. Its error says why it can't be. */
export async function readFile(file: File): Promise<SentFile> {
  if (file.type.startsWith("image/")) return sent("image/jpeg", await shrink(file))
  if (file.type === "application/pdf") {
    if (file.size > PDF_BYTES) throw new Error(msg("PDFs can be up to 2 MB."))
    return sent("application/pdf", file)
  }
  if (file.type.startsWith("text/") || file.type === "application/json" || TEXT_NAMES.test(file.name)) {
    const text = (await file.text()).slice(0, TEXT_LENGTH)
    if (!text.trim()) throw new Error(msg("That file is empty."))
    return sent("text/plain", new Blob([text]))
  }
  throw new Error(msg("Sky can read images, PDFs and text files."))
}
