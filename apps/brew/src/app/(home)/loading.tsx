import AppShell from "@/components/ui/AppShell"

/** The bare map, as it looks before its places land. */
export default function Loading() {
  return <AppShell full><div role="status" aria-label="Loading the map" style={{ height: "100svh", background: "var(--c-tint)" }} /></AppShell>
}
