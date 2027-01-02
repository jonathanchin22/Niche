"use client"

import { track } from "@niche/analytics"
import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@niche/auth/client"
import { addReviewComment, cheerReview, deleteReview, getReviewComments, saveReview, uncheerReview, unsaveReview, removeReviewPhotos, updateReview, uploadReviewPhotos, upsertPlace } from "@niche/database"
import { ConfirmSheet } from "@niche/ui/feel"
import { compressPhoto, type ReviewPhoto } from "@niche/ui/review"
import EditMine, { type MyEdit } from "@/components/review/EditMine"
import { Avatar, BookmarkIcon, CheersIcon } from "@/components/ui/Primitives"
import type { BobaTasteAttributes } from "@niche/shared-types"
import { APP_ID, inferDrinkType, timeAgo, type CupComment } from "@/lib/boba"
import { tasteOf } from "@/lib/order"

interface Props {
  reviewId: string
  userId: string
  isOwn: boolean
  /** What its author can change. */
  editable: MyEdit
  /** What's saved about the order, including what the edit form doesn't show. */
  taste: Partial<BobaTasteAttributes> | null
  photos: string[]
  shareTitle: string
  initialCheers: number
  initialCheered: boolean
  initialSaved: boolean
  initialComments: CupComment[]
}

export default function ReviewInteractions(props: Props) {
  const { reviewId, userId, isOwn } = props
  const [cheers, setCheers] = useState(props.initialCheers)
  const [cheered, setCheered] = useState(props.initialCheered)
  const [saved, setSaved] = useState(props.initialSaved)
  /** Newest first, right under the box you type in. */
  const [comments, setComments] = useState<CupComment[]>(() => [...props.initialComments].reverse())
  const [draft, setDraft] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [sendError, setSendError] = useState(false)
  const [sending, startSending] = useTransition()
  const [deleting, setDeleting] = useState(false)
  // What you just switched on gives a little jump.
  const [popped, setPopped] = useState<"cheers" | "saved" | null>(null)
  const [copied, setCopied] = useState(false)
  const [editing, setEditing] = useState(false)
  const router = useRouter()

  // Optimistic toggles; roll back if the write fails.
  const toggleCheers = async () => {
    const next = !cheered
    setCheered(next); setCheers(c => c + (next ? 1 : -1)); setError(null); setPopped(next ? "cheers" : null)
    try {
      const supabase = createClient()
      if (next) await cheerReview(supabase, { review_id: reviewId, user_id: userId })
      if (next) track("cheer_sent")
      else await uncheerReview(supabase, { review_id: reviewId, user_id: userId })
    } catch {
      setCheered(!next); setCheers(c => c + (next ? -1 : 1)); setError("Couldn’t save that. Try again.")
    }
  }

  const toggleSaved = async () => {
    const next = !saved
    setSaved(next); setError(null); setPopped(next ? "saved" : null)
    try {
      const supabase = createClient()
      if (next) await saveReview(supabase, { review_id: reviewId, user_id: userId })
      if (next) track("cup_saved")
      else await unsaveReview(supabase, { review_id: reviewId, user_id: userId })
    } catch {
      setSaved(!next); setError("Couldn’t save that. Try again.")
    }
  }

  const share = async () => {
    const url = window.location.href
    if (navigator.share) await navigator.share({ title: props.shareTitle, url }).catch(() => {})
    else {
      await navigator.clipboard?.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const saveEdit = async (changes: Partial<MyEdit>, photos: ReviewPhoto[] | null) => {
    const supabase = createClient()
    let image_urls: string[] | undefined
    if (photos) {
      const added = photos.flatMap(p => (p.file ? [p.file] : []))
      const urls = await uploadReviewPhotos(supabase, { app_id: APP_ID, user_id: userId, photos: await Promise.all(added.map(f => compressPhoto(f))) })
      image_urls = photos.map(p => (p.file ? urls[added.indexOf(p.file)]! : p.url))
    }
    const { place, item_name, score, note, tags, toppings } = changes
    const now = { ...props.editable, ...changes }
    const kind = changes.item_name ? inferDrinkType(changes.item_name) : props.taste?.drink_type ?? null
    const reordered = "sugar" in changes || "ice" in changes || !!changes.item_name
    const updates = {
      item_name, score, note, tags, toppings,
      ...(changes.item_name ? { category: kind } : {}),
      ...(reordered ? { taste_attributes: tasteOf(props.taste, { sugar: now.sugar, ice: now.ice, kind }) } : {}),
      ...(place ? { place_id: (await upsertPlace(supabase, { app_id: APP_ID, ...place, foursquare_id: null, cover_image_url: null })).id } : {}),
    }
    await updateReview(supabase, { review_id: reviewId, user_id: userId, updates: { ...updates, ...(image_urls ? { image_urls } : {}) } })
    if (image_urls) await removeReviewPhotos(supabase, { user_id: userId, urls: props.photos.filter(url => !image_urls.includes(url)) }).catch(() => {})
    track("cup_edited", { score_changed: changes.score != null, note_changed: "note" in changes, place_changed: !!place })
    router.refresh()
  }

  const remove = async () => {
    await deleteReview(createClient(), { review_id: reviewId, user_id: userId })
    track("cup_deleted")
    router.replace("/profile")
    router.refresh()
  }

  // Shows at once; if it can't be posted, the words go back in the box.
  const send = () => {
    const body = draft.trim()
    if (!body) return
    const mine: CupComment = { id: "sending", body, created_at: new Date().toISOString(), user_id: userId, user: null }
    setDraft("")
    setSendError(false)
    setComments(list => [mine, ...list])
    startSending(async () => {
      const supabase = createClient()
      try {
        await addReviewComment(supabase, { review_id: reviewId, user_id: userId, body })
        track("comment_sent")
      } catch {
        setComments(list => list.filter(c => c !== mine))
        setDraft(body)
        setSendError(true)
        return
      }
      const fresh = await getReviewComments(supabase, { review_id: reviewId }).catch(() => null)
      if (fresh) setComments(fresh as CupComment[])
    })
  }

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 52px", gap: 10, padding: "24px 24px 0" }}>
        <button type="button" aria-pressed={cheered} onClick={toggleCheers} className={`btn ${cheered ? "btn-primary" : "btn-secondary"}`} style={{ padding: 0 }}>
          <span className={popped === "cheers" ? "pop" : undefined} style={{ display: "inline-flex" }}><CheersIcon /></span> cheers{cheers > 0 ? ` · ${cheers}` : ""}
        </button>
        {isOwn ? (
          <button type="button" aria-expanded={editing} onClick={() => setEditing(e => !e)} className="btn btn-secondary" style={{ padding: 0 }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2 14 L3 10.5 L11.5 2 L14 4.5 L5.5 13 Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
            edit
          </button>
        ) : (
          <button type="button" aria-pressed={saved} onClick={toggleSaved} className={`btn ${saved ? "btn-on" : "btn-secondary"}`} style={{ padding: 0 }}>
            <span className={popped === "saved" ? "pop" : undefined} style={{ display: "inline-flex" }}><BookmarkIcon filled={saved} /></span> {saved ? "on your list" : "want to try"}
          </button>
        )}
        <button type="button" aria-label="Share" onClick={share} className="btn btn-secondary" style={{ padding: 0 }}>
          <svg width="16" height="18" viewBox="0 0 16 18" fill="none" aria-hidden="true">
            <path d="M8 1 V12M3.5 5.5 L8 1 L12.5 5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M2 10 V17 H14 V10" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      {editing && <EditMine review={props.editable} photos={props.photos} onSave={saveEdit} onClose={() => setEditing(false)} />}
      {error && <p role="alert" className="t-meta" style={{ padding: "10px 24px 0" }}>{error}</p>}
      {copied && <p role="status" className="t-meta" style={{ padding: "10px 24px 0" }}>Link copied.</p>}

      <section style={{ padding: "32px 24px 56px" }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", paddingBottom: 12, borderBottom: "1px solid var(--c-rule)" }}>
          <h2 className="t-section">conversation</h2>
          <span className="t-label">{comments.length}</span>
        </div>
        {/* In the page, not pinned to the bottom: a pinned bar fights the phone's keyboard. */}
        <form onSubmit={e => { e.preventDefault(); send() }} style={{ display: "flex", gap: 8, alignItems: "center", padding: "16px 0 8px" }}>
          <label htmlFor="comment" className="sr-only">Add a comment</label>
          <input id="comment" className="field" value={draft} maxLength={500} autoComplete="off" enterKeyHint="send"
            placeholder={comments.length === 0 ? "be the first to say something…" : "say something nice…"} onChange={e => setDraft(e.target.value)} />
          <button type="submit" aria-label="Send" disabled={sending || !draft.trim()} className="icon-btn" style={{ background: "var(--c-ink)", flexShrink: 0, opacity: sending || !draft.trim() ? 0.4 : 1 }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M8 14 V2M3 7 L8 2 L13 7" stroke="var(--c-bg)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </form>
        {sendError && <p role="alert" style={{ paddingBottom: 8, fontSize: 14 }}>Couldn’t post your comment. Try again.</p>}
        {comments.map(c => (
          <div key={c.id} className={c.id === "sending" ? "rise" : undefined} style={{ display: "flex", gap: 12, padding: "16px 0", borderBottom: "1px solid var(--c-rule)" }}>
            <Avatar user={c.user} />
            <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
              <span style={{ fontSize: 13, fontWeight: 500 }}>
                {c.user?.username ? <Link href={`/profile/${c.user.username}`}>{c.user.username}</Link> : c.id === "sending" ? "you" : "someone"}
                <span style={{ fontWeight: 400, color: "var(--c-mid)" }}> · {timeAgo(c.created_at)}</span>
              </span>
              <span style={{ fontSize: 15, lineHeight: 1.45, overflowWrap: "anywhere" }}>{c.body}</span>
            </div>
          </div>
        ))}
        {isOwn && (
          <button type="button" onClick={() => setDeleting(true)} className="t-label"
            style={{ display: "block", margin: "28px auto 0", minHeight: 44, padding: "0 12px", background: "none", border: "none", cursor: "pointer" }}>
            delete this sip
          </button>
        )}
      </section>

      {deleting && (
        <ConfirmSheet title="delete this sip?" body="It goes for good, with its photo, comments and cheers." yes="delete it" busy="deleting…" onYes={remove} onClose={() => setDeleting(false)} />
      )}
    </>
  )
}
