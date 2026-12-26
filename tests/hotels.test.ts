/** Hotel prices from trivago, for Stay and for Sky. Nothing here leaves this computer. */
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"
import { findHotels, nightsBetween, type HotelSearch } from "../server/hotels.js"
import { SkyHotel } from "../shared/api.js"
import { usage } from "../server/db/schema.js"
import { browser, makeApp, refused, signUp, type Person, type TestApp } from "./helpers.js"

let t: TestApp
beforeAll(async () => {
  t = await makeApp()
})

const LINK = "https://www.trivago.com/deal/1"
const deal = (night: string, over: object = {}) => ({ advertiser: "Booking.com", price_per_night: night, price_per_stay: night, deal_url: LINK, price_attributes: [{ id: "freeWiFi" }], ...over })
const hotel = (name: string, over: object = {}) => ({
  accommodation_id: name, accommodation_name: name, hotel_rating: 4, country_city: "Osaka, Japan", review_rating: "8.5", review_count: "2,000", top_amenities: "Wi-Fi",
  latitude: 34.7, longitude: 135.5, main_image: "https://imgcy.trivago.com/1.jpg", deals: [deal("$100")], ...over,
})

type Asked = { url: string; init: RequestInit; args: Record<string, unknown> }
let asked: Asked[]
/** What trivago answers from now on. */
const answers = (make: (init: RequestInit) => Response | Promise<Response>) =>
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    asked.push({ url, init, args: JSON.parse(String(init.body)).params.arguments })
    return make(init)
  })
const structured = (structuredContent: object) => ({ jsonrpc: "2.0", id: 1, result: { structuredContent } })
const lists = (...accommodations: object[]) => answers(() => Response.json(structured({ accommodations })))

