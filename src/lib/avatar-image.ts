import { msg } from "./i18n"

const SIZE = 256

/** A chosen photo, cropped to its middle square and shrunk, ready to upload. */
export async function avatarImage(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error(msg("That photo can't be opened. Try a JPEG or PNG."))
  })
  const side = Math.min(image.width, image.height)
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = SIZE
  const c = canvas.getContext("2d")!
  const draw = () => c.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE)
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.86))
  c.imageSmoothingQuality = "high"
  draw()
  let blob = await encode("image/webp")
  // Safari can't write WebP and quietly makes a PNG instead.
  if (blob?.type !== "image/webp") {
    // JPEG has no transparency; without this, see-through parts turn black.
    c.fillStyle = "#fff"
    c.fillRect(0, 0, SIZE, SIZE)
    draw()
    blob = await encode("image/jpeg")
  }
  image.close()
  if (!blob) throw new Error(msg("That photo can't be used. Try another one."))
  return blob
}
