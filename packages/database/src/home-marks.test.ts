import assert from "node:assert/strict"
import { test } from "node:test"
import { bestWords } from "./home-marks.ts"

const row = (place_id: string | null, note: string | null, username: string | null = "maya") => ({ place_id, note, user: { username } })

test("keeps the first real note per place, tidied", () => {
  assert.deepEqual(bestWords([row("a", "  "), row("a", "so\n good"), row("a", "meh"), row("b", null), row(null, "lost"), row("c", "fine", null)]), {
    a: { text: "so good", by: "maya" },
    c: { text: "fine", by: null },
  })
})
