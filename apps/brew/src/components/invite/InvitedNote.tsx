import Link from "next/link"
import { Avatar } from "@/components/ui/Primitives"
import TrackOnce from "./TrackOnce"

/** The moment after joining from an invite: who you now follow, and what that gets you. */
export function InvitedNote({ inviter, hasCups }: {
  inviter: { id: string; username: string; display_name: string; avatar_url: string | null }
  /** Whether their cups are already on this page. */
  hasCups: boolean
}) {
  const name = inviter.display_name?.trim().split(/\s+/)[0] || inviter.username
  return (
    <aside role="status" style={{ display: "flex", alignItems: "center", gap: 12, margin: "4px 12px 18px", padding: "12px 14px", background: "var(--c-paper)", border: "1px solid var(--c-rule)", borderRadius: 2 }}>
      <TrackOnce event="invite_accepted" />
      <Avatar user={inviter} size={40} />
      <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span className="t-label" style={{ letterSpacing: "0.14em" }}>you’re following @{inviter.username}</span>
        <span style={{ fontSize: 14, lineHeight: 1.4 }}>
          {hasCups
            ? <>{name}’s cups are on your page now. Say cheers to one, then <Link href="/log" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>log your own</Link>.</>
            : <>When {name} logs a cup it lands here. Start your page with <Link href="/log" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>your first one</Link>.</>}
        </span>
      </span>
    </aside>
  )
}
