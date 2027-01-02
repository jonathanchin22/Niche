"use client"

import { useRouter } from "next/navigation"
import { createClient } from "@niche/auth/client"
import { sayPlaceClosed } from "@niche/database"
import { dropFromHome } from "@niche/ui/home"
import { PlaceClosed } from "@niche/ui/place"

/** Says this place has closed (or hasn't), from its page. */
export default function ClosedReport({ id, name, closed, said }: { id: string; name: string; closed: boolean; said: boolean | null }) {
  const router = useRouter()
  return (
    <PlaceClosed name={name} closed={closed} said={said} onSay={async answer => {
      const nowClosed = await sayPlaceClosed(createClient(), id, answer)
      if (nowClosed) dropFromHome("boba:home", id)
      router.refresh()
      return nowClosed
    }} />
  )
}
