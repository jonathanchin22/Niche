import assert from "node:assert/strict"
import { readdirSync } from "node:fs"
import { test } from "node:test"

const numbered = readdirSync(new URL("../../../infrastructure/supabase/migrations", import.meta.url)).filter(f => /^\d/.test(f)).sort()

test("migrations are numbered 001, 002… with no number used twice: give a clashing one the next free number", () => {
  assert.deepEqual(numbered.map(f => f.slice(0, 4)), numbered.map((_, i) => `${String(i + 1).padStart(3, "0")}_`))
})
