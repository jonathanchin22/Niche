import Link from "next/link"
import BackButton from "@/components/ui/BackButton"
import { PourOver } from "@/components/ui/Doodles"
import { CupTile, PlusIcon, SectionHeading } from "@/components/ui/Primitives"
import { formatScore, isHomePlace, type Cup, type Profile } from "@/lib/brew"
import { PALATE_MIN_CUPS, pluralStyle, sharedLoves, type Palate, type Suggestion } from "@/lib/palate"
import TrackView from "./TrackView"

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * Someone's palate, read from their own cups: what their best cups taste
 * like, what they order, where they drink best and how they score. On your
 * own palate it ends with friends' cups that match it; on a friend's, with
 * what you both love.
 */
export default function PalateView({ profile, palate, isOwn, viewerPalate, suggestions, suggestionsFrom, followsAnyone }: {
  profile: Profile
  palate: Palate<Cup>
  isOwn: boolean
  /** The viewer's palate, when looking at someone else's. */
  viewerPalate?: Palate<Cup>
  suggestions?: Suggestion<Cup>[]
  suggestionsFrom?: "friends" | "community"
  followsAnyone?: boolean
}) {
  const you = isOwn ? "you" : "they"
  const your = isOwn ? "your" : "their"
  const name = profile.display_name || profile.username

  return (
    <div>
      <TrackView ready={palate.ready} own={isOwn} cups={palate.cups} />
      <div style={{ display: "grid", gridTemplateColumns: "44px 1fr 44px", alignItems: "center", padding: "40px 6px 0" }}>
        <BackButton fallback={isOwn ? "/profile" : `/profile/${profile.username}`} />
        <span style={{ textAlign: "center", fontSize: 16, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {isOwn ? "your palate" : profile.username}
        </span>
        <span />
      </div>

      <header style={{ padding: "28px 24px 0", display: "flex", flexDirection: "column", gap: 12 }}>
        <p className="t-label">{isOwn ? "your palate" : `${name}’s palate`}</p>
        <h1 className="t-display" style={{ fontSize: palate.headline && palate.headline.length > 26 ? 44 : 52, overflowWrap: "anywhere" }}>
          {palate.ready ? `${palate.headline ?? "all over the map"}.` : "still brewing."}
        </h1>
        {palate.ready && (
          <p className="t-meta" style={{ fontSize: 14, lineHeight: 1.5 }}>
            Read from {isOwn ? "your" : "their"} {plural(palate.cups, "cup")}{palate.cups >= 60 ? " (the latest 60)" : ""}. It shifts as {you} log.
          </p>
        )}
      </header>

      {!palate.ready && <Forming palate={palate} isOwn={isOwn} name={name} />}

      {palate.ready && (
        <>
          <Notes palate={palate} isOwn={isOwn} />
          <Styles palate={palate} your={your} />
          <Places palate={palate} you={you} />
          <Scoring palate={palate} isOwn={isOwn} />
          {palate.top && <NumberOne cup={palate.top} your={your} />}
          {isOwn
            ? <Suggestions suggestions={suggestions ?? []} from={suggestionsFrom ?? "friends"} followsAnyone={!!followsAnyone} />
            : viewerPalate && <Together palate={palate} viewer={viewerPalate} name={name} username={profile.username} />}
        </>
      )}

      {isOwn && palate.cups > 0 && palate.noteCoverage < 0.5 && (
        <p className="t-meta" style={{ fontSize: 13, lineHeight: 1.5, margin: "32px 24px 0", paddingTop: 16, borderTop: "1px solid var(--c-rule)" }}>
          <span className="t-label" style={{ display: "block", marginBottom: 4 }}>sharper with notes</span>
          Only {Math.round(palate.noteCoverage * 100)}% of your cups have tasting notes. Tap a few under “tasted like” when you log — they’re what your palate is read from.
        </p>
      )}
    </div>
  )
}

function Forming({ palate, isOwn, name }: { palate: Palate<Cup>; isOwn: boolean; name: string }) {
  return (
    <section style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, padding: "24px 32px 0", textAlign: "center" }}>
      <PourOver size={120} />
      <div role="img" aria-label={`${palate.cups} of ${PALATE_MIN_CUPS} cups logged`} style={{ display: "flex", gap: 8 }}>
        {Array.from({ length: PALATE_MIN_CUPS }, (_, i) => (
          <span key={i} style={{
            width: 12, height: 12, borderRadius: 6, border: "1.5px solid var(--c-ink)",
            background: i < palate.cups ? "var(--c-ink)" : "transparent",
          }} />
        ))}
      </div>
      <p style={{ fontSize: 15, lineHeight: 1.5, maxWidth: 320 }}>
        {isOwn
          ? <>Log {plural(palate.toGo, "more cup")} and your palate takes shape: the notes on your best cups, your go-to order, where you drink best.</>
          : <>{name} needs {plural(palate.toGo, "more cup")} before there’s a palate to read.</>}
      </p>
      {isOwn && (
        <Link href="/log" className="btn btn-primary btn-sm" style={{ marginTop: 4 }}>
          <PlusIcon size={14} />log a cup
        </Link>
      )}
    </section>
  )
}

