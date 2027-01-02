import assert from "node:assert/strict"
import { test } from "node:test"
import { isBigCoffeeChain } from "./big-chains.ts"

test("the big names are big chains, however they're written", () => {
  for (const name of ["Starbucks", "Starbucks (Target)", "STARBUCKS COFFEE COMPANY", "Tim Hortons", "Dunkin'", "Dunkin’ Donuts", "Philz Coffee", "Peet’s Coffee & Tea", "Dutch Bros. Coffee", "85°C Bakery Cafe", "The Coffee Bean & Tea Leaf"]) {
    assert.ok(isBigCoffeeChain(name), name)
  }
})

test("local roasters with a few shops are not", () => {
  for (const name of ["Stereoscope Coffee", "MoonGoat Coffee", "Portola Coffee Roasters", "Kean Coffee", "The Lost Bean", "Pilot Coffee Roasters", "Blk Dot Coffee", "Costa Mesa Long Black Coffee", "Seven Shores", "Williams Street Coffee"]) {
    assert.ok(!isBigCoffeeChain(name), name)
  }
})
