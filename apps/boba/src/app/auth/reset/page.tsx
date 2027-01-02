import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getServerSession } from "@niche/auth/server"
import NewPassword from "./NewPassword"

export const metadata: Metadata = { title: "new password" }

/** Where the emailed reset link lands, already signed in. */
export default async function ResetPage() {
  const { user } = await getServerSession()
  if (!user) redirect("/auth/login?link=expired")
  return <NewPassword email={user.email} />
}
