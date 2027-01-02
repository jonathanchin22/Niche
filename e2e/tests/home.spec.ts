import { expect, test, type BrowserContext, type Page } from "@playwright/test"
import { signInAs } from "./helpers"

// Around Sightglass; the fake server serves e2e/scripts/overpass-fixture.json for this area.
const HERE = { latitude: 37.7766, longitude: -122.4086, accuracy: 20 }
const shot = (name: string) => `screens/${name}.png`

async function allowLocation(context: BrowserContext) {
  await context.grantPermissions(["geolocation"])
  await context.setGeolocation(HERE)
}
const hello = (page: Page) => page.getByText(/cafés? near you$/)

test("home opens on the map, pulls back from you, and a café is two taps away", async ({ page, context }) => {
  await allowLocation(context)
  await signInAs(context, "maya")
  await page.goto("/")
  const map = page.getByRole("region", { name: "Map of cafés near you" })
  await expect(map).toBeVisible()
  await expect(page.getByRole("button", { name: "skip" })).toBeVisible()
  await expect(map.locator(".pm-bubble").first()).toBeVisible({ timeout: 15_000 })
  await page.screenshot({ path: shot("home-opening") })
  await expect(hello(page)).toBeVisible({ timeout: 20_000 })
  await page.screenshot({ path: shot("home-arrived") })

  await map.getByRole("button", { name: /^Sightglass, / }).click()
  const card = page.getByRole("article", { name: "Sightglass" })
  await expect(card).toContainText("“floral, like tea”") // the note on its best-scored cup
  await page.screenshot({ path: shot("home-card") })
  await card.getByRole("button", { name: "see the café" }).click()
  await expect(page.getByRole("heading", { name: "Sightglass" })).toBeVisible()

  // Back lands on the same map with the same café picked, without replaying the opening.
  await page.getByRole("button", { name: "Back" }).click()
  await expect(page.getByRole("article", { name: "Sightglass" })).toBeVisible()
  await expect(page.getByRole("button", { name: "skip" })).toHaveCount(0)
})

test("big chains are tucked away until you ask", async ({ page, context }) => {
  await allowLocation(context)
  await signInAs(context, "maya")
  await page.goto("/")
  await page.getByRole("button", { name: "skip" }).click()
  await expect(page.getByText(/big chains? tucked away/)).toBeVisible()
  await page.getByRole("button", { name: "list", exact: true }).click()
  const list = page.getByRole("region", { name: "cafés", exact: true })
  await expect(list.getByRole("button", { name: /Four Barrel Coffee/ })).toBeVisible()
  await expect(list.getByRole("button", { name: /Starbucks/ })).toHaveCount(0)
  await page.screenshot({ path: shot("home-list") })
  await page.getByRole("button", { name: "big chains", exact: true }).click()
  await expect(list.getByRole("button", { name: /Starbucks/ }).first()).toBeVisible()
})

test("search finds a café and shows it on the map", async ({ page, context }) => {
  await allowLocation(context)
  await signInAs(context, "maya")
  await page.goto("/")
  await page.getByRole("button", { name: "skip" }).click()
  await page.getByLabel("search coffee").fill("ritual")
  await page.getByRole("region", { name: "Search results" }).getByRole("button", { name: /^Ritual/ }).click()
  await expect(page.getByRole("article", { name: "Ritual" })).toBeVisible()
})

test("visitors can look around before joining, but people's words stay private", async ({ page, context }) => {
  await allowLocation(context)
  await page.goto("/")
  await expect(hello(page)).toBeVisible({ timeout: 30_000 })
  await page.screenshot({ path: shot("home-visitor") })
  await page.getByRole("button", { name: /^Sightglass, / }).click()
  const card = page.getByRole("article", { name: "Sightglass" })
  await expect(card).toContainText("sign in to read what people said")
  expect(await page.content()).not.toContain("floral, like tea")
  await card.getByRole("button", { name: "sign in to see more" }).click()
  await expect(page).toHaveURL(/\/auth\/login/)
})

test("keeping your location to yourself still gets you a map", async ({ page, context }) => {
  await signInAs(context, "maya")
  await page.goto("/")
  await expect(page.getByRole("heading", { name: /where’s the good coffee/ })).toBeVisible()
  await page.screenshot({ path: shot("home-ask") })
  await page.getByRole("button", { name: "look around Irvine instead" }).click()
  await expect(page.getByText(/around Irvine$/)).toBeVisible({ timeout: 30_000 })
})