function Notes({ palate, isOwn }: { palate: Palate<Cup>; isOwn: boolean }) {
  const max = Math.max(1, ...palate.loves.map(l => l.count))
  const others = palate.notes.filter(n => !palate.loves.some(l => l.note === n.note) && !palate.misses.some(m => m.note === n.note))
  return (
    <>
      <SectionHeading>{isOwn ? "your best cups taste" : "their best cups taste"}</SectionHeading>
      <section style={{ padding: "0 24px" }}>
        {palate.loves.length === 0 ? (
          <p className="t-meta" style={{ fontSize: 14, lineHeight: 1.5 }}>
            {palate.notes.length === 0
              ? (isOwn ? "No tasting notes yet. Add a few when you log and this fills in." : "No tasting notes on their cups yet.")
              : "No clear pattern in the notes yet. A few more cups will tell."}
          </p>
        ) : (
          <ul style={{ listStyle: "none" }}>
            {palate.loves.map(l => (
              <li key={l.note} style={{ padding: "12px 0", borderBottom: "1px solid var(--c-rule)" }}>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
                  <span className="t-title" style={{ fontSize: 26 }}>{l.note}</span>
                  <span className="t-meta" style={{ fontSize: 12 }}>{plural(l.count, "cup")} · avg {formatScore(l.avg)}</span>
                </div>
                <div aria-hidden="true" style={{ height: 2, background: "var(--c-rule)", marginTop: 8 }}>
                  <div style={{ height: 2, width: `${Math.round((l.count / max) * 100)}%`, background: "var(--c-ink)" }} />
                </div>
              </li>
            ))}
          </ul>
        )}

        {palate.misses.length > 0 && (
          <p style={{ fontSize: 14, lineHeight: 1.5, marginTop: 16 }}>
            <span className="t-label" style={{ display: "block", marginBottom: 4 }}>less {isOwn ? "your" : "their"} thing</span>
            {palate.misses.map((m, i) => (
              <span key={m.note}>
                {i > 0 && "; "}<em className="t-title" style={{ fontSize: 18 }}>{m.note}</em> cups average {formatScore(m.avg)}
              </span>
            ))}
            , below {isOwn ? "your" : "their"} usual {formatScore(palate.scoring?.avg)}.
          </p>
        )}

        {others.length > 0 && (
          <p style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 16 }}>
            <span className="t-label" style={{ marginRight: 2 }}>also noted</span>
            {others.slice(0, 6).map(n => <span key={n.note} className="tag">{n.note}</span>)}
          </p>
        )}
      </section>
    </>
  )
}

