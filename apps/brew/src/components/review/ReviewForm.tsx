"use client"

import { track } from "@niche/analytics"
import { useRef, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@niche/auth/client"
import { useDraft } from "@niche/ui/feel"
import { PhotoPicker, compressPhoto, type ReviewPhoto } from "@niche/ui/review"
import { ScorePicker } from "@niche/ui/score"
import { createReview, uploadReviewPhotos, upsertPlace } from "@niche/database"
import { SteamingCup } from "@/components/ui/Doodles"
import PlacePicker, { type PickedPlace } from "./PlacePicker"
import { APP_ID, HOME_PLACE_ID, formatScore } from "@/lib/brew"

const TASTING_NOTES = ["silky", "nutty", "bright", "chocolatey", "fruity", "floral", "bold", "smooth", "syrupy", "clean"] as const

// Drink types we recognise in the name, used for category (and the no-photo doodle).
const CATEGORIES = [
  "flat white", "pour over", "cold brew", "cortado", "cappuccino", "latte", "espresso",
  "americano", "macchiato", "mocha", "aeropress", "filter", "matcha", "gibraltar",
] as const

function inferCategory(drink: string) {
  const text = drink.toLowerCase()
  return CATEGORIES.find(c => text.includes(c)) ?? null
}

export interface RecentPlace extends PickedPlace { id: string }

export default function ReviewForm({ userId, recentPlaces, initialPlace, initialName }: {
  userId: string
  recentPlaces: RecentPlace[]
  initialPlace?: RecentPlace | null
  /** A café name to start with (from "add it" in Explore search). */
  initialName?: string
}) {
  const router = useRouter()
  const [photos, setPhotos] = useState<ReviewPhoto[]>([])
  const [drink, setDrink] = useState("")
  const [cafe, setCafe] = useState(initialPlace?.name ?? initialName ?? "")
  const [place, setPlace] = useState<PickedPlace | null>(initialPlace ?? null)
  const [atHome, setAtHome] = useState(false)
  const [score, setScore] = useState<number | null>(null)
  const [tags, setTags] = useState<string[]>([])
  const [note, setNote] = useState("")
  const [error, setErrorText] = useState<{ text: string; at: string | null } | null>(null)
  /** Says what's missing and takes you to it. */
  const setError = (text: string | null, at: string | null = null) => {
    setErrorText(text ? { text, at } : null)
    const field = at ? document.getElementById(at) : null
    field?.scrollIntoView({ block: "center", behavior: "smooth" })
    field?.focus({ preventScroll: true })
  }
  const [saving, startSaving] = useTransition()
  const openedAt = useRef(Date.now())

  // Left half-way? It's still here when you come back (not the photo: browsers won't keep it).
  const started = !!drink.trim() || !!note.trim() || score != null
  const draft = useDraft<{ drink: string; note: string; score: number | null; tags: string[]; where: string; place: PickedPlace | null; atHome: boolean }>("brew:draft", started ? { drink, note, score, tags, atHome, where: cafe, place } : null, kept => {
    setDrink(kept.drink); setNote(kept.note); setScore(kept.score); setTags(kept.tags); setAtHome(kept.atHome)
    // Coming from a café's page, that café wins.
    if (!initialPlace && !initialName) { setCafe(kept.where); setPlace(kept.place) }
  })
  const startOver = () => {
    draft.dismiss()
    setDrink(""); setNote(""); setScore(null); setTags([]); setAtHome(false)
    if (!initialPlace) { setCafe(""); setPlace(null) }
  }

  const toggleTag = (t: string) => setTags(prev => (prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]))

  const submit = () => {
    if (!drink.trim()) { setError("What did you drink?", "drink"); return }
    if (!atHome && !cafe.trim()) { setError("Where was it? Pick a café, or “at home”.", "cafe"); return }
    if (score == null) { setError("How was it? Tap loved it, it was fine or not for me.", "how"); return }
    setError(null)

    startSaving(async () => {
      try {
        const supabase = createClient()

        let imageUrls: string[] = []
        if (photos.length > 0) {
          imageUrls = await uploadReviewPhotos(supabase, { app_id: APP_ID, user_id: userId, photos: await Promise.all(photos.map(p => compressPhoto(p.file!))) })
        }

        // A picked café keeps its address and map position; a typed name is
        // saved as-is (and matched by name next time).
        const typedName = cafe.trim()
        const chosen: PickedPlace = atHome
          ? { name: "Brewed at home", address: "", city: "home", state: "home", country: "", lat: 0, lng: 0, google_place_id: HOME_PLACE_ID }
          : place && place.name === typedName
            ? place
            : { name: typedName, address: "", city: "", state: "", country: "", lat: 0, lng: 0, google_place_id: null }

        const saved = await upsertPlace(supabase, {
          app_id: APP_ID,
          ...chosen,
          foursquare_id: null,
          cover_image_url: null,
        })

        const review = await createReview(supabase, {
          app_id: APP_ID,
          user_id: userId,
          place_id: saved.id,
          score,
          category: inferCategory(drink),
          item_name: drink.trim(),
          note: note.trim() || null,
          tags,
          image_urls: imageUrls,
        })

        track("cup_logged", {
          has_photo: imageUrls.length > 0,
          at_home: atHome,
          picked_place: !!chosen.google_place_id && !atHome,
          seconds_to_log: Math.round((Date.now() - openedAt.current) / 1000),
        })

        draft.clear()
        router.replace(`/review/${review.id}?logged=1`)
        router.refresh()
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong. Try again.")
      }
    })
  }

  return (
    <form onSubmit={e => { e.preventDefault(); submit() }} style={{ paddingBottom: 120 }}>
      <header style={{ display: "grid", gridTemplateColumns: "44px 1fr 44px", alignItems: "center", padding: "44px 12px 8px" }}>
        <Link href="/" aria-label="Cancel" style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2 2 L12 12M12 2 L2 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        </Link>
        <h1 className="t-label" style={{ textAlign: "center", letterSpacing: "0.16em" }}>a new cup</h1>
      </header>

      {draft.restored && (
        <p className="t-meta rise" style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 8 }}>
          picked up where you left off ·
          <button type="button" onClick={startOver} style={{ minHeight: 32, padding: 0, background: "none", border: "none", color: "inherit", fontSize: 13, textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer" }}>start over</button>
        </p>
      )}

      <div style={{ margin: "8px 12px 0" }}>
        <PhotoPicker id="photo" photos={photos} onChange={setPhotos} size={112} disabled={saving} empty={
          <span style={{
            height: 112, display: "flex", alignItems: "center", gap: 18, padding: "0 24px",
            background: "var(--c-paper)", border: "1.5px dashed var(--c-rule)", borderRadius: 2,
          }}>
            <SteamingCup size={72} />
            <span style={{ display: "grid", gap: 3 }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>add a photo</span>
              <span className="t-meta">optional, but it makes the page</span>
            </span>
          </span>
        } />
      </div>

      <section style={{ display: "flex", flexDirection: "column", gap: 28, padding: "26px 24px 0" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <label htmlFor="drink" className="t-label">what</label>
          <input id="drink" value={drink} onChange={e => setDrink(e.target.value)} placeholder="flat white" autoComplete="off"
            className="line-input" style={{ height: 56, fontFamily: "var(--font-display)", fontWeight: 300, fontSize: 38 }} />
          {error?.at === "drink" && <p role="alert" className="rise" style={{ paddingTop: 6, fontSize: 14, fontWeight: 600 }}>{error.text}</p>}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <label htmlFor="cafe" className="t-label">where</label>
          {atHome ? (
            <p style={{ height: 44, display: "flex", alignItems: "center", borderBottom: "1px solid var(--c-rule)", fontSize: 17 }}>at home</p>
          ) : (
            <PlacePicker id="cafe" query={cafe} place={place}
              onQueryChange={q => { setCafe(q); if (place && q !== place.name) setPlace(null) }}
              onPick={p => { setAtHome(false); setPlace(p); setCafe(p.name) }} />
          )}
          {error?.at === "cafe" && <p role="alert" className="rise" style={{ paddingTop: 6, fontSize: 14, fontWeight: 600 }}>{error.text}</p>}
          <div style={{ display: "flex", gap: 8, overflowX: "auto" }}>
            <button type="button" className="pill" aria-pressed={atHome} onClick={() => setAtHome(h => !h)}>at home</button>
            {recentPlaces.map(p => (
              <button key={p.id} type="button" className="pill" aria-pressed={!atHome && cafe === p.name}
                onClick={() => { setAtHome(false); setPlace(p); setCafe(p.name) }}>{p.name}</button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
            <span id="how" tabIndex={-1} style={{ outline: "none" }}><span id="score-label" className="t-label">how was it?</span></span>
            {score != null && <span key={score} className="t-score pop" style={{ fontSize: 64, lineHeight: 0.8 }} aria-live="polite">{formatScore(score)}</span>}
          </div>
          <ScorePicker value={score} onChange={setScore} />
          {error?.at === "how" && <p role="alert" className="rise" style={{ paddingTop: 6, fontSize: 14, fontWeight: 600 }}>{error.text}</p>}
        </div>

        <fieldset style={{ border: "none", display: "flex", flexDirection: "column", gap: 10 }}>
          <legend className="t-label" style={{ marginBottom: 10 }}>tasted like</legend>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {TASTING_NOTES.map(t => (
              <button key={t} type="button" className="pill" aria-pressed={tags.includes(t)} onClick={() => toggleTag(t)}>{t}</button>
            ))}
          </div>
        </fieldset>

        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <label htmlFor="note" className="t-label">a note to future you</label>
          <textarea id="note" rows={2} value={note} maxLength={500} onChange={e => setNote(e.target.value)} placeholder="what made it good?"
            className="line-input" style={{ padding: "8px 0", fontFamily: "var(--font-hand)", fontSize: 24, lineHeight: 1.2, resize: "none" }} />
        </div>

        {error && !error.at && <p role="alert" style={{ fontSize: 14, fontWeight: 600 }}>{error.text}</p>}
      </section>

      <div style={{
        position: "fixed", left: "50%", bottom: 0, transform: "translateX(-50%)", width: "100%", maxWidth: 430,
        padding: "14px 24px max(30px, env(safe-area-inset-bottom))", background: "var(--c-bg)", borderTop: "1px solid var(--c-rule)",
      }}>
        <button type="submit" disabled={saving} className="btn btn-primary" style={{ width: "100%" }}>
          {saving ? "logging…" : "log this cup"}
        </button>
      </div>
    </form>
  )
}
