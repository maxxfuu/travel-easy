/**
 * Makes the plans' prices at Stripe: `node server/stripe-prices.ts`, with STRIPE_SECRET_KEY set. Safe to run again.
 * Node runs this file as it is, so it can't import files of ours.
 */
const PLANS = [
  { plan: "plus", name: "SkyHop Plus", month: 3999, year: 39990 },
  { plan: "premium", name: "SkyHop Premium", month: 5999, year: 59990 },
] as const
/** Software as a service for personal use. Managed Payments only sells what has a tax code it knows. */
const TAX_CODE = "txcd_10103000"

type Price = { id: string; unit_amount: number; currency: string; tax_behavior: string; metadata: Record<string, string> }

async function ask<T>(method: "GET" | "POST", path: string, params: Record<string, string> = {}): Promise<T | null> {
  const fields = new URLSearchParams(params).toString()
  const res = await fetch(`https://api.stripe.com/v1${path}${method === "GET" && fields ? `?${fields}` : ""}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY?.trim()}`, "Stripe-Version": "2026-12-16.endive", ...(method === "POST" && { "Content-Type": "application/x-www-form-urlencoded" }) },
    body: method === "POST" ? fields : undefined,
  })
  if (res.status === 404) return null
  const answer = (await res.json()) as T & { error?: { message?: string } }
  if (!res.ok) throw new Error(`Stripe refused ${method} ${path}: ${answer.error?.message ?? res.status}`)
  return answer
}

if (!/^[sr]k_(test|live)_/.test(process.env.STRIPE_SECRET_KEY?.trim() ?? "")) throw new Error("Set STRIPE_SECRET_KEY first.")

for (const { plan, name, ...amounts } of PLANS) {
  const product = `skyhop-${plan}`
  if (!(await ask("GET", `/products/${product}`))) await ask("POST", "/products", { id: product, name, tax_code: TAX_CODE })
  for (const every of ["month", "year"] as const) {
    const key = `${plan}-${every}`
    const found = await ask<{ data: Price[] }>("GET", "/prices", { "lookup_keys[]": key, active: "true" })
    const now = found?.data[0]
    if (now?.unit_amount === amounts[every] && now.currency === "usd" && now.tax_behavior === "inclusive" && now.metadata.skyhop_plan === plan) {
      console.log(`${key}: already there`)
      continue
    }
    await ask("POST", "/prices", {
      product,
      currency: "usd",
      unit_amount: String(amounts[every]),
      "recurring[interval]": every,
      tax_behavior: "inclusive",
      lookup_key: key,
      // Takes the key from the old price, which goes on for whoever pays it.
      transfer_lookup_key: "true",
      "metadata[skyhop_plan]": plan,
    })
    console.log(`${key}: made`)
  }
}
