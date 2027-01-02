import { TitlePageSkeleton } from "@niche/ui/feel"
import AppShell from "@/components/ui/AppShell"

export default function Loading() {
  return <AppShell><TitlePageSkeleton title="explore" search /></AppShell>
}
