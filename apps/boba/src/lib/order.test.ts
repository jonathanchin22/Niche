import assert from "node:assert/strict"
import { test } from "node:test"
import { tasteOf } from "./order.ts"

test("only what was picked is saved, and 0% sugar is a choice", () => {
  assert.equal(tasteOf(null, { sugar: null, ice: null, kind: null }), null)
  assert.deepEqual(tasteOf(null, { sugar: 0, ice: null, kind: "taro" }), { sugar_level: 0, drink_type: "taro" })
})

test("an edit can add, change or clear, and keeps what it doesn't show", () => {
  const before = { sugar_level: 50, ice_level: "less", drink_type: "matcha", tea_base: "green" } as const
  assert.deepEqual(tasteOf(before as never, { sugar: 25, ice: null, kind: "matcha" }), { tea_base: "green", sugar_level: 25, drink_type: "matcha" })
})
