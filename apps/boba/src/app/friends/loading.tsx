import { FeedSkeleton } from "@niche/ui/feel"
import AppShell from "@/components/ui/AppShell"

export default function Loading() {
  return <AppShell><FeedSkeleton title="friends" /></AppShell>
}
