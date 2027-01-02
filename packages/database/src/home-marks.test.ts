import assert from "node:assert/strict"
import { test } from "node:test"
import { bestWords, drinkKind, tasteFrom } from "./home-marks.ts"

const row = (place_id: string | null, note: string | null, username: string | null = "maya") => ({ place_id, note, user: { username } })

test("keeps the first real note per place, tidied", () => {
  assert.deepEqual(bestWords([row("a", "  "), row("a", "so\n good"), row("a", "meh"), row("b", null), row(null, "lost"), row("c", "fine", null)]), {
    a: { text: "so good", by: "maya" },
    c: { text: "fine", by: null },
  })
})

test("the kind of drink comes from the category or what they typed, the most telling first", () => {
  const kind = (item_name: string | null, category: string | null = null) => drinkKind({ item_name, category })
  assert.equal(kind("Roasted Oolong Milk Tea"), "oolong")
  assert.equal(kind("the usual", "milk tea"), "milk tea")
  assert.equal(kind("Ethiopia pour-over"), "pour over")
  assert.equal(kind("Chocolate"), null) // not a "latte"
  assert.equal(kind(null), null)
})

test("taste: my favourites and places, other people's best scores, never the two mixed up", () => {
  const log = (user_id: string, place_id: string | null, item_name: string, score: number | string | null) => ({ user_id, place_id, item_name, category: null, score })
  assert.deepEqual(tasteFrom([
    log("me", "a", "matcha latte", "9.0"), log("me", "b", "taro", 5), log("me", null, "oolong", 8.5), log("me", "c", "black tea", null),
    log("sam", "d", "matcha", 8), log("ann", "d", "matcha", 9.5), log("ann", "d", "taro", 8.1), log("ann", null, "matcha", 10),
  ], "me"), { beenPlaceIds: ["a", "b", "c"], favouriteKinds: ["matcha", "oolong"], kindScores: { d: { matcha: 9.5, taro: 8.1 } } })
})
