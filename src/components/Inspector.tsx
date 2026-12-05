import { CANVAS_PRESETS, Project, presetFor, WALLPAPER_SWATCHES } from '../state/project'
import { NumberField, Segmented } from './Field'

interface Props {
  project: Project
  update(fn: (p: Project) => Project): void
}

const pct = (v: number) => (v * 100).toFixed(1)

export default function Inspector({ project, update }: Props) {
  const { canvas, camera, wallpaper, shadows } = project
  const preset = presetFor(canvas.width, canvas.height)

  return (
    <aside className="panel right">
      <section>
        <h3>Canvas</h3>
        <select
          value={preset?.id ?? 'custom'}
          onChange={(e) => {
            const p = CANVAS_PRESETS.find((x) => x.id === e.target.value)
            if (p) update((s) => ({ ...s, canvas: { ...s.canvas, width: p.width, height: p.height } }))
          }}
        >
          {CANVAS_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
          <option value="custom" disabled>Custom {canvas.width}×{canvas.height}</option>
        </select>
        <div className="row">
          <NumberField label="W" value={canvas.width} min={64} max={7680} suffix="px"
            onChange={(v) => update((s) => ({ ...s, canvas: { ...s.canvas, width: Math.round(v) } }))} />
          <NumberField label="H" value={canvas.height} min={64} max={7680} suffix="px"
            onChange={(v) => update((s) => ({ ...s, canvas: { ...s.canvas, height: Math.round(v) } }))} />
        </div>
        <Segmented
          options={[{ value: '30', label: '30 fps' }, { value: '60', label: '60 fps' }]}
          value={String(canvas.fps) as '30' | '60'}
          onChange={(v) => update((s) => ({ ...s, canvas: { ...s.canvas, fps: Number(v) } }))}
        />
      </section>

      <section>
        <h3>Camera</h3>
        <NumberField label="Zoom" value={camera.zoom} min={0.1} max={10} step={0.05} suffix="×" format={(v) => v.toFixed(2)}
          onChange={(v) => update((s) => ({ ...s, camera: { ...s.camera, zoom: v } }))} />
        <div className="row">
          <NumberField label="X" value={camera.centerX} step={0.01} suffix="%" format={pct}
            onChange={(v) => update((s) => ({ ...s, camera: { ...s.camera, centerX: v } }))} />
          <NumberField label="Y" value={camera.centerY} step={0.01} suffix="%" format={pct}
            onChange={(v) => update((s) => ({ ...s, camera: { ...s.camera, centerY: v } }))} />
        </div>
        <button className="wide" onClick={() => update((s) => ({ ...s, camera: { zoom: 1, centerX: 0.5, centerY: 0.5 } }))}>
          Reset camera
        </button>
      </section>

      <section>
        <h3>Shadows</h3>
        <Segmented
          options={[{ value: 'default', label: 'Soft' }, { value: 'custom', label: 'Custom' }, { value: 'none', label: 'None' }]}
          value={shadows.windows}
          onChange={(v) => update((s) => ({ ...s, shadows: { ...s.shadows, windows: v } }))}
        />
      </section>

      <section>
        <h3>Wallpaper</h3>
        <div className="swatches">
          {WALLPAPER_SWATCHES.map((c) => (
            <button key={c} className={c === wallpaper.color ? 'swatch on' : 'swatch'} style={{ background: c }} title={c}
              onClick={() => update((s) => ({ ...s, wallpaper: { ...s.wallpaper, color: c } }))} />
          ))}
        </div>
        <label className="field">
          <span className="field-label">Colour</span>
          <input type="color" value={wallpaper.color}
            onChange={(e) => update((s) => ({ ...s, wallpaper: { ...s.wallpaper, color: e.target.value } }))} />
          <span className="mono small">{wallpaper.color}</span>
        </label>
      </section>
    </aside>
  )
}
