"use client"

import { track, type AnalyticsEvent } from "@niche/analytics"
import { useEffect } from "react"

/** Sends one analytics event when a server-rendered page first shows. */
export default function TrackOnce({ event, props }: { event: AnalyticsEvent; props?: Record<string, string | number | boolean | null> }) {
  useEffect(() => { track(event, props) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
