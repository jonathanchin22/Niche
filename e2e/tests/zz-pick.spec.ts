import { test } from "@playwright/test"
import { readFileSync } from "node:fs"
import { allowLocation, signInAs } from "./helpers"
test.use({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 1 })
const shot = async (page: any, name: string) => {
  const b = (await page.screenshot({ type: "jpeg", quality: 75 })).toString("base64")
  for (let i = 0; i < b.length; i += 3000) console.log(`IMG|${name}|${b.slice(i, i + 3000)}`)
}
const state = async (page: any, name: string) => console.log("STATE", name, await page.evaluate(() => JSON.stringify({
  pick: Object.fromEntries(Object.entries(localStorage)), calling: document.querySelectorAll(".pm-calling").length,
  edge: [...document.querySelectorAll(".pm-edge")].map(e => [(e as any).hidden, e.getAttribute("style"), e.getAttribute("aria-label")]),
  cam: JSON.parse(sessionStorage.getItem("brew:home") ?? "{}").camera, note: document.querySelector(".mh-foot")?.textContent })))
for (const [app, port, who] of [["boba", 3200, "maya"], ["brew", 3100, "ines"]] as const) test(`pick ${app}`, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 760 }, recordVideo: { dir: "/tmp/vid", size: { width: 390, height: 760 } } })
  const page = await context.newPage()
  page.on("pageerror", e => console.log("CRASH", e.message))
  await allowLocation(context); await signInAs(context, who)
  const t = Date.now()
  await page.goto(`http://localhost:${port}/`)
  await page.locator(".pm-edge:not([hidden])").waitFor({ timeout: 25000 }); console.log("STATE", app, "calling after ms", Date.now() - t, "opening still on:", await page.getByRole("button", { name: "skip" }).count())
  for (let i = 0; i < 3; i++) { await page.waitForTimeout(500); await shot(page, `${app}-load${i}`) }
  await page.locator(".mh-hello").waitFor({ timeout: 25000 }); await page.waitForTimeout(400); await shot(page, `${app}-hello`)
  await page.waitForTimeout(9000)
  const edge = page.locator(".pm-edge:not([hidden])"); if (await edge.count()) await edge.click(); else await page.locator(".pm-calling > button").click(); await page.waitForTimeout(3500); await shot(page, `${app}-there`); await page.waitForTimeout(5500)
  await context.close()
  const b = readFileSync(await page.video()!.path()).toString("base64")
  for (let i = 0; i < b.length; i += 3000) console.log(`VID|${app}|${b.slice(i, i + 3000)}`)
})
