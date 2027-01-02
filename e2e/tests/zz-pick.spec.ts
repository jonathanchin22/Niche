import { test } from "@playwright/test"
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
for (const who of ["maya", null] as const) test(`pick ${who}`, async ({ page, context }) => {
  page.on("console", m => { if (m.type() === "error") console.log("PAGEERR", m.text().slice(0, 200)) })
  page.on("pageerror", e => console.log("CRASH", e.message))
  await allowLocation(context); if (who) await signInAs(context, who)
  await page.goto("/"); await page.getByRole("button", { name: "skip" }).click()
  await page.waitForTimeout(8500); await state(page, `${who}-edge`); await shot(page, `${who}-edge`)
  const edge = page.locator(".pm-edge:not([hidden])")
  if (await edge.count()) { await edge.click(); await page.waitForTimeout(3200) } else await page.locator(".pm-calling > button").click({ timeout: 4000 })
  for (let i = 0; i < 4; i++) { await shot(page, `${who}-card${i}`); await page.waitForTimeout(900) }
  await state(page, `${who}-card`)
})
