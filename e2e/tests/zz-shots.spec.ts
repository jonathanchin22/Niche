import { test } from "@playwright/test"
import { signInAs, allowLocation } from "./helpers"
const APP = process.env.SHOT_APP!, BASE = APP === "boba" ? "http://localhost:3200" : "http://localhost:3100"
const MINE = APP === "boba" ? "40000000-0000-0000-0000-000000000001" : "20000000-0000-0000-0000-000000000001"
const THEIRS = APP === "boba" ? "40000000-0000-0000-0000-000000000011" : "20000000-0000-0000-0000-000000000011"
const PLACE = APP === "boba" ? "30000000-0000-0000-0000-000000000001" : "10000000-0000-0000-0000-000000000001"
const BARE = APP === "boba" ? "30000000-0000-0000-0000-000000000004" : "10000000-0000-0000-0000-000000000011"
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5 })
const shot = async (page: any, name: string, full = false) => {
  const b = (await page.screenshot({ type: "jpeg", quality: 62, fullPage: full })).toString("base64")
  for (let i = 0; i < b.length; i += 3000) console.log(`IMG|${APP}_${name}|${b.slice(i, i + 3000)}`)
}
test("signed out", async ({ page }) => {
  test.setTimeout(120000)
  for (const [n, u] of [["login", "/auth/login"], ["privacy", "/privacy"], ["reset", "/auth/reset"]] as const) { await page.goto(BASE + u); await page.waitForTimeout(900); await shot(page, n) }
  await page.goto(BASE + "/auth/login"); await page.getByRole("button", { name: /email/ }).click(); await page.waitForTimeout(500); await shot(page, "login-email")
  await page.getByRole("tab", { name: "create account" }).click().catch(() => {}); await page.waitForTimeout(300); await shot(page, "signup")
})
test("signed in", async ({ page, context }) => {
  test.setTimeout(400000)
  await allowLocation(context); await signInAs(context, "maya")
  page.on("console", m => { if (m.type() === "error") console.log("PAGEERR", m.text().slice(0, 200)) })
  for (const [n, u, full] of [["friends", "/friends", 1], ["log", "/log", 1], ["profile", "/profile", 1], ["ranked", "/profile?tab=ranked", 0], ["try", "/profile?tab=try", 0], ["shops", "/profile?tab=cafes", 0],
    ["person", "/profile/priya", 0], ["review-mine", "/review/" + MINE, 1], ["review-theirs", "/review/" + THEIRS, 1], ["place", "/place/" + PLACE, 1], ["place-bare", "/place/" + BARE, 1],
    ["explore", "/explore", 1], ["settings", "/settings", 1], ["edit", "/profile/edit", 1], ["404", "/nope", 0], ["join", "/join", 0]] as const) {
    const t = Date.now(); await page.goto(BASE + u, { waitUntil: "domcontentloaded" }); await page.waitForTimeout(1600); console.log("TIME", n, Date.now() - t - 1600); await shot(page, n, !!full)
  }
  await page.goto(BASE + "/"); await page.getByRole("button", { name: "skip" }).click().catch(() => {}); await page.waitForTimeout(3000); await shot(page, "home")
  await page.getByRole("button", { name: "list", exact: true }).click(); await page.waitForTimeout(700); await shot(page, "list")
})
test("new person", async ({ page, context }) => {
  await allowLocation(context); await signInAs(context, "newbie")
  for (const [n, u] of [["new-friends", "/friends"], ["new-profile", "/profile"], ["new-log", "/log"]] as const) { await page.goto(BASE + u); await page.waitForTimeout(1200); await shot(page, n) }
})
