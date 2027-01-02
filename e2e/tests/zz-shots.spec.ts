import { test } from "@playwright/test"
import { signInAs, allowLocation } from "./helpers"
const APP = process.env.SHOT_APP!, BASE = APP === "boba" ? "http://localhost:3200" : "http://localhost:3100"
const MINE = APP === "boba" ? "40000000-0000-0000-0000-000000000001" : "20000000-0000-0000-0000-000000000001"
const THEIRS = APP === "boba" ? "40000000-0000-0000-0000-000000000011" : "20000000-0000-0000-0000-000000000011"
const PLACE = APP === "boba" ? "30000000-0000-0000-0000-000000000001" : "10000000-0000-0000-0000-000000000001"
const BARE = APP === "boba" ? "30000000-0000-0000-0000-000000000004" : "10000000-0000-0000-0000-000000000011"
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5 })
const axe = async (page: any, name: string) => {
  await page.addScriptTag({ path: "/tmp/axe/node_modules/axe-core/axe.min.js" })
  const r = await page.evaluate(async () => (await (window as any).axe.run(document, { resultTypes: ["violations"] })).violations.map((v: any) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n: any) => n.target.join(" ") + " " + (n.any[0]?.message ?? "").slice(0, 110)).join(" | ")}`))
  for (const v of r) console.log("AXE", APP, name, v)
}
const shot = async (page: any, name: string, full = false) => {
  const b = (await page.screenshot({ type: "jpeg", quality: 62, fullPage: full })).toString("base64")
  for (let i = 0; i < b.length; i += 3000) console.log(`IMG|${APP}_${name}|${b.slice(i, i + 3000)}`)
}
test("signed out", async ({ page }) => {
  test.setTimeout(120000)
  for (const [n, u] of [["login", "/auth/login"], ["privacy", "/privacy"], ["reset", "/auth/reset"]] as const) { await page.goto(BASE + u); await page.waitForTimeout(900); await shot(page, n) }
  await page.goto(BASE + "/auth/login"); await page.getByRole("button", { name: "create an account" }).click(); await page.waitForTimeout(500); await shot(page, "login-email")
  await page.getByRole("tab", { name: "create account" }).click().catch(() => {}); await page.waitForTimeout(300); await shot(page, "signup")
})
test("signed in", async ({ page, context }) => {
  test.setTimeout(400000)
  await allowLocation(context); await signInAs(context, "maya")
  page.on("console", m => { if (m.type() === "error") console.log("PAGEERR", m.text().slice(0, 200)) })
  for (const [n, u, full] of [["friends", "/friends", 1], ["log", "/log", 1], ["profile", "/profile", 1], ["ranked", "/profile?tab=ranked", 0], ["try", "/profile?tab=try", 0], ["shops", "/profile?tab=cafes", 0],
    ["person", "/profile/priya", 0], ["review-mine", "/review/" + MINE, 1], ["review-theirs", "/review/" + THEIRS, 1], ["place", "/place/" + PLACE, 1], ["place-bare", "/place/" + BARE, 1],
    ["explore", "/explore", 1], ["settings", "/settings", 1], ["edit", "/profile/edit", 1], ["404", "/nope", 0], ["join", "/join", 0]] as const) {
    const t = Date.now(); await page.goto(BASE + u, { waitUntil: "domcontentloaded" }); await page.waitForTimeout(1600); console.log("TIME", n, Date.now() - t - 1600); await axe(page, n); await shot(page, n, !!full)
  }
  await page.goto(BASE + "/"); await page.getByRole("button", { name: "skip" }).click().catch(() => {}); await page.waitForTimeout(3000); await shot(page, "home")
  await page.getByRole("button", { name: "list", exact: true }).click(); await page.waitForTimeout(700); await shot(page, "list")
})
test("moments", async ({ page, context }) => {
  await signInAs(context, "maya")
  await page.goto(BASE + "/review/" + MINE + "?logged=1"); await page.waitForTimeout(1500); await shot(page, "logged")
  await page.getByRole("button", { name: /^delete this/ }).click(); await page.waitForTimeout(500); await shot(page, "delete")
  await page.goto(BASE + "/log"); await page.getByRole("button", { name: /^log this/ }).click(); await page.waitForTimeout(700); await shot(page, "log-missing")
  await page.goto(BASE + "/friends"); await page.route("**/profile*", async r => { await new Promise(f => setTimeout(f, 3000)); await r.continue() })
  await page.getByRole("link", { name: "You", exact: true }).click(); await page.waitForTimeout(700); await shot(page, "loading-profile")
  await page.unrouteAll({ behavior: "ignoreErrors" }); await page.goto(BASE + "/profile/edit"); await page.locator("input[type=file]").setInputFiles(`../apps/${APP}/public/img/signin.jpg`); await page.waitForTimeout(900); await shot(page, "crop")
})
test("new person", async ({ page, context }) => {
  await allowLocation(context); await signInAs(context, "newbie")
  for (const [n, u] of [["new-friends", "/friends"], ["new-profile", "/profile"], ["new-log", "/log"]] as const) { await page.goto(BASE + u); await page.waitForTimeout(1200); await shot(page, n) }
})

test("quiet menu", async ({ browser }) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await signInAs(c, "maya"); const page = await c.newPage()
  await page.goto(BASE + "/review/" + THEIRS); await page.getByRole("button", { name: "More options" }).click(); await page.waitForTimeout(700)
  const b = (await page.screenshot({ type: "jpeg", quality: 84 })).toString("base64")
  for (let i = 0; i < b.length; i += 3000) console.log(`IMG|${APP}_menu|${b.slice(i, i + 3000)}`)
})

test("drink page photos", async ({ browser }) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await signInAs(c, "maya"); const page = await c.newPage()
  const put = async (n: string) => { const b = (await page.screenshot({ type: "jpeg", quality: 84 })).toString("base64"); for (let i = 0; i < b.length; i += 3000) console.log(`IMG|${APP}_${n}|${b.slice(i, i + 3000)}`) }
  const f = ["boba", "brew"].map(a => `../apps/${a}/public/img/signin.jpg`)
  await page.goto(BASE + "/log"); await page.getByLabel("Add photos").setInputFiles(f); await page.waitForTimeout(700); await put("logphotos")
  await page.goto(BASE + "/review/" + MINE); await page.getByRole("button", { name: "edit", exact: true }).click(); await page.getByLabel("Add photos").setInputFiles(f); await page.waitForTimeout(700)
  const form = page.getByRole("form", { name: "Edit your review" }); await form.scrollIntoViewIfNeeded(); await form.evaluate(el => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 60)); await page.waitForTimeout(300); await put("editphotos")
  await form.getByRole("button", { name: "save" }).click(); await page.waitForTimeout(1500); await page.reload(); await page.waitForTimeout(1200); await put("swiper")
  await page.getByLabel("Add a comment").fill("so good, going back"); await page.getByRole("button", { name: "Send" }).click(); await page.waitForTimeout(1200); await page.getByLabel("Add a comment").evaluate(el => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 300)); await page.waitForTimeout(300); await put("conversation")
})

test("share card", async ({ browser }) => {
  const c = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 }); const page = await c.newPage()
  await page.goto(BASE + "/auth/login"); await page.waitForTimeout(800)
  await page.evaluate(app => {
    const boba = app === "boba"
    document.body.innerHTML = `<div style="position:fixed;inset:0;display:grid;grid-template-columns:1fr 520px;background:var(--c-bg)">
      <div style="display:flex;flex-direction:column;justify-content:center;gap:22px;padding:0 0 10px 84px">
        <div style="font-family:var(--font-display);font-size:${boba ? 190 : 210}px;line-height:.9;letter-spacing:-.02em;${boba ? "" : "font-style:italic;font-weight:300"}">${boba ? 'boba<span style="color:var(--c-jade)">!</span>' : "brew."}</div>
        <div style="font-family:var(--font-hand);font-size:60px;color:var(--c-mid)">${boba ? "bubble tea, ranked by fans" : "every cup, remembered"}</div></div>
      <div style="background:url(/img/signin.jpg) center/cover;border-radius:${boba ? "56px 0 0 56px" : "0"}"></div></div>`
  }, APP)
  await page.waitForTimeout(1500)
  const b = (await page.screenshot({ type: "jpeg", quality: 84 })).toString("base64")
  for (let i = 0; i < b.length; i += 3000) console.log(`IMG|${APP}_share|${b.slice(i, i + 3000)}`)
})
