import type { Metadata } from "next"
import { safeNext } from "@niche/auth/paths"
import LoginForm from "./LoginForm"

export const metadata: Metadata = { title: "sign in" }

export default function LoginPage({ searchParams }: { searchParams: { next?: string; link?: string } }) {
  return <LoginForm next={safeNext(searchParams.next)} expiredLink={searchParams.link === "expired"} />
}
