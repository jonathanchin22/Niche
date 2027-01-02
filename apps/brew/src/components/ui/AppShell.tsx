"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ReactNode } from "react"

const ICONS: Record<string, ReactNode> = {
  map: <><path d="M10 18 C10 18 4 12 4 7.6 A6 6 0 0 1 16 7.6 C16 12 10 18 10 18 Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><circle cx="10" cy="7.8" r="2" stroke="currentColor" strokeWidth="1.5" /></>,
  friends: <><circle cx="7" cy="7" r="3" stroke="currentColor" strokeWidth="1.5" /><circle cx="14" cy="8" r="2.5" stroke="currentColor" strokeWidth="1.5" /><path d="M2 17 Q2 12 7 12 Q12 12 12 17M12.5 12.5 Q18 12 18 17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></>,
  you: <><circle cx="10" cy="7" r="3.5" stroke="currentColor" strokeWidth="1.5" /><path d="M3.5 17.5 Q3.5 12 10 12 Q16.5 12 16.5 17.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></>,
}

const NAV = [
  { href: "/", key: "map", label: "Map" },
  { href: "/friends", key: "friends", label: "Friends" },
  { href: "/log", key: "log", label: "Log a drink" },
  { href: "/profile", key: "you", label: "You" },
]

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/" || pathname.startsWith("/explore") || pathname.startsWith("/place")
  return pathname.startsWith(href)
}

export default function AppShell({ children, nav = true, full = false }: { children: ReactNode; nav?: boolean; /** The page fills the screen and runs under the menu. */ full?: boolean }) {
  const pathname = usePathname()

  return (
    <div style={{ background: "var(--c-bg)", minHeight: "100svh", maxWidth: 430, margin: "0 auto", position: "relative" }}>
      <main className={full ? undefined : "page-in"} style={{ paddingBottom: nav && !full ? 110 : 0 }}>{children}</main>

      {nav && (
        <nav aria-label="Main" style={{
          position: "fixed", left: "50%", bottom: "max(22px, env(safe-area-inset-bottom))", transform: "translateX(-50%)",
          height: 62, padding: "0 8px", display: "flex", alignItems: "center", gap: 4, zIndex: 100, boxShadow: "0 6px 20px -8px rgba(0,0,0,.28)",
          background: "var(--c-paper)", border: "1px solid var(--c-rule)", borderRadius: 31,
        }}>
          {NAV.map(({ href, key, label }) => {
            if (key === "log") {
              return (
                <Link key={key} href={href} aria-label={label} className="nav-item" style={{
                  width: 48, height: 48, borderRadius: 24, margin: "0 6px", background: "var(--c-ink)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path d="M8 2v12M2 8h12" stroke="var(--c-bg)" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </Link>
              )
            }
            const active = isActive(pathname, href)
            return (
              <Link key={key} href={href} aria-current={active ? "page" : undefined} className="nav-item" style={{
                width: 62, height: 50, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, fontSize: 12, fontWeight: 500,
                color: active ? "var(--c-ink)" : "var(--c-subtle)",
              }}>
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">{ICONS[key]}</svg>
                {label}
              </Link>
            )
          })}
        </nav>
      )}
    </div>
  )
}
