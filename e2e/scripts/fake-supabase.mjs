// A tiny Supabase stand-in for end-to-end tests:
//   /auth/v1/user     → the user named in the bearer JWT (tests mint the JWT)
//   /auth/v1/logout   → 204
//   /storage/v1/...   → photos kept in memory; empty listings
//   /rest/v1/...      → proxied to PostgREST, which verifies the JWT itself
//   /overpass/...     → a fixed set of cafés (overpass-fixture.json), so area
//                       seeding is deterministic; counts requests at /overpass/_count
import http from "node:http"
import { readFileSync } from "node:fs"

const PORT = Number(process.env.FAKE_SUPABASE_PORT ?? 54399)
let overpassHits = 0
const stored = new Map()
const POSTGREST = new URL(process.env.POSTGREST_URL ?? "http://localhost:3999")

function cors(req, res) {
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin ?? "*")
  res.setHeader("Access-Control-Allow-Credentials", "true")
  res.setHeader("Access-Control-Allow-Headers", req.headers["access-control-request-headers"] ?? "*")
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS")
}

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" })
  res.end(JSON.stringify(body))
}

http.createServer((req, res) => {
  cors(req, res)
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end() }
  const auth = req.headers.authorization ?? ""

  if (req.url.startsWith("/auth/v1/user")) {
    try {
      const claims = JSON.parse(Buffer.from(auth.split(" ")[1].split(".")[1], "base64url"))
      return json(res, 200, {
        id: claims.sub, aud: "authenticated", role: "authenticated", email: claims.email ?? `${claims.sub}@example.com`,
        app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString(),
      })
    } catch {
      return json(res, 401, { message: "invalid token" })
    }
  }
  if (req.url.startsWith("/auth/v1/token")) return json(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" })
  if (req.url.startsWith("/auth/v1/recover")) return json(res, 200, {})
  if (req.url.startsWith("/auth/v1/logout")) { res.writeHead(204); return res.end() }
  if (req.url.startsWith("/storage/v1/object/public/")) {
    const photo = stored.get(decodeURIComponent(req.url.slice("/storage/v1/object/public/".length)))
    if (!photo) return json(res, 404, {})
    res.writeHead(200, { "content-type": "image/jpeg" })
    return res.end(photo)
  }
  if (req.method === "POST" && /^\/storage\/v1\/object\/review-images\//.test(req.url)) {
    const key = decodeURIComponent(req.url.slice("/storage/v1/object/".length))
    const parts = []
    req.on("data", d => parts.push(d)).on("end", async () => {
      const form = await new Response(Buffer.concat(parts), { headers: { "content-type": req.headers["content-type"] } }).formData()
      const file = [...form.values()].find(v => typeof v !== "string")
      stored.set(key, Buffer.from(await file.arrayBuffer()))
      json(res, 200, { Key: key, Id: key })
    })
    return
  }
  if (req.method === "DELETE" && req.url.startsWith("/storage/v1/object/review-images")) {
    let body = ""
    req.on("data", d => { body += d }).on("end", () => {
      for (const path of JSON.parse(body).prefixes) stored.delete(`review-images/${path}`)
      json(res, 200, [])
    })
    return
  }
  if (req.url.startsWith("/storage/v1/")) return json(res, 200, [])
  if (req.url.startsWith("/overpass/_count")) return json(res, 200, { count: overpassHits })
  if (req.url.startsWith("/overpass")) {
    overpassHits++
    return json(res, 200, JSON.parse(readFileSync(new URL("./overpass-fixture.json", import.meta.url), "utf8")))
  }

  if (req.url.startsWith("/rest/v1")) {
    // Signed-out requests carry the project's anon key, not a user's JWT: PostgREST's anon role.
    if (!/^Bearer [^.]+\.[^.]+\.[^.]+$/.test(auth)) delete req.headers.authorization
    const proxy = http.request({
      host: POSTGREST.hostname, port: POSTGREST.port, method: req.method,
      path: req.url.slice("/rest/v1".length) || "/",
      headers: { ...req.headers, host: POSTGREST.host },
    }, upstream => {
      const headers = { ...upstream.headers }
      delete headers["access-control-allow-origin"]
      res.writeHead(upstream.statusCode ?? 502, headers)
      upstream.pipe(res)
    })
    proxy.on("error", e => json(res, 502, { message: String(e) }))
    return req.pipe(proxy)
  }

  json(res, 404, {})
}).listen(PORT, () => console.log(`fake supabase on ${PORT} → PostgREST ${POSTGREST.href}`))
