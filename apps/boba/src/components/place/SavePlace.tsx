"use client"

import { useRouter } from "next/navigation"
import { createClient } from "@niche/auth/client"
import { setPlaceSaved } from "@niche/database"
import { WantToTry } from "@niche/ui/place"

/** Puts this place on your "want to try" list, from its page. */
export default function SavePlace({ id, userId, saved }: { id: string; userId: string; saved: boolean }) {
  const router = useRouter()
  return (
    <WantToTry saved={saved} onSave={async on => {
      await setPlaceSaved(createClient(), { place_id: id, user_id: userId, saved: on })
      router.refresh()
    }} />
  )
}
