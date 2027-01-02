import { expect, test } from "@playwright/test"
import { signInAs } from "./helpers"

const BOBA = `http://localhost:${process.env.E2E_BOBA_PORT ?? 3200}`
const PLENTEA = "30000000-0000-0000-0000-000000000002"

test("boba: saved too soon? sugar, ice, toppings, notes and the shop can all be fixed", async ({ page, context }) => {
  // Searching for the right shop finds the one we already have.
  await context.route(/nominatim\.openstreetmap\.org/, route => route.fulfill({
    contentType: "application/json", headers: { "access-control-allow-origin": "*" },
    body: JSON.stringify([{ osm_type: "node", osm_id: 7001, lat: "37.7800", lon: "-122.4100", name: "Pearl Street Tea", category: "amenity", type: "cafe", class: "amenity", display_name: "Pearl Street Tea, 10 Mint St, San Francisco", extratags: { cuisine: "bubble_tea" }, address: { house_number: "10", road: "Mint St", city: "San Francisco", state: "California", country_code: "us" } }]),
  }))
  await context.route(/overpass-api\.de/, route => route.abort())
  const counts = async () => {
    const { places } = await (await page.request.get(`${BOBA}/api/places/bbox?bounds=-122.43,37.76,-122.39,37.79`)).json() as { places: { name: string; review_count: number }[] }
    return Object.fromEntries(places.map(p => [p.name, p.review_count]))
  }
  await signInAs(context, "ines")
  const before = await counts()
  await page.goto(`${BOBA}/log?place=${PLENTEA}`)
  await page.fill("#drink", "Taro slush")
  await page.getByRole("button", { name: "loved it" }).click()
  await page.getByRole("button", { name: "log this boba" }).click()
  await expect(page.getByRole("heading", { name: "Taro slush" })).toBeVisible()
  expect(await counts()).toMatchObject({ Plentea: before["Plentea"]! + 1 })

  await page.getByRole("button", { name: "edit", exact: true }).click()
  const form = page.getByRole("form", { name: "Edit your review" })
  await form.getByRole("button", { name: "25%" }).click()
  await form.getByRole("button", { name: "less ice" }).click()
  await form.getByRole("button", { name: "pudding", exact: true }).click()
  await form.getByRole("button", { name: "creamy" }).click()
  await form.getByRole("button", { name: "Change where" }).click()
  await form.getByRole("button", { name: "save" }).click()
  await expect(form.getByRole("alert")).toContainText("Where was it?") // halfway through choosing
  await form.getByLabel("where").fill("pearl street")
  await form.getByRole("option", { name: /Pearl Street Tea/ }).click()
  await page.screenshot({ path: "screens/edit-all.png", fullPage: true })
  await form.getByRole("button", { name: "save" }).click()
  await expect(form).toHaveCount(0)
  await page.reload()
  const order = page.getByLabel("Their order")
  for (const chip of ["25% sugar", "less ice", "pudding"]) await expect(order).toContainText(chip)
  await expect(page.getByText("creamy", { exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: /^Pearl Street Tea/ })).toBeVisible()
  // Both shops' numbers follow the drink.
  expect(await counts()).toMatchObject({ Plentea: before["Plentea"]!, "Pearl Street Tea": before["Pearl Street Tea"]! + 1 })

  // And it can be taken off again.
  await page.getByRole("button", { name: "edit", exact: true }).click()
  await expect(form.getByRole("button", { name: "25%" })).toHaveAttribute("aria-pressed", "true")
  await form.getByRole("button", { name: "25%" }).click()
  await form.getByRole("button", { name: "pudding", exact: true }).click()
  await form.getByRole("button", { name: "save" }).click()
  await expect(form).toHaveCount(0)
  await page.reload()
  await expect(order).toContainText("less ice")
  await expect(order).not.toContainText("25% sugar")
  await expect(order).not.toContainText("pudding")
})

test("brew: tasting notes can be added later, and where stays put unless you change it", async ({ page, context }) => {
  await signInAs(context, "sam")
  await page.goto("/review/20000000-0000-0000-0000-000000000021")
  await page.getByRole("button", { name: "edit", exact: true }).click()
  const form = page.getByRole("form", { name: "Edit your review" })
  await form.getByRole("button", { name: "silky" }).click()
  await form.getByRole("button", { name: "Change where" }).click()
  await form.getByRole("button", { name: "keep Blue Bottle" }).click()
  await form.getByRole("button", { name: "save" }).click()
  await expect(form).toHaveCount(0)
  await page.reload()
  await expect(page.getByText("silky", { exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: /^Blue Bottle/ })).toBeVisible()
})
