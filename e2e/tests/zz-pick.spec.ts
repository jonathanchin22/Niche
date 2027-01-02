import { test } from "@playwright/test"
import { signInAs } from "./helpers"
test.use({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 1 })
export const shot = async (page: any, name: string) => {
  const b = (await page.screenshot({ type: "jpeg", quality: 75 })).toString("base64")
  for (let i = 0; i < b.length; i += 3000) console.log(`IMG|${name}|${b.slice(i, i + 3000)}`)
}
export const state = async (page: any, name: string) => console.log("STATE", name, await page.evaluate(() => JSON.stringify({
  pick: Object.fromEntries(Object.entries(localStorage)), calling: document.querySelectorAll(".pm-calling").length,
  edge: [...document.querySelectorAll(".pm-edge")].map(e => [(e as any).hidden, e.getAttribute("style"), e.getAttribute("aria-label")]),
  cam: JSON.parse(sessionStorage.getItem("brew:home") ?? "{}").camera, note: document.querySelector(".mh-foot")?.textContent })))
for (const [app, port, id, who] of [["boba", 3200, "40000000-0000-0000-0000-000000000001", "maya"], ["brew", 3100, "20000000-0000-0000-0000-000000000001", "maya"]] as const) test(`edit ${app}`, async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 1560 })
  await signInAs(context, who)
  await page.goto(`http://localhost:${port}/review/${id}`)
  await page.getByRole("button", { name: "edit", exact: true }).click()
  const form = page.getByRole("form", { name: "Edit your review" })
  await page.waitForTimeout(1500); await form.scrollIntoViewIfNeeded()
  const put = async (n: string) => { const b = (await form.screenshot({ type: "jpeg", quality: 80 })).toString("base64"); for (let i = 0; i < b.length; i += 3000) console.log(`IMG|${app}-${n}|${b.slice(i, i + 3000)}`) }
  await put("form"); await form.getByRole("button", { name: "Change where" }).click(); await page.waitForTimeout(1500); await put("where")
})
