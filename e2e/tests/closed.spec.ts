import { expect, test, type Browser } from "@playwright/test"
import { allowLocation, signInAs } from "./helpers"

const SHUT = "/place/10000000-0000-0000-0000-000000000022"

async function open(browser: Browser, who: "maya" | "priya", url: string) {
  const context = await browser.newContext()
  await allowLocation(context)
  await signInAs(context, who)
  const page = await context.newPage()
  await page.goto(url)
  return page
}

test("a place leaves search once two people say it has closed, and comes back if they change their mind", async ({ browser }) => {
  const maya = await open(browser, "maya", SHUT)
  const ask = maya.getByRole("group", { name: "Is it still open?" })
  await ask.getByRole("button", { name: "closed for good?" }).click()
  await ask.getByRole("button", { name: "yes, it’s closed" }).click()
  await expect(ask).toContainText("when one more person says so") // one person can't hide it from everyone

  const priya = await open(browser, "priya", SHUT)
  const second = priya.getByRole("group", { name: "Is it still open?" })
  await second.getByRole("button", { name: "closed for good?" }).click()
  await second.getByRole("button", { name: "yes, it’s closed" }).click()
  await expect(second).toContainText("off the map")
  await expect(priya.getByText("This café has closed for good.")).toBeVisible()

  const search = async (found: number) => {
    await priya.goto("/")
    await priya.getByRole("button", { name: "skip" }).click({ timeout: 8_000 }).catch(() => {}) // only the first visit has an opening
    const answered = priya.waitForResponse(r => r.url().includes("/places?") && r.url().includes("name=ilike"))
    await priya.getByLabel("search cafés or a city").fill("shut door")
    await answered
    await expect(priya.getByRole("button", { name: /search the map for/ })).toBeVisible()
    await expect(priya.getByRole("button", { name: /^Shut Door Espresso/ })).toHaveCount(found)
  }
  await search(0)

  await priya.goto(SHUT) // what you said is remembered, and can be taken back
  await second.getByRole("button", { name: "undo" }).click()
  await expect(second.getByRole("button", { name: "closed for good?" })).toBeVisible()
  await search(1)

  await maya.reload()
  await ask.getByRole("button", { name: "undo" }).click()
  await expect(ask.getByRole("button", { name: "closed for good?" })).toBeVisible()
})

test("someone trusted to check can take a place off the map in one go, and undo it", async ({ page, context }) => {
  await allowLocation(context)
  await signInAs(context, "jonah")
  await page.goto("/")
  await page.getByRole("button", { name: "skip" }).click()
  await page.getByLabel("search cafés or a city").fill("last call")
  await page.getByRole("button", { name: /^Last Call Coffee/ }).click()
  const card = page.getByRole("article", { name: "Last Call Coffee" })
  await card.getByRole("button", { name: "closed for good?" }).click()
  await card.getByRole("button", { name: "yes, it’s closed" }).click()
  await expect(page.getByText("Last Call Coffee is off the map.")).toBeVisible()
  await expect(card).toHaveCount(0)
  await page.getByRole("button", { name: "undo" }).click()
  await expect(card).toBeVisible()
})

test("reports can't be written except through the one function that counts them", async ({ page, context }) => {
  await signInAs(context, "maya")
  const api = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://localhost:54399"
  const cookie = (await context.cookies("http://localhost")).find(c => c.name === "sb-localhost-auth-token")!
  const token = JSON.parse(Buffer.from(cookie.value.replace("base64-", ""), "base64url").toString()).access_token as string
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }
  const place = SHUT.split("/").pop()!
  const vote = await page.request.post(`${api}/rest/v1/place_status_votes`, { headers, data: { place_id: place, user_id: "00000000-0000-0000-0000-000000000002", closed: true } })
  expect(vote.status()).toBe(403)
  const checker = await page.request.post(`${api}/rest/v1/place_checkers`, { headers, data: { user_id: "00000000-0000-0000-0000-000000000001" } })
  expect(checker.status()).toBe(403)
  const sync = await page.request.post(`${api}/rest/v1/rpc/sync_listed_closed`, { headers, data: { p_closed: ["osm_node_9022"], p_open: [] } })
  expect(sync.status()).toBe(403)
})
