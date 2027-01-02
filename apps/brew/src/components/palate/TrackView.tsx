"use client"

import { track } from "@niche/analytics"
import { useEffect } from "react"

/** Fires `palate_viewed` once per visit (flags and counts only). */
export default function TrackView({ ready, own, cups }: { ready: boolean; own: boolean; cups: number }) {
  useEffect(() => { track("palate_viewed", { ready, own, cups }) }, [ready, own, cups])
  return null
}
