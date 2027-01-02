import { PhotoPageSkeleton } from "@niche/ui/feel"
import AppShell from "@/components/ui/AppShell"

export default function Loading() {
  return <AppShell nav={false}><PhotoPageSkeleton height={500} /></AppShell>
}
