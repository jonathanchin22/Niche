"use client"

import { useEffect, useState, type ReactNode } from "react"
import { Tabs } from "@niche/ui/feel"

export type ProfileTab = "cups" | "ranked" | "try" | "cafes"

/**
 * Profile sections that switch in place: every panel is rendered on the
 * server up front, so changing tabs doesn't reload the page (no loading
 * flash, no jump to the top). The URL still follows along (?tab=…) so a
 * shared link or a refresh opens the same tab.
 */
export default function ProfileTabs({ tabs, initial, base }: {
  tabs: { key: ProfileTab; label: string; panel: ReactNode }[]
  initial: ProfileTab
  base: string
}) {
  const [active, setActive] = useState<ProfileTab>(initial)
  const keys = tabs.map(t => t.key).join(",")

  // Back/forward across a tab change made elsewhere (e.g. a ?tab= link).
  useEffect(() => {
    const sync = () => {
      const t = new URLSearchParams(window.location.search).get("tab") as ProfileTab | null
      setActive(t && keys.split(",").includes(t) ? t : "cups")
    }
    window.addEventListener("popstate", sync)
    return () => window.removeEventListener("popstate", sync)
  }, [keys])

  const select = (key: ProfileTab) => {
    setActive(key)
    window.history.replaceState(window.history.state, "", key === "cups" ? base : `${base}?tab=${key}`)
  }
  const current = tabs.find(t => t.key === active) ?? tabs[0]

  return (
    <>
      <div style={{ margin: "14px 0 2px" }}>
        <Tabs label="Profile sections" tabs={tabs} value={active} onChange={select} />
      </div>
      <div key={current?.key} role="tabpanel" aria-label={current?.label} className="page-in">{current?.panel}</div>
    </>
  )
}
