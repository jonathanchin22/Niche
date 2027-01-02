import assert from "node:assert/strict"
import { test } from "node:test"
import { canResize, photoSources } from "../src/feel/photo-src.ts"
import { clampZoom, drawBox, drawnSize, keepInside } from "../src/profile/crop.ts"

test("only our own photos go through the resizer", () => {
  for (const ok of ["https://abc.supabase.co/storage/v1/object/public/review-images/boba/1/2.jpg", "/api/image/1", "/img/signin.jpg"]) assert.ok(canResize(ok), ok)
  for (const no of ["https://evil.com/x.jpg", "https://abc.supabase.co.evil.com/x.jpg", "//evil.com/x.jpg", "blob:https://a/1", "data:image/png;base64,AA", "http://localhost:54399/x.jpg", "/_next/image?url=x"]) assert.ok(!canResize(no), no)
  assert.match(photoSources("/img/a.jpg").srcSet, /w=128&q=75 128w, .*w=1080&q=75 1080w$/)
  assert.deepEqual(photoSources("blob:x"), { src: "blob:x" })
})

test("a cropped photo always fills the frame, however it's dragged or zoomed", () => {
  for (const photo of [{ width: 4000, height: 3000 }, { width: 300, height: 1200 }, { width: 10, height: 10 }]) {
    for (const zoom of [1, 1.7, 4]) for (const at of [{ x: 0, y: 0 }, { x: 9999, y: -9999 }, { x: -50, y: 33 }]) {
      const drawn = drawnSize(photo, 280, zoom)
      const b = drawBox(keepInside(at, drawn, 280), drawn, 280, 512)
      assert.ok(b.x <= 1e-6 && b.y <= 1e-6 && b.x + b.width >= 512 - 1e-6 && b.y + b.height >= 512 - 1e-6, JSON.stringify({ photo, zoom, at, b }))
      assert.ok(Math.abs(b.width / b.height - photo.width / photo.height) < 1e-6)
    }
  }
  assert.equal(clampZoom(0.2), 1)
  assert.equal(clampZoom(9), 4)
})
