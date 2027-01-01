import { useEffect, useState } from "react"
import { createClient } from "@niche/auth/client"
import { getShopLogs } from "@niche/database"
import { APP_ID } from "@/lib/boba"
import { buildShopMenu, type ShopMenu } from "@/lib/toppings"

const EMPTY: ShopMenu = { toppings: [], drinks: [] }

/** The picked shop's menu, built from its logs. Empty until known, or if it can't be loaded. */
export function useShopMenu(shop: { name: string; google_place_id: string | null } | null): ShopMenu {
  const name = shop?.name ?? null
  const googlePlaceId = shop?.google_place_id ?? null
  const key = name === null ? null : JSON.stringify([name, googlePlaceId])
  const [loaded, setLoaded] = useState<{ key: string; menu: ShopMenu } | null>(null)

  useEffect(() => {
    if (name === null || key === null) return
    let current = true
    getShopLogs(createClient(), { app_id: APP_ID, shop: { name, google_place_id: googlePlaceId } })
      .then(logs => { if (current) setLoaded({ key, menu: buildShopMenu(logs) }) })
      .catch((e: unknown) => console.warn("shop menu unavailable:", e))
    return () => { current = false }
  }, [key, name, googlePlaceId])

  return loaded && loaded.key === key ? loaded.menu : EMPTY
}
