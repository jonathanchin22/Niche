import { expect, test } from "@playwright/test"
import { PRIYA_FLAT_WHITE, signInAs } from "./helpers"

/** A 2×1 photo, so cropping has something to do. */
const PHOTO = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mP8z8BQz0AEYAQAFgEB/7cZ9wAAAABJRU5ErkJggg==", "base64")

test("a shared link waits while you sign in, and mistakes are explained kindly", async ({ page }) => {
  await page.goto(`/review/${PRIYA_FLAT_WHITE}`)
  await expect(page).toHaveURL(`/auth/login?next=${encodeURIComponent(`/review/${PRIYA_FLAT_WHITE}`)}`)
  await page.getByRole("button", { name: "sign in" }).click()
  await page.getByLabel("Email").fill("maya@example.com")
  await page.getByLabel("Password", { exact: true }).fill("not-it-at-all")
  await page.locator("form").getByRole("button", { name: "sign in" }).click()
  await expect(page.locator("form").getByRole("alert")).toContainText("don’t match")

  await page.getByRole("button", { name: "forgot password?" }).click()
  await page.getByRole("button", { name: "email me a link" }).click()
  await expect(page.getByRole("status")).toContainText("check your email")
})

test("a reset link that has run out says so", async ({ page }) => {
  await page.goto("/auth/reset")
  await expect(page).toHaveURL(/link=expired/)
  await expect(page.getByRole("alert").filter({ hasText: "run out" })).toBeVisible()
})

test("a half-written cup is kept, logging it gets a small cheer, and deleting asks first", async ({ page, context }) => {
  await signInAs(context, "newbie")
  await page.goto("/log")
  await page.getByRole("button", { name: "log this cup" }).click()
  await expect(page.getByText("What did you drink?")).toBeVisible()
  await expect(page.locator("#drink")).toBeFocused() // taken to what's missing
  await page.fill("#drink", "Oat cortado")
  await page.getByRole("button", { name: "loved it" }).click()

  await page.goto("/friends")
  await page.goto("/log")
  await expect(page.getByText("picked up where you left off")).toBeVisible()
  await expect(page.locator("#drink")).toHaveValue("Oat cortado")
  await page.getByRole("button", { name: "at home" }).click()
  await page.getByRole("button", { name: "log this cup" }).click()
  await expect(page.getByText("Your first cup. Here’s to many more.")).toBeVisible()
  await expect(page).toHaveURL(/\/review\/[0-9a-f-]+$/) // so a refresh or a shared link doesn't cheer again

  await page.getByRole("button", { name: "delete this cup" }).click()
  const sheet = page.getByRole("dialog", { name: "delete this cup?" })
  await sheet.getByRole("button", { name: "keep it" }).click()
  await expect(sheet).toHaveCount(0)
  await page.getByRole("button", { name: "delete this cup" }).click()
  await page.keyboard.press("Escape")
  await expect(sheet).toHaveCount(0)
  await page.getByRole("button", { name: "delete this cup" }).click()
  await sheet.getByRole("button", { name: "delete it" }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await expect(page.getByText("no cups yet")).toBeVisible()
  await page.goto("/log")
  await expect(page.locator("#drink")).toHaveValue("") // sent, so not kept
})

test("edit your profile: a cropped photo goes to storage, not into the row", async ({ page, context }) => {
  await signInAs(context, "sam")
  await page.goto("/profile")
  await page.getByRole("link", { name: "edit profile" }).click()
  await page.getByLabel("your name").fill("Sam the Third")
  await page.getByLabel("about you").fill("espresso, no notes")
  await page.locator("input[type=file]").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: PHOTO })
  const sheet = page.getByRole("dialog", { name: "Place your photo" })
  await sheet.getByRole("slider").fill("2")
  await sheet.getByRole("button", { name: "use photo" }).click()
  await expect(sheet).toHaveCount(0)
  const saved = page.waitForRequest(r => r.method() === "PATCH" && r.url().includes("/profiles"))
  await page.getByRole("button", { name: "save", exact: true }).click()
  expect((await saved).postDataJSON().avatar_url).toMatch(/\/review-images\/brew\/[0-9a-f-]+\/avatar-\d+\.jpg$/)
  await expect(page).toHaveURL(/\/profile$/)
  await expect(page.getByRole("heading", { name: "Sam the Third" })).toBeVisible()
  await expect(page.getByText("espresso, no notes")).toBeVisible()
})

test("older photos are served on their own, cached, and never as scripts", async ({ page }) => {
  const ok = await page.request.get("/api/image/50000000-0000-0000-0000-000000000001")
  expect(ok.status()).toBe(200)
  expect(ok.headers()["content-type"]).toBe("image/png")
  expect(ok.headers()["cache-control"]).toContain("immutable")
  expect((await page.request.get("/api/image/50000000-0000-0000-0000-000000000002")).status()).toBe(404) // an SVG
  expect((await page.request.get("/api/image/nope")).status()).toBe(404)
})
