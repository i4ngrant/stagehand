import { ReactNode } from 'react'
import { useEditor } from '../editor'
import { Effects } from '../state/project'
import { NumberField } from './Field'

type Key = keyof Effects

function Effect({ k, title, hint, children }: { k: Key; title: string; hint?: string; children: ReactNode }) {
  const { project, update } = useEditor()
  const on = project.effects[k].enabled
  return (
    <section className={on ? 'effect on' : 'effect'}>
      <label className="effect-head">
        <input type="checkbox" checked={on}
          onChange={(e) => update((p) => ({ ...p, effects: { ...p.effects, [k]: { ...p.effects[k], enabled: e.target.checked } } }))} />
        <h3>{title}</h3>
      </label>
      {on && (
        <>
          {children}
          {hint && <div className="muted small">{hint}</div>}
        </>
      )}
    </section>
  )
}

export default function EffectsPanel() {
  const { project, update } = useEditor()
  const fx = project.effects
  const set = <K extends Key>(k: K, patch: Partial<Effects[K]>) =>
    update((p) => ({ ...p, effects: { ...p.effects, [k]: { ...p.effects[k], ...patch } } }))
  return (
    <>
      <Effect k="dof" title="Depth of field" hint="Everything except the focused window goes soft.">
        <NumberField label="Blur" value={fx.dof.blur} min={0} max={80} suffix="px" onChange={(v) => set('dof', { blur: v })} />
        <label className="field">
          <span className="field-label">Focus</span>
          <select className="bare" value={fx.dof.focus} onChange={(e) => set('dof', { focus: e.target.value })}>
            <option value="front">Frontmost window</option>
            {project.windows.map((w) => <option key={w.id} value={w.id}>{w.title || 'Untitled'}</option>)}
          </select>
        </label>
      </Effect>
      <Effect k="shake" title="Camera shake" hint="A gentle handheld wobble.">
        <NumberField label="Amount" value={fx.shake.amount} min={0} max={200} suffix="px" onChange={(v) => set('shake', { amount: v })} />
        <div className="row">
          <NumberField label="Speed" value={fx.shake.speed} min={0.05} max={10} step={0.1} suffix="×" format={(v) => v.toFixed(2)}
            onChange={(v) => set('shake', { speed: v })} />
          <NumberField label="Tilt" value={fx.shake.rotation} min={0} max={10} step={0.1} suffix="°" format={(v) => v.toFixed(1)}
            onChange={(v) => set('shake', { rotation: v })} />
        </div>
      </Effect>
      <Effect k="lens" title="Lens">
        <NumberField label="Vignette" value={fx.lens.vignette * 100} min={0} max={100} suffix="%" onChange={(v) => set('lens', { vignette: v / 100 })} />
        <NumberField label="Soft edges" value={fx.lens.edgeBlur} min={0} max={60} suffix="px" onChange={(v) => set('lens', { edgeBlur: v })} />
      </Effect>
      <Effect k="motionBlur" title="Motion blur" hint="Applied when you render; the preview stays sharp so it plays smoothly.">
        <div className="row">
          <NumberField label="Shutter" value={fx.motionBlur.shutter * 360} min={0} max={360} step={15} suffix="°"
            onChange={(v) => set('motionBlur', { shutter: v / 360 })} />
          <NumberField label="Samples" value={fx.motionBlur.samples} min={2} max={32} onChange={(v) => set('motionBlur', { samples: Math.round(v) })} />
        </div>
      </Effect>
    </>
  )
}
