import assert from "node:assert/strict"
import { test } from "node:test"
import { changedReview } from "../src/review/edit.ts"

const before = { item_name: "Cortado", score: 8.6, note: "silky", tags: ["nutty", "bright"] }
const changes = (a, b) => changedReview(a, b).changes

test("saves only what changed", () => {
  assert.deepEqual(changes(before, { ...before, score: 9 }), { score: 9 })
  assert.deepEqual(changes(before, { ...before, item_name: " Oat cortado " }), { item_name: "Oat cortado" })
  assert.deepEqual(changes(before, { ...before, note: "  " }), { note: null })
})

test("nothing changed, nothing saved (even with stray spaces)", () => {
  assert.equal(changes(before, { ...before, note: "silky " }), null)
  assert.equal(changes({ ...before, note: null }, { ...before, note: "" }), null)
})

test("a drink needs a name", () => {
  assert.ok("error" in changedReview(before, { ...before, item_name: "  " }))
})

test("the app's own fields count too, and tapping order doesn't", () => {
  const sip = { ...before, sugar: 50, toppings: ["pudding", "boba"], place: { name: "Plentea" } }
  assert.deepEqual(changes(sip, { ...sip, sugar: null, toppings: ["boba"] }), { sugar: null, toppings: ["boba"] })
  assert.deepEqual(changes(sip, { ...sip, place: { name: "Moon" } }), { place: { name: "Moon" } })
  assert.equal(changes(sip, { ...sip, toppings: ["boba", "pudding"], tags: ["bright", "nutty"], place: { name: "Plentea" } }), null)
})
