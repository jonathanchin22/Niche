import assert from "node:assert/strict"
import { test } from "node:test"
import { importTs } from "../../../scripts/lib/import-ts.mjs"

const { VERDICTS, composeScore, presetFor, splitScore, verdictFor } = await importTs(new URL("../src/score/score.ts", import.meta.url).pathname)

test("each verdict's preset falls under that verdict", () => {
  for (const v of VERDICTS) assert.equal(verdictFor(presetFor(v.key)), v.key)
})

test("every score from 1 to 10 in halves has exactly one verdict, in order", () => {
  const order = VERDICTS.map(v => v.key).reverse()
  let last = 0
  for (let s = 1; s <= 10; s += 0.5) {
    const i = order.indexOf(verdictFor(s))
    assert.ok(i >= last, `score ${s} went back to ${verdictFor(s)}`)
    last = i
  }
})

test("whole and half round-trip for every score the picker can make", () => {
  for (let w = 1; w <= 10; w++) {
    for (const half of [false, true]) {
      const s = composeScore(w, half)
      assert.ok(s >= 1 && s <= 10)
      assert.equal(composeScore(splitScore(s).whole, splitScore(s).half), s)
    }
  }
})

test("10 has no half, and numbers are clamped", () => {
  assert.equal(composeScore(10, true), 10)
  assert.equal(composeScore(0, false), 1)
  assert.equal(composeScore(12, true), 10)
  assert.deepEqual(splitScore(8.5), { whole: 8, half: true })
  assert.deepEqual(splitScore(10), { whole: 10, half: false })
})
