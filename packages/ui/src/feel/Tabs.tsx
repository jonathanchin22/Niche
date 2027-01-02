"use client"

/** A row of tabs whose line slides to the one you pick. */
export default function Tabs<K extends string>({ label, tabs, value, onChange }: {
  label: string
  tabs: readonly { key: K; label: string }[]
  value: K
  onChange: (key: K) => void
}) {
  const at = Math.max(0, tabs.findIndex(t => t.key === value))
  return (
    <div role="tablist" aria-label={label} className="tabs">
      {tabs.map(t => <button key={t.key} type="button" role="tab" aria-selected={t.key === value} onClick={() => onChange(t.key)}>{t.label}</button>)}
      <span aria-hidden="true" style={{ width: `${100 / tabs.length}%`, transform: `translateX(${at * 100}%)` }} />
    </div>
  )
}
