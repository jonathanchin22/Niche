import assert from "node:assert/strict"
import { test } from "node:test"
import { placesSharingMenu } from "./shop-logs.ts"

const rows = [
  { id: "a", kind: "chain", google_place_id: "osm_1" },
  { id: "b", kind: "chain", google_place_id: "osm_2" },
  { id: "c", kind: "casual", google_place_id: "osm_3" },
  { id: "typed", kind: null, google_place_id: null },
]

test("branches of a chain share a menu", () => {
  assert.deepEqual(placesSharingMenu({ name: "x", google_place_id: "osm_1" }, rows), ["a", "b"])
})

test("independents and typed-in shops keep their own", () => {
  assert.deepEqual(placesSharingMenu({ name: "x", google_place_id: "osm_3" }, rows), ["c"])
  assert.deepEqual(placesSharingMenu({ name: "x", google_place_id: null }, rows), ["typed"])
})

test("a shop nobody has logged has no menu", () => {
  assert.deepEqual(placesSharingMenu({ name: "x", google_place_id: "osm_9" }, rows), [])
})
