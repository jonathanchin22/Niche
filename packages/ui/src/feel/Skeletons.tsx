/** Stand-ins shaped like the page that's coming, so nothing jumps when it lands. */
import type { CSSProperties } from "react"

const Block = ({ style }: { style: CSSProperties }) => <span className="skeleton" style={{ display: "block", ...style }} />
const times = (n: number) => Array.from({ length: n }, (_, i) => i)
const Status = ({ children }: { children: React.ReactNode }) => <div role="status" aria-label="Loading">{children}</div>

export function RowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div style={{ padding: "0 24px" }}>
      {times(rows).map(i => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 0", borderBottom: "1px solid var(--c-rule)" }}>
          <Block style={{ width: 44, height: 44, borderRadius: 22, flexShrink: 0 }} />
          <span style={{ display: "grid", gap: 8, flexGrow: 1 }}>
            <Block style={{ width: `${62 - (i % 3) * 12}%`, height: 14, borderRadius: 7 }} />
            <Block style={{ width: `${38 - (i % 2) * 10}%`, height: 11, borderRadius: 6 }} />
          </span>
        </div>
      ))}
    </div>
  )
}

/** A page with a big title: explore, settings. */
export function TitlePageSkeleton({ title, search = false }: { title: string; search?: boolean }) {
  return (
    <Status>
      <div style={{ padding: "64px 24px 24px" }}>
        <p className="t-display" style={{ fontSize: 48 }}>{title}</p>
        {search && <Block style={{ height: 44, borderRadius: 22, marginTop: 24 }} />}
      </div>
      <RowsSkeleton />
    </Status>
  )
}

/** The friends page: title, search, a cover photo and its caption. */
export function FeedSkeleton({ title }: { title: string }) {
  return (
    <Status>
      <div style={{ padding: "64px 24px 20px" }}>
        <p className="t-display" style={{ fontSize: 48 }}>{title}</p>
        <Block style={{ height: 44, borderRadius: 22, marginTop: 24 }} />
      </div>
      <Block style={{ height: 360, margin: "0 12px" }} />
      <div style={{ display: "grid", gap: 12, padding: "18px 24px 30px" }}>
        <Block style={{ width: "40%", height: 11, borderRadius: 6 }} />
        <Block style={{ width: "70%", height: 34, borderRadius: 10 }} />
      </div>
      <RowsSkeleton rows={2} />
    </Status>
  )
}

/** A drink's or a place's page: a photo, a name, a few lines. */
export function PhotoPageSkeleton({ height = 400 }: { height?: number }) {
  return (
    <Status>
      <Block style={{ height, borderRadius: 0 }} />
      <div style={{ display: "grid", gap: 14, padding: "28px 24px" }}>
        <Block style={{ width: "36%", height: 12, borderRadius: 6 }} />
        <Block style={{ width: "74%", height: 42, borderRadius: 12 }} />
        <Block style={{ width: "50%", height: 13, borderRadius: 7 }} />
        <Block style={{ height: 52, borderRadius: 26, marginTop: 10 }} />
      </div>
    </Status>
  )
}

export function ProfileSkeleton() {
  return (
    <Status>
      <div style={{ padding: "54px 16px 0" }}>
        <Block style={{ width: 90, height: 15, borderRadius: 8, margin: "0 auto 26px" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <Block style={{ width: 84, height: 84, borderRadius: 42, flexShrink: 0 }} />
          <Block style={{ flexGrow: 1, height: 34, borderRadius: 10 }} />
        </div>
        <Block style={{ width: 130, height: 15, borderRadius: 8, marginTop: 16 }} />
        <Block style={{ width: 200, height: 12, borderRadius: 6, marginTop: 10 }} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 3, padding: "70px 3px 0" }}>
        {times(6).map(i => <Block key={i} style={{ aspectRatio: "1" }} />)}
      </div>
    </Status>
  )
}

export function FormSkeleton() {
  return (
    <Status>
      <div style={{ display: "grid", gap: 30, padding: "104px 24px 0" }}>
        <Block style={{ height: 112 }} />
        {times(3).map(i => (
          <span key={i} style={{ display: "grid", gap: 12 }}>
            <Block style={{ width: 70, height: 11, borderRadius: 6 }} />
            <Block style={{ height: 40, borderRadius: 12 }} />
          </span>
        ))}
      </div>
    </Status>
  )
}
