import type { Metadata } from "next"
import { safeNext } from "@niche/auth/paths"
import JoinForm from "./JoinForm"

export const metadata: Metadata = { title: "join" }

export default function JoinPage({ searchParams }: { searchParams: { next?: string } }) {
  return <JoinForm next={safeNext(searchParams.next)} />
}
