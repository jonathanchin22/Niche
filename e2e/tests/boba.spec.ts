import { expect, test } from "@playwright/test"
import { allowLocation, signInAs } from "./helpers"

test.use({ baseURL: `http://localhost:${process.env.E2E_BOBA_PORT ?? 3200}` })
const HOJICHA = "/review/40000000-0000-0000-0000-000000000011"

test("boba: open the map, save a shop, and find it on your list", async ({ page, context }) => {
  await allowLocation(context)
  await signInAs(context, "jonah")
  await page.goto("/")
  await page.getByRole("button", { name: "skip" }).click()
  await page.getByLabel("search shops or a city").fill("pearl street")
  await page.getByRole("region", { name: "Search results" }).getByRole("button", { name: /^Pearl Street Tea/ }).click()
  const card = page.getByRole("article", { name: "Pearl Street Tea" })
  await card.getByRole("button", { name: "want to try" }).click()
  await expect(card.getByRole("button", { name: "on your list" })).toBeVisible()
  await page.goto("/profile?tab=try")
  await expect(page.getByRole("list", { name: "Saved shops" })).toContainText("Pearl Street Tea")
})

test("boba: log a drink with sugar, ice and a topping", async ({ page, context }) => {
  await signInAs(context, "jonah")
  await page.goto("/log?place=30000000-0000-0000-0000-000000000001")
  await page.fill("#drink", "Brown sugar milk tea")
  await page.getByRole("button", { name: "loved it" }).click()
  await page.getByRole("button", { name: "50%" }).click()
  await page.getByRole("button", { name: "less ice" }).click()
  await page.getByRole("button", { name: "show common toppings" }).click() // this shop has a menu of its own
  await page.getByRole("button", { name: "pudding", exact: true }).click()
  await page.getByRole("button", { name: "log this boba" }).click()
  await expect(page.getByText("Your first sip. Here’s to many more.")).toBeVisible()
  await expect(page.getByLabel("Their order")).toContainText("50% sugar")
  await expect(page.getByLabel("Their order")).toContainText("pudding")
})

test("boba: cheers and a comment show at once and stay", async ({ page, context }) => {
  await signInAs(context, "maya")
  await page.goto(HOJICHA)
  await page.getByRole("button", { name: /^cheers/ }).click()
  await expect(page.getByRole("button", { name: /cheers · 1/ })).toHaveAttribute("aria-pressed", "true")
  const posted = page.waitForResponse(r => r.request().method() === "POST" && r.url().includes("review_comments"))
  await page.getByLabel("Add a comment").fill("need this")
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByText("need this")).toBeVisible()
  await posted
  await page.reload()
  await expect(page.getByText("need this")).toBeVisible()
  await expect(page.getByRole("button", { name: /cheers · 1/ })).toBeVisible()
})

test("boba: every page opens", async ({ page, context }) => {
  const problems: string[] = []
  page.on("pageerror", e => problems.push(e.message))
  await allowLocation(context)
  await signInAs(context, "maya")
  for (const [url, text] of [["/friends", "friends"], ["/explore", "explore"], ["/profile", "Maya"], ["/profile/edit", "edit profile"], ["/settings", "settings"], ["/place/30000000-0000-0000-0000-000000000001", "Pearl Street Tea"], ["/privacy", "privacy"]] as const) {
    await page.goto(url)
    await expect(page.getByRole("heading", { name: new RegExp(text, "i") }).first(), url).toBeVisible()
  }
  expect(problems).toEqual([])
})
