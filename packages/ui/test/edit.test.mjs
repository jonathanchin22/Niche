import assert from "node:assert/strict"
import { test } from "node:test"
import { changedReview } from "../src/review/edit.ts"

const before = { item_name: "Cortado", score: 8.6, note: "silky" }

test("saves only what changed", () => {
  assert.deepEqual(changedReview(before, { ...before, score: 9 }), { score: 9 })
  assert.deepEqual(changedReview(before, { ...before, item_name: " Oat cortado " }), { item_name: "Oat cortado" })
  assert.deepEqual(changedReview(before, { ...before, note: "  " }), { note: null })
})

test("nothing changed, nothing saved (even with stray spaces)", () => {
  assert.equal(changedReview(before, { ...before, note: "silky " }), null)
  assert.equal(changedReview({ ...before, note: null }, { ...before, note: "" }), null)
})

test("a drink needs a name", () => {
  assert.ok("error" in changedReview(before, { ...before, item_name: "  " }))
})