function Styles({ palate, your }: { palate: Palate<Cup>; your: string }) {
  const styles = palate.styles.slice(0, 4)
  if (styles.length === 0) return null
  return (
    <>
      <SectionHeading>{`what ${your === "your" ? "you" : "they"} order`}</SectionHeading>
      <ul style={{ listStyle: "none", padding: "0 24px" }}>
        {styles.map((s, i) => {
          const marks = [i === 0 && styles.length > 1 ? "go-to" : null, palate.bestStyle?.style === s.style && styles.length > 1 ? "rated highest" : null].filter(Boolean)
          return (
            <li key={s.style} style={{ display: "flex", alignItems: "baseline", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--c-rule)" }}>
              <span style={{ flexGrow: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
                <span className="t-title" style={{ fontSize: 22 }}>{pluralStyle(s.style)}</span>
                {marks.length > 0 && <span className="t-label">{marks.join(" · ")}</span>}
              </span>
              <span style={{ fontSize: 12, color: "var(--c-mid)" }}>{plural(s.count, "cup")}</span>
              <span className="t-score" style={{ fontSize: 22, width: 40, textAlign: "right" }}>{formatScore(s.avg)}</span>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Places({ palate, you }: { palate: Palate<Cup>; you: string }) {
  const { bestPlace, home, out } = palate
  const both = home && out
  if (!bestPlace && !both) return null
  return (
    <>
      <SectionHeading>{`where ${you} drink best`}</SectionHeading>
      <section style={{ padding: "0 24px", display: "flex", flexDirection: "column", gap: 12 }}>
        {bestPlace && (
          <Link href={`/place/${bestPlace.id}`} style={{ display: "flex", alignItems: "baseline", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--c-rule)" }}>
            <span style={{ flexGrow: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
              <span className="t-title" style={{ fontSize: 24 }}>{bestPlace.name}</span>
              <span className="t-meta" style={{ fontSize: 12 }}>{plural(bestPlace.count, "cup")} there</span>
            </span>
            <span className="t-score" style={{ fontSize: 30 }}>{formatScore(bestPlace.avg)}</span>
          </Link>
        )}
        {both && (
          <p style={{ fontSize: 14, lineHeight: 1.5 }}>
            {home.avg === out.avg
              ? <>Home or out, {you} score the same: {formatScore(home.avg)}.</>
              : <>At home {you} average <strong>{formatScore(home.avg)}</strong> over {plural(home.count, "cup")}; at cafés, <strong>{formatScore(out.avg)}</strong>.{" "}
                {home.avg > out.avg ? "The home setup is winning." : "The cafés are winning."}</>}
          </p>
        )}
      </section>
    </>
  )
}

const SCORING_LINES = {
  generous: { own: "Generous. Most of your cups clear an 8.", theirs: "Generous. Most of their cups clear an 8." },
  measured: { own: "Measured. An 8 from you means something.", theirs: "Measured. An 8 from them means something." },
  tough: { own: "A tough critic. A 7 from you is high praise.", theirs: "A tough critic. A 7 from them is high praise." },
} as const

function Scoring({ palate, isOwn }: { palate: Palate<Cup>; isOwn: boolean }) {
  const s = palate.scoring
  if (!s) return null
  return (
    <>
      <SectionHeading>{isOwn ? "how you score" : "how they score"}</SectionHeading>
      <section style={{ padding: "0 24px", display: "flex", alignItems: "center", gap: 18 }}>
        <span className="t-score" style={{ fontSize: 64 }} aria-label={`average ${formatScore(s.avg)}`}>{formatScore(s.avg)}</span>
        <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 15, lineHeight: 1.4 }}>{SCORING_LINES[s.kind][isOwn ? "own" : "theirs"]}</span>
          <span className="t-meta" style={{ fontSize: 12 }}>average · from {formatScore(s.low)} to {formatScore(s.high)}</span>
        </span>
      </section>
    </>
  )
}

function NumberOne({ cup, your }: { cup: Cup; your: string }) {
  const name = cup.item_name ?? cup.category ?? "a cup"
  return (
    <>
      <SectionHeading>{`${your} no. 1`}</SectionHeading>
      <section style={{ padding: "0 24px", display: "grid", gridTemplateColumns: "112px 1fr", gap: 16, alignItems: "center" }}>
        <div style={{ aspectRatio: "1" }}><CupTile review={cup} /></div>
        <Link href={`/review/${cup.id}`} style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
          <span className="t-title" style={{ fontSize: 24 }}>{name}</span>
          <span className="t-meta" style={{ fontSize: 13 }}>{isHomePlace(cup.place) ? "at home" : cup.place?.name ?? ""}</span>
          {(cup.tags ?? []).length > 0 && <span className="t-meta" style={{ fontSize: 12 }}>{(cup.tags ?? []).join(" · ")}</span>}
        </Link>
      </section>
    </>
  )
}

function Suggestions({ suggestions, from, followsAnyone }: { suggestions: Suggestion<Cup>[]; from: "friends" | "community"; followsAnyone: boolean }) {
  return (
    <>
      <SectionHeading aside={suggestions.length > 0 && from === "community" ? <span className="t-label">from around brew</span> : undefined}>
        you’d probably love
      </SectionHeading>
      <section style={{ padding: "0 24px" }}>
        {suggestions.length === 0 ? (
          <p className="t-meta" style={{ fontSize: 14, lineHeight: 1.5 }}>
            {followsAnyone
              ? "Nothing from your friends matches your palate yet. When one of them loves a cup with your notes, it shows up here."
              : <>Follow a few people and their best cups that match your palate show up here. <Link href="/friends" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>Find friends</Link></>}
          </p>
        ) : (
          <ul style={{ listStyle: "none" }}>
            {suggestions.map(({ cup, shared }) => (
              <li key={cup.id} style={{ display: "grid", gridTemplateColumns: "72px 1fr", gap: 14, alignItems: "center", padding: "12px 0", borderBottom: "1px solid var(--c-rule)" }}>
                <div style={{ width: 72, height: 72 }}><CupTile review={cup} chip={false} /></div>
                <Link href={`/review/${cup.id}`} style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                  <span className="t-title" style={{ fontSize: 20 }}>{cup.item_name ?? cup.category ?? "a cup"}</span>
                  <span className="t-meta" style={{ fontSize: 12 }}>
                    {cup.place?.name ?? ""}{cup.user?.username ? ` · ${cup.user.username} gave it ${formatScore(cup.score)}` : ""}
                  </span>
                  <span style={{ fontSize: 13 }}>{shared.join(" · ")}, like your best cups</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function Together({ palate, viewer, name, username }: { palate: Palate<Cup>; viewer: Palate<Cup>; name: string; username: string }) {
  const ranked = <Link href={`/profile/${username}?tab=ranked`} style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>{name}’s ranked list</Link>
  if (!viewer.ready) {
    return (
      <>
        <SectionHeading>you two</SectionHeading>
        <p className="t-meta" style={{ fontSize: 14, lineHeight: 1.5, padding: "0 24px" }}>
          Log {plural(Math.max(1, viewer.toGo), "more cup")} and you’ll see how your palate compares with {name}’s. <Link href="/log" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>Log a cup</Link>
        </p>
      </>
    )
  }
  const shared = sharedLoves(viewer, palate)
  const yours = viewer.loves.map(l => l.note).filter(n => !shared.includes(n))
  const theirs = palate.loves.map(l => l.note).filter(n => !shared.includes(n))
  return (
    <>
      <SectionHeading>you two</SectionHeading>
      <section style={{ padding: "0 24px", display: "flex", flexDirection: "column", gap: 10 }}>
        {shared.length > 0 && (
          <p style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
            <span className="t-label" style={{ marginRight: 2 }}>you both love</span>
            {shared.map(n => <span key={n} className="tag" style={{ color: "var(--c-ink)", borderColor: "var(--c-ink)" }}>{n}</span>)}
          </p>
        )}
        <p style={{ fontSize: 14, lineHeight: 1.5 }}>
          {shared.length === 0 && yours.length > 0 && theirs.length > 0
            ? <>Different palates: you lean {yours.slice(0, 2).join(", ")}; {name} leans {theirs.slice(0, 2).join(", ")}. {ranked} is a good place to try something new.</>
            : shared.length > 0
              ? <>The top of {ranked} is a safe bet for you.</>
              : <>Not enough tasting notes between you to compare yet.</>}
        </p>
      </section>
    </>
  )
}