beforeEach(() => {
  asked = []
  vi.useFakeTimers({ now: new Date("2027-04-01T15:00:00Z"), toFake: ["Date"] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("GET /api/stays", () => {
  const PLACE = "lat=34.7&lng=135.5&in=2027-04-02&out=2027-04-04"
  let who: Person
  beforeEach(async () => {
    who = await signUp(t)
  })
  const get = (query: string, headers: Record<string, string> = {}) => who.send("GET", `/stays?${query}`, undefined, headers)

  test("needs an account, and asks nobody without one", async () => {
    lists()
    await refused(browser(t).get(`/stays?${PLACE}`), 401)
    expect(asked).toHaveLength(0)
  })

  test("neither one person nor everyone together can go on forever", async () => {
    lists()
    const period = "2027-04-01"
    await t.db.insert(usage).values({ key: `stays:${who.id}`, period, count: 499, userId: who.id })
    expect((await get(PLACE)).status).toBe(200)
    await refused(get(PLACE), 422)
    who = await signUp(t)
    await t.db.insert(usage).values({ key: "stays-everyone", period, count: 10_000 }).onConflictDoUpdate({ target: [usage.key, usage.period], set: { count: 10_000 } })
    await refused(get(PLACE), 422)
    await t.db.delete(usage)
    expect(asked).toHaveLength(1)
  })

  test("passes on every hotel with its deals", async () => {
    lists(hotel("A", { deals: [deal("$1,218", { price_per_stay: "$2,436" }), deal("$90", { deal_url: "https://evil.example/" }), deal("")] }), hotel("B", { hotel_rating: 0, review_rating: "", review_count: undefined, main_image: "http://x.example/1.jpg", deals: undefined }))
    const res = await get(PLACE)
    expect([res.status, res.headers.get("cache-control"), res.headers.get("content-type")]).toEqual([200, "private, max-age=300", "application/json"])
    expect(await res.text()).toBe(
      JSON.stringify({
        stays: [
          {
            id: "A", name: "A", address: "Osaka, Japan", lat: 34.7, lng: 135.5, stars: 4, rating: 8.5, reviews: 2000, photo: "https://imgcy.trivago.com/1.jpg", amenities: "Wi-Fi",
            deals: [{ site: "Booking.com", night: 1218, total: 2436, url: LINK, perks: ["freeWiFi"] }],
          },
          { id: "B", name: "B", address: "Osaka, Japan", lat: 34.7, lng: 135.5, amenities: "Wi-Fi", deals: [] },
        ],
      }),
    )
  })

  test("prices from trivago's own sites in other countries count too", async () => {
    const LINKS = ["https://www.trivago.es/x", "https://www.trivago.co.uk/x", "https://www.trivago.com.tw/x", "https://www.trivago.jp/x"]
    const FAKES = ["https://trivago.evil.example/x", "https://www.trivago.info/x", "https://nottrivago.es/x", "http://www.trivago.es/x"]
    lists(hotel("A", { review_rating: "8,5", review_count: "2.000", deals: [...LINKS, ...FAKES].map((deal_url) => deal("1.218 $", { deal_url })) }))
    const { stays } = (await (await get(`${PLACE}&country=ES&lang=es`)).json()) as { stays: { deals: { url: string; night: number }[] }[] }
    expect(stays[0]).toMatchObject({ rating: 8.5, reviews: 2000 })
    expect(stays[0]!.deals.map((d) => [d.url, d.night])).toEqual(LINKS.map((url) => [url, 1218]))
    expect(await findHotels({ lat: 34.7, lng: 135.5, checkIn: "2027-04-02", checkOut: "2027-04-04", adults: 2, rooms: 1, currency: "USD", country: "ES", language: "es" }, new AbortController().signal)).toMatchObject([{ night: 1218, url: LINKS[0] }])
  })

  test("asks trivago for what was chosen", async () => {
    lists()
    await get(`${PLACE}&adults=3&rooms=2&currency=JPY&country=TW&lang=zh&stars=4,5,9&with=pool,bar&rating=80&min=50&max=200`)
    await get(PLACE)
    expect(asked[0].url).toBe("https://mcp.trivago.com/mcp")
    const place = { latitude: 34.7, longitude: 135.5, arrival: "2027-04-02", departure: "2027-04-04" }
    expect(asked.map((a) => a.args)).toEqual([
      {
        ...place, adults: 3, rooms: 2, country: "TW", currency: "JPY", language: "ZH_HANS_CN", hotel_rating: { "4star": true, "5star": true }, review_rating: { rating80: true },
        filters: { pool: true }, price_range: { budgetType: "PRICE_PER_NIGHT", minPrice: 50, maxPrice: 200 },
      },
      { ...place, adults: 2, rooms: 1, country: "US", currency: "USD", language: "EN_US" },
    ])
  })

  test("reads an answer sent as an event, and none found", async () => {
    answers(() => new Response(`event: message\ndata: ${JSON.stringify(structured({ accommodations: [hotel("A")] }))}\n\n`))
    expect(await (await get(PLACE)).json()).toMatchObject({ stays: [{ name: "A" }] })
    answers(() => Response.json(structured({ error: "No accommodations found" })))
    expect(await (await get(PLACE)).json()).toEqual({ stays: [] })
  })

  test("refuses other sites and odd questions, and says when trivago fails", async () => {
    lists()
    expect((await get(PLACE, { "sec-fetch-site": "cross-site" })).status).toBe(403)
    for (const query of ["", "lat=91&lng=0&in=2027-04-02&out=2027-04-04", "lat=1&lng=1&in=2027-04-04&out=2027-04-02"]) expect((await get(query)).status).toBe(400)
    expect(asked).toEqual([])
    const logged = vi.spyOn(console, "error").mockImplementation(() => {})
    answers(() => new Response("", { status: 500 }))
    const failed = await get(PLACE)
    expect([failed.status, failed.headers.get("cache-control"), await failed.json()]).toEqual([503, "no-store", { error: { code: "unavailable", message: "Couldn't get prices." } }])
    expect(logged).toHaveBeenCalledWith("stays:", "trivago 500")
  })
})

describe("the dates of a stay", () => {
  test.each([
    ["2027-04-02", "2027-04-04", 2],
    ["2027-04-01", "2027-04-02", 1],
    ["2027-12-30", "2028-01-02", 3],
    ["2027-03-31", "2027-04-02", null],
    ["2027-04-04", "2027-04-04", null],
    ["2027-04-04", "2027-04-02", null],
    ["2028-02-28", "2028-02-30", null],
    ["2027-04-02", "2029-04-02", null],
    ["tomorrow", "2027-04-02", null],
    ["", "", null],
  ])("%s to %s: %s nights", (checkIn, checkOut, nights) => {
    expect(nightsBetween(checkIn, checkOut)).toBe(nights)
  })

  test("today counts everywhere, also where it's still the day before", () => {
    vi.setSystemTime(new Date("2027-04-02T08:00:00Z"))
    expect(nightsBetween("2027-04-01", "2027-04-03")).toBe(2)
    vi.setSystemTime(new Date("2027-04-02T13:00:00Z"))
    expect(nightsBetween("2027-04-01", "2027-04-03")).toBeNull()
  })
})

describe("hotels for Sky", () => {
  const SEARCH: HotelSearch = { lat: 34.7, lng: 135.5, checkIn: "2027-04-02", checkOut: "2027-04-04", adults: 2, rooms: 1, currency: "USD", country: "US", language: "en" }
  const find = (over: Partial<HotelSearch> = {}, signal = new AbortController().signal) => findHotels({ ...SEARCH, ...over }, signal)
  const names = async (over?: Partial<HotelSearch>) => (await find(over)).map((h) => h.name)

  test("gives each hotel at its cheapest price that can be used", async () => {
    lists(
      hotel("A", {
        deals: [
          deal("$120", { price_per_stay: "$240" }), deal("$1,099.50", { price_per_stay: "$2,199" }), deal("$95", { advertiser: "Agoda", price_per_stay: "$190" }),
          deal("$10", { deal_url: "https://trivago.com.evil.example/" }), deal("$11", { deal_url: "http://www.trivago.com/" }), deal("$12", { price_per_stay: "" }), deal(""),
        ],
      }),
    )
    const found = await find()
    expect(found).toEqual([
      {
        name: "A", address: "Osaka, Japan", lat: 34.7, lng: 135.5, stars: 4, rating: 8.5, night: 95, total: 190, nights: 2, currency: "USD", site: "Agoda", url: LINK,
        checkIn: "2027-04-02", checkOut: "2027-04-04", photo: "https://imgcy.trivago.com/1.jpg",
      },
    ])
    expect(SkyHotel.parse(found[0])).toEqual(found[0])
  })

  test.each([["¥12,500", 12_500], ["1.218 €", 1218], ["90,50 €", 90.5], ["1.218,50 €", 1218.5], ["US$1,218.5", 1218.5], ["Rp 1.250.000", 1_250_000], ["Rs. 900", 900]])("reads %s", async (written, night) => {
    lists(hotel("A", { deals: [deal(written)] }))
    expect((await find())[0]).toMatchObject({ night, total: night })
  })

  test("best value first: good reviews from many people, a fair price, close by", async () => {
    lists(
      hotel("dear", { deals: [deal("$500")] }),
      hotel("far", { latitude: 34.75 }),
      hotel("bad", { review_rating: "6.0" }),
      hotel("best"),
      hotel("few reviews", { review_rating: "9.8", review_count: "2" }),
    )
    expect(await names()).toEqual(["best", "few reviews", "dear", "bad", "far"])
  })

  test("at most 10, and never one that makes no sense", async () => {
    lists(...Array.from({ length: 14 }, (_, i) => hotel(`H${i}`)))
    expect(await names()).toHaveLength(10)
    lists(hotel(""), hotel("no deals", { deals: undefined }), hotel("nowhere", { latitude: null }), hotel("bare", { hotel_rating: 0, review_rating: "", main_image: "https://evil.example/1.jpg" }))
    const [bare, ...others] = await find()
    expect(others).toEqual([])
    expect([bare.name, bare.stars, bare.rating, bare.photo]).toEqual(["bare", undefined, undefined, undefined])
  })

  test("keeps to a price and a rating, also if trivago doesn't", async () => {
    lists(hotel("fine"), hotel("dear", { deals: [deal("$151")] }), hotel("bad", { review_rating: "8.1" }), hotel("unrated", { review_rating: "" }))
    expect(await names({ maxNight: 149.5, minRating: 8.3 })).toEqual(["fine"])
    expect(asked[0].args).toMatchObject({ review_rating: { rating80: true }, price_range: { budgetType: "PRICE_PER_NIGHT", maxPrice: 150 } })
  })

  test("asks for the guests, dates and money given", async () => {
    lists()
    expect(await find({ rooms: 3, currency: "TWD", country: "TW", language: "zh" })).toEqual([])
    expect(asked[0].args).toEqual({ latitude: 34.7, longitude: 135.5, arrival: "2027-04-02", departure: "2027-04-04", adults: 2, rooms: 2, country: "TW", currency: "TWD", language: "ZH_HANS_CN" })
  })

  test("doesn't ask about dates that are over, or more rooms than it can price", async () => {
    lists()
    await expect(find({ checkIn: "2027-03-01" })).rejects.toThrow("dates")
    await expect(find({ checkOut: "2027-04-02" })).rejects.toThrow("dates")
    await expect(find({ adults: 16, rooms: 7 })).rejects.toThrow("6 rooms")
    expect(asked).toEqual([])
  })

  test("what trivago says never gets into an error, as those are logged", async () => {
    answers(() => Response.json(structured({ error: "SECRET near 34.6,135.5" })))
    await expect(find()).rejects.toThrow(/^trivago refused the search$/)
    answers(() => new Response("SECRET page"))
    await expect(find()).rejects.toThrow(/^trivago's answer can't be read$/)
  })

  test("throws when trivago fails, and stops when the answer does or it takes too long", async () => {
    answers(() => new Response("", { status: 503 }))
    await expect(find()).rejects.toThrow("trivago 503")
    const never = (init: RequestInit) => new Promise<Response>((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason)))
    answers(never)
    const left = new AbortController()
    const stopped = expect(find({}, left.signal)).rejects.toThrow("They left")
    left.abort(new Error("They left"))
    await stopped
    const tooLong = new AbortController()
    const limit = vi.spyOn(AbortSignal, "timeout").mockReturnValue(tooLong.signal)
    const late = expect(find()).rejects.toThrow("Too long")
    tooLong.abort(new Error("Too long"))
    await late
    expect(limit.mock.calls[0][0]).toBeLessThanOrEqual(15_000)
  })
})
