import assert from "node:assert/strict"
import { test } from "node:test"
import { storedPath } from "./profile.ts"

test("only your own stored photo is ever tidied away", () => {
  const url = "https://x.supabase.co/storage/v1/object/public/review-images/boba/me/avatar-1.jpg"
  assert.equal(storedPath(url, "me"), "boba/me/avatar-1.jpg")
  assert.equal(storedPath(url, "someone-else"), null)
  assert.equal(storedPath("https://lh3.googleusercontent.com/a/b", "me"), null)
  assert.equal(storedPath("/api/image/1", "me"), null)
  assert.equal(storedPath(null, "me"), null)
})
