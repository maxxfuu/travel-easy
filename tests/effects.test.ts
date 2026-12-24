import { readdir, readFile } from "node:fs/promises"
import { expect, test } from "vitest"

test("no effect gives back what scrolling returns", async () => {
  // Newer browsers return a promise from it. React takes that for a clean-up, and the whole page goes blank.
  const files = (await readdir("src", { recursive: true })).filter((f) => /\.tsx?$/.test(f))
  const wrong = []
  for (const file of files) if (/Effect\(\(\) => [^{\n]*\.?scroll(IntoView|To|By)?\(/.test(await readFile(`src/${file}`, "utf8"))) wrong.push(file)
  expect(files.length).toBeGreaterThan(50)
  expect(wrong).toEqual([])
})
