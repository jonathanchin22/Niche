"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { Photo } from "../feel"
import AvatarCropper from "./AvatarCropper"

export interface ProfileFields { display_name: string; bio: string; location: string }
/** A new photo, none at all (null), or the one they have (undefined). */
export type PhotoChange = Blob | null | undefined

const BIO_MAX = 160

/** Your photo, name, bio and where you're based. */
export default function EditProfile({ username, photo, fields, bioHint, onSave, onCancel }: {
  username: string
  photo: string | null
  fields: ProfileFields
  /** "matcha first, questions later" */
  bioHint: string
  /** Saves it. Throws if it couldn't. */
  onSave: (fields: ProfileFields, photo: PhotoChange) => Promise<void>
  onCancel: () => void
}) {
  const [draft, setDraft] = useState(fields)
  const [picked, setPicked] = useState<PhotoChange>(undefined)
  const [preview, setPreview] = useState<string | null>(null)
  const [cropping, setCropping] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const shown = preview ?? (picked === null ? null : photo)
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  useEffect(() => () => { if (cropping) URL.revokeObjectURL(cropping) }, [cropping])

  const set = (key: keyof ProfileFields) => (e: { target: { value: string } }) => setDraft(d => ({ ...d, [key]: e.target.value }))
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const clean = { display_name: draft.display_name.trim(), bio: draft.bio.trim(), location: draft.location.trim() }
    if (!clean.display_name) { setError("What should we call you?"); return }
    setSaving(true)
    setError(null)
    try {
      await onSave(clean, picked)
    } catch {
      setError("Couldn’t save your profile. Try again.")
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} style={{ paddingBottom: 130 }}>
      <header style={{ display: "grid", gridTemplateColumns: "44px 1fr 44px", alignItems: "center", padding: "44px 12px 8px" }}>
        <button type="button" aria-label="Cancel" onClick={onCancel} style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", background: "none", border: 0, cursor: "pointer" }}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2 2 L12 12M12 2 L2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
        <h1 className="t-label" style={{ textAlign: "center" }}>edit profile</h1>
      </header>

      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "18px 24px 30px" }}>
        <button type="button" aria-label="Change your photo" onClick={() => file.current?.click()} className="icon-btn" style={{ width: 116, height: 116, borderRadius: 58, overflow: "hidden", background: "var(--c-tint)" }}>
          {shown
            ? <Photo src={shown} alt="" sizes="116px" eager style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            : <span className="t-display" aria-hidden="true" style={{ fontSize: 60, color: "var(--c-mid)" }}>{(draft.display_name || username)[0]?.toLowerCase()}</span>}
        </button>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="pill" onClick={() => file.current?.click()}>{shown ? "change photo" : "add a photo"}</button>
          {shown && <button type="button" className="pill" onClick={() => { setPreview(null); setPicked(null) }}>remove</button>}
        </div>
        <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={e => {
          const f = e.target.files?.[0]
          e.target.value = ""
          if (f) setCropping(URL.createObjectURL(f))
        }} />
      </div>

      <section style={{ display: "flex", flexDirection: "column", gap: 28, padding: "0 24px" }}>
        <div style={{ display: "grid", gap: 4 }}>
          <label htmlFor="name" className="t-label">your name</label>
          <input id="name" className="line-input" value={draft.display_name} maxLength={50} autoComplete="name" onChange={set("display_name")} style={{ height: 52, fontFamily: "var(--font-display)", fontSize: 28 }} />
          <span className="t-meta" style={{ paddingTop: 4 }}>@{username}</span>
        </div>
        <div style={{ display: "grid", gap: 4 }}>
          <span style={{ display: "flex", justifyContent: "space-between" }}>
            <label htmlFor="bio" className="t-label">about you</label>
            {draft.bio.length > BIO_MAX - 40 && <span className="t-label">{BIO_MAX - draft.bio.length}</span>}
          </span>
          <textarea id="bio" className="line-input" rows={2} value={draft.bio} maxLength={BIO_MAX} placeholder={bioHint} onChange={set("bio")} style={{ padding: "8px 0", fontSize: 17, lineHeight: 1.4, resize: "none" }} />
        </div>
        <div style={{ display: "grid", gap: 4 }}>
          <label htmlFor="based" className="t-label">where you’re based</label>
          <input id="based" className="line-input" value={draft.location} maxLength={60} autoComplete="address-level2" placeholder="Irvine, CA" onChange={set("location")} style={{ height: 44, fontSize: 17 }} />
        </div>
        {error && <p role="alert" style={{ fontSize: 14, fontWeight: 600 }}>{error}</p>}
      </section>

      <div style={{ position: "fixed", left: "50%", bottom: 0, transform: "translateX(-50%)", width: "100%", maxWidth: 430, padding: "14px 24px max(30px, env(safe-area-inset-bottom))", background: "var(--c-bg)", borderTop: "1px solid var(--c-rule)" }}>
        <button type="submit" className="btn btn-primary" disabled={saving} style={{ width: "100%" }}>{saving ? "saving…" : "save"}</button>
      </div>

      {cropping && <AvatarCropper src={cropping} onClose={() => setCropping(null)} onDone={blob => { setPicked(blob); setPreview(URL.createObjectURL(blob)) }} />}
    </form>
  )
}
