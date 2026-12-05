import { useEffect, useState } from 'react'

interface NumberFieldProps {
  label: string
  value: number
  onChange(v: number): void
  min?: number
  max?: number
  step?: number
  suffix?: string
  format?(v: number): string
}

/** A number box that commits on Enter or blur, so each edit is one undo step. */
export function NumberField({ label, value, onChange, min = -Infinity, max = Infinity, step = 1, suffix, format }: NumberFieldProps) {
  const show = (v: number) => (format ? format(v) : String(v))
  const [draft, setDraft] = useState(show(value))
  useEffect(() => setDraft(show(value)), [value]) // eslint-disable-line react-hooks/exhaustive-deps

  const commitDraft = () => {
    const n = parseFloat(draft)
    if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
    else setDraft(show(value))
  }
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input
        className="mono"
        value={draft}
        step={step}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            const n = Math.min(max, Math.max(min, value + (e.key === 'ArrowUp' ? step : -step)))
            onChange(Number(n.toFixed(4)))
          }
        }}
      />
      {suffix && <span className="field-suffix">{suffix}</span>}
    </label>
  )
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange(v: T): void }) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={o.value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
