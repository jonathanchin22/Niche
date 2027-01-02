import { expect, test } from "@playwright/test"
import { allowLocation, signInAs } from "./helpers"

test("put a café on your list from the map, find it in your profile, and take it off from its page", async ({ page, context }) => {
  await allowLocation(context)
  await signInAs(context, "sam")
  await page.goto("/")
  await page.getByRole("button", { name: "skip" }).click()
  const filter = page.locator(".mh-chips").getByRole("button", { name: "want to try" })
  await filter.click()
  await expect(page.getByText("Nothing on your list yet.")).toBeVisible()
  await filter.click()

  await page.getByLabel("search cafés or a city").fill("mill coffee")
  await page.getByRole("button", { name: /^Mill Coffee/ }).click()
  const card = page.getByRole("article", { name: "Mill Coffee" })
  await card.getByRole("button", { name: "want to try" }).click()
  await expect(card.getByRole("button", { name: "on your list" })).toHaveAttribute("aria-busy", "false")

  // From a fresh start somewhere else, the filter still finds it.
  // Leave first: the map remembers where it is until you do.
  await page.goto("/privacy")
  await page.evaluate(() => sessionStorage.clear())
  await page.goto("/")
  await page.getByRole("button", { name: "skip" }).click()
  await filter.click()
  await expect(page.getByText("Nothing from your list in view.")).toBeVisible()

  await page.goto("/profile?tab=try")
  await page.getByRole("list", { name: "Saved cafés" }).getByRole("link", { name: /Mill Coffee/ }).click()
  await expect(page).toHaveURL(/\/place\//)
  await page.getByRole("button", { name: "on your list" }).click()
  await expect(page.getByRole("button", { name: "want to try" })).toHaveAttribute("aria-busy", "false")
  await page.goto("/profile?tab=try")
  await expect(page.getByText("nothing saved yet")).toBeVisible()
})
