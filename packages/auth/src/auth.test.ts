import assert from "node:assert/strict"
import { test } from "node:test"
import { authMessage } from "./messages.ts"
import { loginPath, safeNext } from "./paths.ts"

test("after signing in you only ever go to a page on this site", () => {
  for (const bad of [null, "", "https://evil.com", "//evil.com", "/\\evil.com", "evil", "/auth/login?next=/x"]) assert.equal(safeNext(bad), "/")
  assert.equal(safeNext("/review/1?x=2"), "/review/1?x=2")
})

test("a shared link survives signing in", () => {
  assert.equal(loginPath("/review/1?new=1"), "/auth/login?next=%2Freview%2F1%3Fnew%3D1")
  assert.equal(loginPath("/"), "/auth/login")
})

test("no raw error reaches anyone", () => {
  assert.match(authMessage(new Error("Invalid login credentials")), /don’t match/)
  assert.match(authMessage(new Error("Database error saving new user")), /username is taken/)
  assert.match(authMessage(new Error("TypeError: x is not a function")), /^Something went wrong/)
  assert.match(authMessage(undefined), /^Something went wrong/)
})
