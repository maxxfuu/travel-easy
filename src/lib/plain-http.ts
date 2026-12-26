/**
 * Browsers only have crypto.randomUUID on https and localhost. A phone trying a dev server at the computer's own
 * address (http://192.168…) is neither, and the planner would stop at its first id. The live site never gets here.
 */
if (!("randomUUID" in crypto)) {
  const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  Object.defineProperty(crypto, "randomUUID", {
    value: () => {
      const b = (crypto as Crypto).getRandomValues(new Uint8Array(16))
      // What makes it a version 4 id.
      b[6] = (b[6] & 0x0f) | 0x40
      b[8] = (b[8] & 0x3f) | 0x80
      return [hex(b.subarray(0, 4)), hex(b.subarray(4, 6)), hex(b.subarray(6, 8)), hex(b.subarray(8, 10)), hex(b.subarray(10))].join("-")
    },
  })
}

export {}
