import { FormSkeleton } from "@niche/ui/feel"
import AppShell from "@/components/ui/AppShell"

export default function Loading() {
  return <AppShell nav={false}><FormSkeleton /></AppShell>
}
