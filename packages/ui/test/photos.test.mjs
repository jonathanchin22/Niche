import assert from "node:assert/strict"
import { test } from "node:test"
import { MAX_PHOTOS, addPhotos, makeCover, photosChanged } from "../src/review/photos.ts"

test("adds up to the limit, keeping what was there", () => {
  assert.deepEqual(addPhotos(["a"], ["b"]), ["a", "b"])
  assert.equal(addPhotos(["a", "b", "c"], ["d", "e"]).length, MAX_PHOTOS)
})

test("making a cover moves it first and loses nothing", () => {
  assert.deepEqual(makeCover(["a", "b", "c"], 2), ["c", "a", "b"])
  assert.deepEqual(makeCover(["a"], 5), ["a"])
})

test("only saves photos when they changed", () => {
  const a = { url: "a" }, b = { url: "b" }
  assert.equal(photosChanged(["a", "b"], [a, b]), false)
  assert.equal(photosChanged(["a", "b"], [b, a]), true)
  assert.equal(photosChanged(["a", "b"], [a]), true)
  assert.equal(photosChanged(["a"], [{ url: "a", file: {} }]), true)
  assert.equal(photosChanged([], []), false)
})
