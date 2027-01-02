import { expect, test, type Page } from "@playwright/test"
import { allowLocation, signInAs } from "./helpers"

const shot = (name: string) => `screens/${name}.png`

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
  // What the base map really drew (tiles come from the network, so this reports rather than fails).
  await page.waitForTimeout(2500)
  const png = (await map.screenshot()).toString("base64")
  console.log("map colours", await page.evaluate(async src => {
    const img = new Image()
    img.src = `data:image/png;base64,${src}`
    await img.decode()
    const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }).getContext("2d")!
    c.drawImage(img, 0, 0)
    const { data } = c.getImageData(0, 0, img.width, img.height)
    const n: Record<string, number> = {}
    for (let i = 0; i < data.length; i += 4) { const k = [data[i], data[i + 1], data[i + 2]].join(","); n[k] = (n[k] ?? 0) + 1 }
    return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k}:${((v * 400) / data.length).toFixed(1)}%`).join("  ")
  }, png))

  // Arrived zoomed well out: the rated café's name, score and rings are already there.
  await expect(map.locator(".pm-name-rated[data-side=below], .pm-name-rated[data-side=right], .pm-name-rated[data-side=left], .pm-name-rated[data-side=above]").filter({ hasText: "Sightglass" })).toBeVisible()
  await expect(map.locator(".pm-glow").first()).toBeAttached()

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

test("today's pick calls from off the map, flies you there, says why, then goes quiet", async ({ page, context }) => {
  await allowLocation(context)
  await signInAs(context, "ines")
  await page.goto("/")
  await page.getByRole("button", { name: "skip" }).click()
  const pointer = page.getByRole("button", { name: "for you Fog Lane Coffee, off the map. Go there" })
  await expect(page.locator(".mh-hello")).toBeVisible()
  await expect(pointer).toBeVisible({ timeout: 4000 }) // calling as you land, not after the welcome card has gone
  await expect(page.locator(".mh-hello")).toBeVisible()
  await page.screenshot({ path: shot("home-pick-edge") })
  await pointer.click()
  const card = page.getByRole("article", { name: "Fog Lane Coffee" })
  await expect(card).toContainText("you love hojicha, and someone here gave theirs 9.1")
  await page.screenshot({ path: shot("home-pick-card") })
  await expect(page.locator(".pm-calling")).toHaveCount(1) // still going when you get there
  await page.getByRole("button", { name: "not rated yet", exact: true }).click() // closes the card
  await page.getByRole("button", { name: "not rated yet", exact: true }).click()
  await expect(page.locator(".pm-calling")).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole("region", { name: "Map of cafés near you" })).toBeVisible()
  await page.waitForTimeout(2500)
  await expect(page.locator(".pm-calling")).toHaveCount(0)
})

test("big chains are tucked away until you ask", async ({ page, context }) => {
  await allowLocation(context)
  await signInAs(context, "maya")
  await page.goto("/")
  await page.getByRole("button", { name: "skip" }).click()
  await expect(page.locator(".mh-hello")).toContainText(/big chains? tucked away/)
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
  await page.getByLabel("search cafés or a city").fill("ritual")
  await page.getByRole("region", { name: "Search results" }).getByRole("button", { name: /^Ritual/ }).click()
  await expect(page.getByRole("article", { name: "Ritual" })).toBeVisible()
})

test("a city we have cafés in goes straight there, even when a café shares its name", async ({ page, context }) => {
  let lookups = 0
  await context.route(/nominatim\.openstreetmap\.org/, route => { lookups++; return route.abort() })
  await allowLocation(context)
  await signInAs(context, "maya")
  await page.goto("/")
  await page.getByRole("button", { name: "skip" }).click()
  const search = page.getByLabel("search cafés or a city")
  await search.fill("testville")
  await expect(page.getByRole("button", { name: /^Testville CA · 3 cafés/ })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Testville .*not rated yet/ })).toBeVisible() // the café called Testville
  await search.press("Enter")
  await expect(search).toHaveValue("")
  await page.getByRole("button", { name: "list", exact: true }).click()
  await expect(page.getByRole("heading", { name: /good in Testville/ })).toBeVisible()
  expect(lookups).toBe(0)
})

test("searching a city goes there, and asks which one when it isn't clear", async ({ page, context }) => {
  const hit = (id: number, name: string, lat: number, lon: number, state: string) => ({
    place_id: id, name, display_name: `${name}, ${state}`, lat: String(lat), lon: String(lon),
    boundingbox: [lat - 0.05, lat + 0.05, lon - 0.05, lon + 0.05].map(String), address: { city: name, state, country: "United States" },
  })
  let asked = 0
  await context.route(/nominatim\.openstreetmap\.org/, route => {
    const url = new URL(route.request().url())
    const areas = url.searchParams.get("layer") === "address"
    if (areas) asked++
    const body = !areas ? [] : url.searchParams.get("q") === "oakland"
      ? [hit(1, "Oakland", 37.8044, -122.2712, "California")]
      : [hit(2, "Springfield", 39.8, -89.65, "Illinois"), hit(3, "Springfield", 42.1, -72.59, "Massachusetts")]
    return route.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) })
  })
  await allowLocation(context)
  await signInAs(context, "maya")
  await page.goto("/")
  await page.getByRole("button", { name: "skip" }).click()
  const search = page.getByLabel("search cafés or a city")
  await search.fill("oakland")
  await expect(page.getByRole("button", { name: /search the map for “oakland”/ })).toBeVisible()
  expect(asked).toBe(0) // typing alone never asks the shared service for areas
  const loaded = page.waitForRequest(r => r.url().includes("/api/places/bbox") && Math.abs(Number(new URL(r.url()).searchParams.get("bounds")!.split(",")[0]) + 122.29) < 0.05)
  await search.press("Enter")
  await loaded
  expect(asked).toBe(1)
  await expect(search).toHaveValue("")
  await page.getByRole("button", { name: "list", exact: true }).click()
  await expect(page.getByRole("heading", { name: /good in Oakland/ })).toBeVisible()

  await search.fill("springfield")
  await page.getByRole("button", { name: /search the map for “springfield”/ }).click()
  await page.getByRole("button", { name: /Springfield Massachusetts/ }).click()
  await page.getByRole("button", { name: "list", exact: true }).click()
  await expect(page.getByRole("heading", { name: /good in Springfield/ })).toBeVisible()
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

test("the map colour you pick in settings is the one home uses", async ({ page, context }) => {
  await allowLocation(context)
  await signInAs(context, "maya")
  await page.goto("/settings")
  const picker = page.getByRole("group", { name: "Map colour", exact: true })
  const row = page.locator(".map-colour summary")
  await expect(row).toContainText("house blend")
  await expect(picker).toBeHidden() // folded away until you want it
  await row.click()
  await expect(picker.getByRole("button", { name: "house blend" })).toHaveAttribute("aria-pressed", "true")
  await picker.getByRole("button", { name: "blueberry" }).click()
  await expect(row).toContainText("blueberry")
  await row.click()
  await expect(picker).toBeHidden()
  await page.reload()
  await expect(row).toContainText("blueberry")
  await row.click()
  await picker.screenshot({ path: shot("map-colours") })

  await page.goto("/")
  const [r, , b] = await page.getByRole("region", { name: "Map of cafés near you" })
    .evaluate(el => getComputedStyle(el).backgroundColor.match(/\d+/g)!.map(Number))
  expect(b!).toBeGreaterThan(r!) // blue, not brown
})

test("keeping your location to yourself still gets you a map", async ({ page, context }) => {
  await signInAs(context, "maya")
  await page.goto("/")
  await expect(page.getByRole("heading", { name: /where’s the good coffee/ })).toBeVisible()
  await page.screenshot({ path: shot("home-ask") })
  await page.getByRole("button", { name: "look around Irvine instead" }).click()
  await expect(page.getByText(/around Irvine$/)).toBeVisible({ timeout: 30_000 })
})
