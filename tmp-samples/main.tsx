import React from "react"; import { createRoot } from "react-dom/client"
declare const APP: string
import rows from "./shops.json"
const all = (rows as any[]).map(([name, lat, lng, s], i) => ({ id: "p" + i, name, lat, lng, city: "Irvine", avg_score: s, review_count: s ? 1 : 0, kind: "casual", descriptors: [], distance_m: 1000 }))
const shifts = (window as any).AT
sessionStorage.setItem((APP+":home"), JSON.stringify({ savedAt: Date.now(), here: { lat: 33.9, lng: -118.3 }, located: true, places: all, camera: shifts, selectedId: null, view: "map" }))
const real = window.fetch; window.fetch = ((u: any, o: any) => String(u?.url ?? u).includes("/api/places") ? Promise.resolve(new Response(JSON.stringify({ places: all, total: all.length }))) : real(u, o)) as any
;(async () => {
  const { default: HomeMap } = await import("@/components/home/HomeMap"); const { default: AppShell } = await import("@/components/ui/AppShell")
  createRoot(document.getElementById("r")!).render(<AppShell full><HomeMap signedIn marks={{ words: {}, friendPlaceIds: [], savedPlaceIds: [] }} /></AppShell>)
})()
