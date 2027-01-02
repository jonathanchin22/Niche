import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"
import { PRIYA_FLAT_WHITE, signInAs } from "./helpers"
import { BOBA_PORT } from "../playwright.config"

const photo = (app: string, name: string) => ({ name, mimeType: "image/jpeg", buffer: readFileSync(new URL(`../../apps/${app}/public/img/signin.jpg`, import.meta.url)) })

for (const [app, base, theirs, mine] of [
  ["brew", "", PRIYA_FLAT_WHITE, "20000000-0000-0000-0000-000000000003"],
  ["boba", `http://localhost:${BOBA_PORT}`, "40000000-0000-0000-0000-000000000011", "40000000-0000-0000-0000-000000000001"],
] as const) {
  test(`${app}: the conversation has its own box, in the page, and what you say stays`, async ({ page, context }, info) => {
    await signInAs(context, "maya")
    await page.goto(`${base}/review/${theirs}`)
    const box = page.getByLabel("Add a comment")
    // Pinned bars fight the phone's keyboard.
    expect(await box.evaluate(el => { for (let n: Element | null = el; n; n = n.parentElement) if (getComputedStyle(n).position === "fixed") return true; return false })).toBe(false)
    const words = `hello from ${info.project.name} ${info.retry}`
    await box.tap()
    await box.pressSequentially(words)
    await page.getByRole("button", { name: "Send" }).tap()
    await expect(page.getByText(words)).toBeVisible()
    await expect(box).toHaveValue("")
    await expect(page.getByRole("link", { name: "maya" }).first()).toBeVisible() // back from the server, with your name
    await page.reload()
    await expect(page.getByText(words)).toBeVisible()
  })

  test(`${app}: add photos to a drink you already logged, pick the cover, and take them off`, async ({ page, context }) => {
    await signInAs(context, "maya")
    await page.goto(`${base}/review/${mine}`)
    const form = page.getByRole("form", { name: "Edit your review" })
    const open = async () => { await page.getByRole("button", { name: "edit", exact: true }).click(); await expect(form).toBeVisible() }
    const save = async () => { await form.getByRole("button", { name: "save" }).click(); await expect(form).toHaveCount(0) }

    await open()
    const had = await form.getByRole("button", { name: /^Remove photo/ }).count()
    await form.getByLabel("Add photos").setInputFiles([photo(app, "one.jpg"), photo(app, "two.jpg")])
    await expect(form.getByRole("button", { name: /^Remove photo/ })).toHaveCount(had + 2)
    await form.getByRole("button", { name: `Make photo ${had + 2} the cover` }).click()
    await save()
    await page.reload()
    const photos = page.getByRole("group", { name: "Photos" }).getByRole("img")
    await expect(photos).toHaveCount(had + 2)
    await expect.poll(() => photos.first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(100)

    await open()
    while (await form.getByRole("button", { name: "Remove photo 1" }).count()) await form.getByRole("button", { name: "Remove photo 1" }).click()
    await save()
    await page.reload()
    await expect(page.getByRole("group", { name: "Photos" })).toHaveCount(0)
  })
}

test("clearing your note really clears it", async ({ page, context }) => {
  await signInAs(context, "maya")
  await page.goto("/review/20000000-0000-0000-0000-000000000003")
  const form = page.getByRole("form", { name: "Edit your review" })
  for (const note of ["for now", ""]) {
    await page.getByRole("button", { name: "edit", exact: true }).click()
    await form.getByLabel("your note").fill(note)
    await form.getByRole("button", { name: "save" }).click()
    await expect(form).toHaveCount(0)
    await page.reload()
    await expect(page.getByText("“for now”")).toHaveCount(note ? 1 : 0)
  }
})
