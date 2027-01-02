import { expect, test } from "@playwright/test"
import { signInAs } from "./helpers"

const BOBA = `http://localhost:${process.env.E2E_BOBA_PORT ?? 3200}`

test("following on your profile opens who you follow, and a slip is one tap to undo", async ({ page, context }) => {
  await signInAs(context, "maya")
  await page.goto("/profile")
  await page.getByRole("list", { name: "Stats" }).getByRole("link", { name: /following/ }).click()
  await expect(page).toHaveURL("/friends/following")
  const list = page.getByRole("list", { name: "following" })
  await page.screenshot({ path: "screens/following.png" })
  await expect(list.getByRole("listitem")).toContainText(["priya", "sam"])
  const sam = list.getByRole("listitem").filter({ hasText: "sam" })
  const saved = () => page.waitForResponse(r => r.request().method() === "POST")
  let done = saved()
  await sam.getByRole("button", { name: "following" }).click()
  await done
  await expect(sam.getByRole("button", { name: "follow", exact: true })).toBeEnabled()
  done = saved()
  await sam.getByRole("button", { name: "follow", exact: true }).click()
  await done
  await page.reload()
  await expect(sam.getByRole("button", { name: "following" })).toBeVisible()
  await sam.getByRole("link", { name: /sam/i }).click()
  await expect(page).toHaveURL("/profile/sam")
})

test("followers you don't follow yet say follow back, in boba too", async ({ page, context }) => {
  await signInAs(context, "priya")
  await page.goto(`${BOBA}/friends/following?show=followers`)
  const maya = page.getByRole("list", { name: "followers" }).getByRole("listitem").filter({ hasText: "maya" })
  await expect(maya.getByRole("button", { name: "follow back" })).toBeVisible()
  await page.getByRole("link", { name: /^0 following/ }).click()
  await expect(page.getByText("You’re not following anyone yet.")).toBeVisible()
})
