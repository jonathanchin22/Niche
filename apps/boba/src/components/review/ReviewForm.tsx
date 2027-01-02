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
import type { BobaIceLevel, BobaSugarLevel, BobaTasteAttributes } from "@niche/shared-types"
import { BobaCup } from "@/components/ui/Doodles"
import PlacePicker, { type PickedPlace } from "./PlacePicker"
import ToppingPicker from "./ToppingPicker"
import { useShopMenu } from "./useShopMenu"
import { APP_ID, ICE_LEVELS, SUGAR_LEVELS, formatScore, iceLabel, inferDrinkType } from "@/lib/boba"

const TASTING_NOTES = ["creamy", "chewy", "fruity", "floral", "rich", "light", "not too sweet", "refreshing"] as const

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
  const [shopQuery, setShopQuery] = useState(initialPlace?.name ?? initialName ?? "")
  const [place, setPlace] = useState<PickedPlace | null>(initialPlace ?? null)
  const [score, setScore] = useState<number | null>(null)
  const [sugar, setSugar] = useState<BobaSugarLevel | null>(null)
  const [ice, setIce] = useState<BobaIceLevel | null>(null)
  const [toppings, setToppings] = useState<string[]>([])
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
  const draft = useDraft<{ drink: string; note: string; score: number | null; tags: string[]; where: string; place: PickedPlace | null; sugar: BobaSugarLevel | null; ice: BobaIceLevel | null; toppings: string[] }>("boba:draft", started ? { drink, note, score, tags, sugar, ice, toppings, where: shopQuery, place } : null, kept => {
    setDrink(kept.drink); setNote(kept.note); setScore(kept.score); setTags(kept.tags); setSugar(kept.sugar); setIce(kept.ice); setToppings(kept.toppings)
    // Coming from a shop's page, that shop wins.
    if (!initialPlace && !initialName) { setShopQuery(kept.where); setPlace(kept.place) }
  })
  const startOver = () => {
    draft.dismiss()
    setDrink(""); setNote(""); setScore(null); setTags([]); setSugar(null); setIce(null); setToppings([])
    if (!initialPlace) { setShopQuery(""); setPlace(null) }
  }

  const pickPlace = (p: PickedPlace) => { setPlace(p); setShopQuery(p.name) }
  const toggleTag = (t: string) => setTags(tags.includes(t) ? tags.filter(x => x !== t) : [...tags, t])

  const menu = useShopMenu(place)
  const needle = drink.trim().toLowerCase()
  const drinkIdeas = menu.drinks.filter(d => d.toLowerCase() !== needle && d.toLowerCase().includes(needle))

  const submit = () => {
    if (!drink.trim()) { setError("What did you order?", "drink"); return }
    const typedName = shopQuery.trim()
    if (!place && !typedName) { setError("Where was it? Search for the shop, or type its name.", "shop"); return }
    if (score == null) { setError("How was it? Tap loved it, it was fine or not for me.", "how"); return }
    setError(null)

    startSaving(async () => {
      try {
        const supabase = createClient()

        let imageUrls: string[] = []
        if (photos.length > 0) {
          imageUrls = await uploadReviewPhotos(supabase, { app_id: APP_ID, user_id: userId, photos: await Promise.all(photos.map(p => compressPhoto(p.file!))) })
        }

        // A typed name that wasn't picked from search is saved as-is (deduped by name).
        const chosen: PickedPlace = place && place.name === typedName
          ? place
          : { name: typedName, address: "", city: "", state: "", lat: 0, lng: 0, google_place_id: null }

        const saved = await upsertPlace(supabase, {
          app_id: APP_ID,
          ...chosen,
          country: "US",
          foursquare_id: null,
          cover_image_url: null,
        })

        const drinkType = inferDrinkType(drink)
        const review = await createReview(supabase, {
          app_id: APP_ID,
          user_id: userId,
          place_id: saved.id,
          score,
          category: drinkType,
          item_name: drink.trim(),
          note: note.trim() || null,
          tags,
          image_urls: imageUrls,
          toppings,
          // Only what was actually picked — no invented defaults.
          taste_attributes: sugar != null || ice || drinkType
            ? ({
                ...(drinkType ? { drink_type: drinkType } : {}),
                ...(sugar != null ? { sugar_level: sugar } : {}),
                ...(ice ? { ice_level: ice } : {}),
              } as BobaTasteAttributes)
            : null,
        })

        track("cup_logged", {
          has_photo: imageUrls.length > 0,
          picked_place: !!chosen.google_place_id,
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
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2 2 L12 12M12 2 L2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </Link>
        <h1 className="t-label" style={{ textAlign: "center" }}>a new sip</h1>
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
            background: "var(--c-paper)", border: "1.5px dashed var(--c-rule)", borderRadius: 24,
          }}>
            <BobaCup size={72} />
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
          <input id="drink" value={drink} onChange={e => setDrink(e.target.value)} placeholder="brown sugar milk tea" autoComplete="off"
            className="line-input" style={{ height: 56, fontFamily: "var(--font-display)", fontSize: 32 }} />
          {error?.at === "drink" && <p role="alert" className="rise" style={{ paddingTop: 6, fontSize: 14, fontWeight: 600 }}>{error.text}</p>}
          {drinkIdeas.length > 0 && (
            <div role="group" aria-label={`Logged at ${place?.name}`} style={{ display: "flex", gap: 8, overflowX: "auto", paddingTop: 8 }}>
              {drinkIdeas.map(d => <button key={d} type="button" className="pill" onClick={() => setDrink(d)}>{d}</button>)}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10, position: "relative" }}>
          <label htmlFor="shop" className="t-label">where</label>
          <PlacePicker id="shop" query={shopQuery} place={place}
            onQueryChange={q => { setShopQuery(q); if (place && q !== place.name) setPlace(null) }}
            onPick={pickPlace} />
          {error?.at === "shop" && <p role="alert" className="rise" style={{ paddingTop: 6, fontSize: 14, fontWeight: 600 }}>{error.text}</p>}
          {recentPlaces.length > 0 && (
            <div style={{ display: "flex", gap: 8, overflowX: "auto" }}>
              {recentPlaces.map(p => (
                <button key={p.id} type="button" className="pill" aria-pressed={place?.name === p.name} onClick={() => pickPlace(p)}>{p.name}</button>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
            <span id="how" tabIndex={-1} style={{ outline: "none" }}><span id="score-label" className="t-label">how was it?</span></span>
            {score != null && <span key={score} className="t-score pop" style={{ fontSize: 62, lineHeight: 0.8 }} aria-live="polite">{formatScore(score)}</span>}
          </div>
          <ScorePicker value={score} onChange={setScore} />
          {error?.at === "how" && <p role="alert" className="rise" style={{ paddingTop: 6, fontSize: 14, fontWeight: 600 }}>{error.text}</p>}
        </div>

        <fieldset style={{ border: "none", display: "flex", flexDirection: "column", gap: 10 }}>
          <legend className="t-label" style={{ marginBottom: 10 }}>sugar</legend>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 6 }}>
            {SUGAR_LEVELS.map(s => (
              <button key={s} type="button" className="pill" aria-pressed={sugar === s} onClick={() => setSugar(sugar === s ? null : s)}
                style={{ justifyContent: "center", padding: 0 }}>{s}%</button>
            ))}
          </div>
        </fieldset>

        <fieldset style={{ border: "none", display: "flex", flexDirection: "column", gap: 10 }}>
          <legend className="t-label" style={{ marginBottom: 10 }}>ice</legend>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {ICE_LEVELS.map(i => (
              <button key={i} type="button" className="pill" aria-pressed={ice === i} onClick={() => setIce(ice === i ? null : i)}>{iceLabel(i)}</button>
            ))}
          </div>
        </fieldset>

        <ToppingPicker shopName={place?.name ?? null} shopToppings={menu.toppings} value={toppings} onChange={setToppings} />

        <fieldset style={{ border: "none", display: "flex", flexDirection: "column", gap: 10 }}>
          <legend className="t-label" style={{ marginBottom: 10 }}>tasted</legend>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {TASTING_NOTES.map(t => (
              <button key={t} type="button" className="pill" aria-pressed={tags.includes(t)} onClick={() => toggleTag(t)}>{t}</button>
            ))}
          </div>
        </fieldset>

        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <label htmlFor="note" className="t-label">a note to future you</label>
          <textarea id="note" rows={2} value={note} maxLength={500} onChange={e => setNote(e.target.value)} placeholder="would you order it again?"
            className="line-input" style={{ padding: "8px 0", fontFamily: "var(--font-hand)", fontSize: 24, lineHeight: 1.2, resize: "none" }} />
        </div>

        {error && !error.at && <p role="alert" style={{ fontSize: 14, fontWeight: 600 }}>{error.text}</p>}
      </section>

      <div style={{
        position: "fixed", left: "50%", bottom: 0, transform: "translateX(-50%)", width: "100%", maxWidth: 430,
        padding: "14px 24px max(30px, env(safe-area-inset-bottom))", background: "var(--c-bg)", borderTop: "1px solid var(--c-rule)",
      }}>
        <button type="submit" disabled={saving} className="btn btn-primary" style={{ width: "100%" }}>
          {saving ? "logging…" : "log this boba"}
        </button>
      </div>
    </form>
  )
}
