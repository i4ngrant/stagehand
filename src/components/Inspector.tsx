import React from 'react'
import { useEditor } from '../editor'
import { cameraAt, windowSize } from '../engine/evaluate'
import {
  addCameraKey, addDrag, addSettingChange, removeSelection, restack, updateAction, updateAudio, updateKey, updateSetting, updateSubtitle, updateWindow,
} from '../state/edit'
import {
  Animation, CANVAS_PRESETS, Chrome, CursorAction, Ease, NOTE_COLORS, Project, presetFor, SettingValues, WindowItem,
} from '../state/project'
import { NumberField, Segmented } from './Field'
import EffectsPanel from './EffectsPanel'
import DesktopPanel from './DesktopPanel'
import { settingLabel } from './Timeline'
import { formatSrt, parseSrt } from '../engine/subtitles'

const pct = (v: number) => (v * 100).toFixed(1)
const sec = (v: number) => v.toFixed(2)

const EASES: { value: Ease; label: string }[] = [
  { value: 'easeInOut', label: 'Smooth' },
  { value: 'easeOut', label: 'Ease out' },
  { value: 'easeIn', label: 'Ease in' },
  { value: 'linear', label: 'Linear' },
  { value: 'spring', label: 'Spring' },
]
const ANIMS: { value: Animation; label: string }[] = [
  { value: 'pop', label: 'Pop' },
  { value: 'fade', label: 'Fade' },
  { value: 'slide', label: 'Slide' },
  { value: 'zoom', label: 'Zoom' },
  { value: 'none', label: 'Cut' },
]

function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange(v: T): void }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <select className="bare" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
}

export default function Inspector() {
  const ed = useEditor()
  const { project, selection } = ed
  let body: React.ReactElement
  if (selection?.kind === 'window') {
    const w = project.windows.find((x) => x.id === selection.id)
    body = w ? <WindowInspector w={w} /> : <ProjectInspector />
  } else if (selection?.kind === 'action') {
    const a = project.cursor.actions.find((x) => x.id === selection.id)
    body = a ? <ActionInspector a={a} /> : <ProjectInspector />
  } else if (selection?.kind === 'key') {
    body = project.cameraKeys.some((k) => k.id === selection.id) ? <KeyInspector id={selection.id} /> : <ProjectInspector />
  } else if (selection?.kind === 'subtitle') {
    body = project.subtitles.some((s) => s.id === selection.id) ? <SubtitleInspector id={selection.id} /> : <ProjectInspector />
  } else if (selection?.kind === 'setting') {
    body = project.settingChanges.some((c) => c.id === selection.id) ? <SettingInspector id={selection.id} /> : <ProjectInspector />
  } else if (selection?.kind === 'audio') {
    body = project.audio.some((c) => c.id === selection.id) ? <AudioInspector id={selection.id} /> : <ProjectInspector />
  } else {
    body = <ProjectInspector />
  }
  return <aside className="panel right">{body}</aside>
}

function Header({ title, onBack }: { title: string; onBack(): void }) {
  return (
    <div className="inspector-head">
      <button className="icon" title="Back to project settings (Esc)" onClick={onBack}>‹</button>
      <span>{title}</span>
    </div>
  )
}

function DeleteButton() {
  const ed = useEditor()
  return (
    <section>
      <button className="wide danger" onClick={() => { ed.update((p) => removeSelection(p, ed.selection!)); ed.select(null) }}>
        Delete (Del)
      </button>
    </section>
  )
}

// ---------- project ----------

function ProjectInspector() {
  const { project, update, time, select } = useEditor()
  const { canvas, camera, shadows, cursor } = project
  const preset = presetFor(canvas.width, canvas.height)
  const hasKeys = project.cameraKeys.length > 0
  const cam = cameraAt(project, time)
  return (
    <>
      <section>
        <h3>Canvas</h3>
        <select
          value={preset?.id ?? 'custom'}
          onChange={(e) => {
            const p = CANVAS_PRESETS.find((x) => x.id === e.target.value)
            if (p) update((s) => ({ ...s, canvas: { ...s.canvas, width: p.width, height: p.height } }))
          }}
        >
          {CANVAS_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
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
        {hasKeys ? (
          <>
            <div className="muted small">
              The camera follows its {project.cameraKeys.length} keyframe{project.cameraKeys.length > 1 ? 's' : ''}. Now:
              {' '}{cam.zoom.toFixed(2)}× at {pct(cam.centerX)}%, {pct(cam.centerY)}%. Click a ◆ on the timeline to edit one.
            </div>
            <CamKeyButton />
          </>
        ) : (
          <>
            <NumberField label="Zoom" value={camera.zoom} min={0.1} max={10} step={0.05} suffix="×" format={(v) => v.toFixed(2)}
              onChange={(v) => update((s) => ({ ...s, camera: { ...s.camera, zoom: v } }))} />
            <div className="row">
              <NumberField label="X" value={camera.centerX * 100} step={1} suffix="%" format={(v) => v.toFixed(1)}
                onChange={(v) => update((s) => ({ ...s, camera: { ...s.camera, centerX: v / 100 } }))} />
              <NumberField label="Y" value={camera.centerY * 100} step={1} suffix="%" format={(v) => v.toFixed(1)}
                onChange={(v) => update((s) => ({ ...s, camera: { ...s.camera, centerY: v / 100 } }))} />
            </div>
            <CamKeyButton />
          </>
        )}
      </section>

      <EffectsPanel />

      <section>
        <h3>Cursor</h3>
        <label className="check">
          <input type="checkbox" checked={cursor.visible}
            onChange={(e) => update((s) => ({ ...s, cursor: { ...s.cursor, visible: e.target.checked } }))} />
          Show cursor
        </label>
        <NumberField label="Size" value={cursor.size} min={0.3} max={4} step={0.1} suffix="×" format={(v) => v.toFixed(1)}
          onChange={(v) => update((s) => ({ ...s, cursor: { ...s.cursor, size: v } }))} />
        <div className="row">
          <NumberField label="Start X" value={cursor.startX} suffix="px"
            onChange={(v) => update((s) => ({ ...s, cursor: { ...s.cursor, startX: Math.round(v) } }))} />
          <NumberField label="Y" value={cursor.startY} suffix="px"
            onChange={(v) => update((s) => ({ ...s, cursor: { ...s.cursor, startY: Math.round(v) } }))} />
        </div>
      </section>

      <section>
        <h3>Shadows</h3>
        <Segmented
          options={[{ value: 'default', label: 'Soft' }, { value: 'custom', label: 'Custom' }, { value: 'none', label: 'None' }]}
          value={shadows.windows}
          onChange={(v) => update((s) => ({ ...s, shadows: { ...s.shadows, windows: v } }))}
        />
        <div className="row">
          <label className="check grow">
            <input type="checkbox" checked={shadows.icons} onChange={(e) => update((s) => ({ ...s, shadows: { ...s.shadows, icons: e.target.checked } }))} />
            Icons
          </label>
          <label className="check grow">
            <input type="checkbox" checked={shadows.taskbar} onChange={(e) => update((s) => ({ ...s, shadows: { ...s.shadows, taskbar: e.target.checked } }))} />
            Taskbar
          </label>
        </div>
        {shadows.windows === 'custom' && (
          <>
            <NumberField label="Blur" value={shadows.blur} min={0} max={300} suffix="px"
              onChange={(v) => update((s) => ({ ...s, shadows: { ...s.shadows, blur: v } }))} />
            <div className="row">
              <NumberField label="Opacity" value={shadows.opacity * 100} min={0} max={100} suffix="%"
                onChange={(v) => update((s) => ({ ...s, shadows: { ...s.shadows, opacity: v / 100 } }))} />
              <NumberField label="Drop" value={shadows.offsetY} min={-200} max={200} suffix="px"
                onChange={(v) => update((s) => ({ ...s, shadows: { ...s.shadows, offsetY: v } }))} />
            </div>
          </>
        )}
      </section>

      <DesktopPanel />

      <SubtitlePanel />

      <section>
        <h3>Setting change</h3>
        <div className="muted small">Blend the wallpaper, taskbar, icons, cursor or effects to new values partway through.</div>
        <button className="wide" onClick={() => {
          const [q, id] = addSettingChange(project, time)
          update(() => q)
          select({ kind: 'setting', id })
        }}>+ Add setting change at playhead</button>
      </section>
    </>
  )
}

function CamKeyButton() {
  const ed = useEditor()
  return (
    <button className="wide" onClick={() => {
      const [q, id] = addCameraKey(ed.project, ed.time)
      ed.update(() => q)
      ed.select({ kind: 'key', id })
    }}>◆ Add camera keyframe at playhead</button>
  )
}

// ---------- window ----------

function WindowInspector({ w }: { w: WindowItem }) {
  const ed = useEditor()
  const set = (patch: Partial<WindowItem>) => ed.update((p) => updateWindow(p, w.id, patch))
  const media = w.content.type === 'media' ? ed.project.media.find((m) => m.id === (w.content as { mediaId: string }).mediaId) : null
  const drags = ed.project.cursor.actions.filter((a) => a.kind === 'drag' && a.windowId === w.id)
  const { totalH } = windowSize(w)
  return (
    <>
      <Header title={w.content.type === 'note' ? 'Note window' : 'Window'} onBack={() => ed.select(null)} />
      <section>
        <h3>Look</h3>
        <label className="field">
          <span className="field-label">Title</span>
          <input className="bare-text" value={w.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        {w.content.type === 'note' && (
          <>
            <textarea rows={4} value={w.content.text}
              onChange={(e) => set({ content: { ...(w.content as { type: 'note'; color: string }), type: 'note', text: e.target.value } })} />
            <div className="swatches">
              {NOTE_COLORS.map((c) => (
                <button key={c} className={w.content.type === 'note' && w.content.color === c ? 'swatch on' : 'swatch'} style={{ background: c }}
                  onClick={() => set({ content: { ...(w.content as { type: 'note'; text: string }), type: 'note', color: c } })} />
              ))}
            </div>
          </>
        )}
        <Segmented<Chrome>
          options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'none', label: 'Frameless' }]}
          value={w.chrome}
          onChange={(v) => set({ chrome: v })}
        />
        <NumberField label="Width" value={w.width} min={40} max={ed.project.canvas.width * 3} suffix="px"
          onChange={(v) => set({ width: Math.round(v) })} />
        {w.content.type === 'note' && (
          <NumberField label="Shape" value={w.aspect} min={0.3} max={4} step={0.05} format={(v) => v.toFixed(2)} suffix="w/h"
            onChange={(v) => set({ aspect: v })} />
        )}
        <div className="muted small">{w.width} × {Math.round(totalH)} px{media ? ` · ${media.name}` : ''}</div>
      </section>

      <section>
        <h3>Placement</h3>
        <div className="row">
          <NumberField label="X" value={w.x} suffix="px" onChange={(v) => set({ x: Math.round(v) })} />
          <NumberField label="Y" value={w.y} suffix="px" onChange={(v) => set({ y: Math.round(v) })} />
        </div>
        <button className="wide" onClick={() => set({ x: ed.project.canvas.width / 2, y: ed.project.canvas.height / 2 })}>Centre on canvas</button>
        <button className="wide accent" onClick={() => {
          const [q, id] = addDrag(ed.project, w.id, ed.time)
          ed.update(() => q)
          ed.select({ kind: 'action', id })
        }}>➤ Cursor drags it from the playhead</button>
        {drags.length > 0 && <div className="muted small">The cursor drags this window {drags.length} time{drags.length > 1 ? 's' : ''}.</div>}
        <div className="row">
          <button className="grow" onClick={() => ed.update((p) => restack(p, w.id, 1))}>Bring forward</button>
          <button className="grow" onClick={() => ed.update((p) => restack(p, w.id, -1))}>Send back</button>
        </div>
      </section>

      <section>
        <h3>Timing</h3>
        <div className="row">
          <NumberField label="In" value={w.start} min={0} step={0.1} suffix="s" format={sec}
            onChange={(v) => set({ start: Math.min(v, w.end - 0.1) })} />
          <NumberField label="Out" value={w.end} min={0} step={0.1} suffix="s" format={sec}
            onChange={(v) => set({ end: Math.max(v, w.start + 0.1) })} />
        </div>
        {media?.kind === 'video' && (
          <>
            <NumberField label="Speed" value={w.speed || 1} min={0.1} max={10} step={0.25} suffix="×" format={(v) => v.toFixed(2)}
              onChange={(v) => set({ speed: v, end: w.start + ((w.end - w.start) * (w.speed || 1)) / v })} />
            <NumberField label="Video starts at" value={w.mediaOffset} min={0} max={media.duration} step={0.1} suffix="s" format={sec}
              onChange={(v) => set({ mediaOffset: v })} />
            {media.hasAudio && (
              <NumberField label="Volume" value={w.volume * 100} min={0} max={200} step={5} suffix="%"
                onChange={(v) => set({ volume: v / 100 })} />
            )}
          </>
        )}
      </section>

      <section>
        <h3>Entrance</h3>
        <div className="row">
          <Select label="" value={w.entrance.style} options={ANIMS} onChange={(v) => set({ entrance: { ...w.entrance, style: v } })} />
          <NumberField label="" value={w.entrance.duration} min={0} max={5} step={0.05} suffix="s" format={sec}
            onChange={(v) => set({ entrance: { ...w.entrance, duration: v } })} />
        </div>
        <h3>Exit</h3>
        <div className="row">
          <Select label="" value={w.exit.style} options={ANIMS} onChange={(v) => set({ exit: { ...w.exit, style: v } })} />
          <NumberField label="" value={w.exit.duration} min={0} max={5} step={0.05} suffix="s" format={sec}
            onChange={(v) => set({ exit: { ...w.exit, duration: v } })} />
        </div>
      </section>
      <DeleteButton />
    </>
  )
}

// ---------- cursor action ----------

const ACTION_TITLES = { move: 'Cursor move', drag: 'Cursor drag', click: 'Cursor click' }

function ActionInspector({ a }: { a: CursorAction }) {
  const ed = useEditor()
  const set = (patch: Record<string, unknown>) => ed.update((p) => updateAction(p, a.id, patch))
  return (
    <>
      <Header title={ACTION_TITLES[a.kind]} onBack={() => ed.select(null)} />
      <section>
        <div className="row">
          <NumberField label="At" value={a.time} min={0} step={0.1} suffix="s" format={sec} onChange={(v) => set({ time: v })} />
          <NumberField label="For" value={a.duration} min={0.05} max={30} step={0.1} suffix="s" format={sec} onChange={(v) => set({ duration: v })} />
        </div>
        {a.kind !== 'click' && (
          <>
            {a.kind === 'drag' && (
              <Select label="Window" value={a.windowId}
                options={ed.project.windows.map((w) => ({ value: w.id, label: w.title || 'Untitled' }))}
                onChange={(v) => set({ windowId: v })} />
            )}
            <div className="row">
              <NumberField label="To X" value={a.x} suffix="px" onChange={(v) => set({ x: Math.round(v) })} />
              <NumberField label="Y" value={a.y} suffix="px" onChange={(v) => set({ y: Math.round(v) })} />
            </div>
            <Select label="Motion" value={a.ease} options={EASES} onChange={(v) => set({ ease: v })} />
            <div className="muted small">
              {a.kind === 'drag'
                ? 'The cursor goes to the title bar, grabs it, and drags it to the orange ring on the stage.'
                : 'Drag the orange ring on the stage to set where the cursor goes.'}
            </div>
          </>
        )}
      </section>
      <DeleteButton />
    </>
  )
}

// ---------- camera key ----------

function KeyInspector({ id }: { id: string }) {
  const ed = useEditor()
  const k = ed.project.cameraKeys.find((x) => x.id === id)!
  const set = (patch: Record<string, unknown>) => ed.update((p) => updateKey(p, id, patch))
  const visible = ed.project.windows.filter((w) => k.time >= w.start && k.time < w.end)
  return (
    <>
      <Header title="Camera keyframe" onBack={() => ed.select(null)} />
      <section>
        <NumberField label="At" value={k.time} min={0} step={0.1} suffix="s" format={sec} onChange={(v) => set({ time: v })} />
        <NumberField label="Zoom" value={k.zoom} min={0.1} max={10} step={0.05} suffix="×" format={(v) => v.toFixed(2)} onChange={(v) => set({ zoom: v })} />
        <div className="row">
          <NumberField label="X" value={k.centerX * 100} step={1} suffix="%" format={(v) => v.toFixed(1)} onChange={(v) => set({ centerX: v / 100 })} />
          <NumberField label="Y" value={k.centerY * 100} step={1} suffix="%" format={(v) => v.toFixed(1)} onChange={(v) => set({ centerY: v / 100 })} />
        </div>
        <Select label="Arrive" value={k.ease} options={EASES} onChange={(v) => set({ ease: v })} />
        {visible.length > 0 && (
          <>
            <div className="muted small">Frame a window:</div>
            {visible.map((w) => (
              <button key={w.id} className="wide" onClick={() => set(frameWindow(ed.project, w, k.time))}>⛶ {w.title || 'Untitled'}</button>
            ))}
          </>
        )}
        <button className="wide" onClick={() => set({ zoom: 1, centerX: 0.5, centerY: 0.5 })}>Reset to full view</button>
      </section>
      <DeleteButton />
    </>
  )
}

/** Zoom and centre so a window fills most of the frame. */
export function frameWindow(p: Project, w: WindowItem, _t: number) {
  const { totalW, totalH } = windowSize(w)
  const zoom = Math.min(p.canvas.width / (totalW * 1.15), p.canvas.height / (totalH * 1.15))
  return { zoom: Math.max(0.1, Math.min(10, zoom)), centerX: w.x / p.canvas.width, centerY: w.y / p.canvas.height }
}

// ---------- audio ----------

function AudioInspector({ id }: { id: string }) {
  const ed = useEditor()
  const c = ed.project.audio.find((x) => x.id === id)!
  const m = ed.project.media.find((x) => x.id === c.mediaId)
  const set = (patch: Record<string, unknown>) => ed.update((p) => updateAudio(p, id, patch))
  return (
    <>
      <Header title="Audio clip" onBack={() => ed.select(null)} />
      <section>
        <div className="muted small">{m?.name}</div>
        <div className="row">
          <NumberField label="At" value={c.start} min={0} step={0.1} suffix="s" format={sec} onChange={(v) => set({ start: v })} />
          <NumberField label="For" value={c.duration} min={0.1} max={m?.duration || 3600} step={0.1} suffix="s" format={sec} onChange={(v) => set({ duration: v })} />
        </div>
        <NumberField label="Starts at" value={c.offset} min={0} max={m?.duration || 3600} step={0.1} suffix="s" format={sec} onChange={(v) => set({ offset: v })} />
        <NumberField label="Volume" value={c.volume * 100} min={0} max={200} step={5} suffix="%" onChange={(v) => set({ volume: v / 100 })} />
        <NumberField label="Speed" value={c.speed || 1} min={0.1} max={10} step={0.25} suffix="×" format={(v) => v.toFixed(2)}
          onChange={(v) => set({ speed: v, duration: (c.duration * (c.speed || 1)) / v })} />
      </section>
      <DeleteButton />
    </>
  )
}

// ---------- setting change ----------

type SettingKey = keyof SettingValues

function SettingInspector({ id }: { id: string }) {
  const ed = useEditor()
  const c = ed.project.settingChanges.find((x) => x.id === id)!
  const set = (patch: Record<string, unknown>) => ed.update((p) => updateSetting(p, id, patch))
  const setValue = (k: SettingKey, v: SettingValues[SettingKey] | undefined) => {
    const values: SettingValues = { ...c.values }
    if (v === undefined) delete values[k]
    else (values as Record<string, unknown>)[k] = v
    set({ values })
  }
  const p = ed.project
  const rows: { k: SettingKey; label: string; def: SettingValues[SettingKey] }[] = [
    { k: 'wallpaperColor', label: 'Wallpaper colour', def: p.wallpaper.color },
    { k: 'taskbar', label: 'Taskbar', def: !p.desktop.taskbar.visible },
    { k: 'icons', label: 'Desktop icons', def: !p.desktop.icons.visible },
    { k: 'cursor', label: 'Cursor', def: !p.cursor.visible },
    { k: 'dofBlur', label: 'Focus blur', def: p.effects.dof.blur || 8 },
    { k: 'shake', label: 'Shake', def: p.effects.shake.amount || 6 },
    { k: 'vignette', label: 'Vignette', def: p.effects.lens.vignette || 0.35 },
  ]
  return (
    <>
      <Header title={`Setting change: ${settingLabel(c.values)}`} onBack={() => ed.select(null)} />
      <section>
        <div className="row">
          <NumberField label="At" value={c.time} min={0} step={0.1} suffix="s" format={sec} onChange={(v) => set({ time: v })} />
          <NumberField label="Blend" value={c.duration} min={0} max={30} step={0.1} suffix="s" format={sec} onChange={(v) => set({ duration: v })} />
        </div>
        <div className="muted small">Tick what changes. Everything else stays as it was.</div>
      </section>
      <section>
        {rows.map(({ k, label, def }) => {
          const on = c.values[k] !== undefined
          const v = c.values[k]
          return (
            <div key={k} className="setting-row">
              <label className="check">
                <input type="checkbox" checked={on} onChange={(e) => setValue(k, e.target.checked ? def : undefined)} />
                {label}
              </label>
              {on && typeof v === 'boolean' && (
                <Segmented options={[{ value: 'on', label: 'Show' }, { value: 'off', label: 'Hide' }]} value={v ? 'on' : 'off'}
                  onChange={(x) => setValue(k, x === 'on')} />
              )}
              {on && typeof v === 'string' && (
                <input type="color" className="mini-color" value={v} onChange={(e) => setValue(k, e.target.value)} />
              )}
              {on && typeof v === 'number' && (
                k === 'vignette'
                  ? <NumberField label="" value={v * 100} min={0} max={100} suffix="%" onChange={(x) => setValue(k, x / 100)} />
                  : <NumberField label="" value={v} min={0} max={200} suffix="px" onChange={(x) => setValue(k, x)} />
              )}
            </div>
          )
        })}
      </section>
      <DeleteButton />
    </>
  )
}

// ---------- subtitles ----------

function SubtitlePanel() {
  const { project, update, notify } = useEditor()
  const st = project.subtitleStyle
  const set = (patch: Partial<Project['subtitleStyle']>) => update((p) => ({ ...p, subtitleStyle: { ...p.subtitleStyle, ...patch } }))
  return (
    <section>
      <label className="effect-head">
        <input type="checkbox" checked={st.visible} onChange={(e) => set({ visible: e.target.checked })} />
        <h3>Subtitles</h3>
        <span className="muted small">{project.subtitles.length || ''}</span>
      </label>
      {st.visible && (
        <>
          <div className="row">
            <NumberField label="Size" value={st.size} min={10} max={300} suffix="px" onChange={(v) => set({ size: v })} />
            <NumberField label="Edge" value={st.margin} min={0} max={800} suffix="px" onChange={(v) => set({ margin: v })} />
          </div>
          <div className="row center">
            <Segmented options={[{ value: 'bottom', label: 'Bottom' }, { value: 'top', label: 'Top' }]} value={st.position} onChange={(v) => set({ position: v })} />
            <input type="color" className="mini-color" value={st.color} onChange={(e) => set({ color: e.target.value })} />
          </div>
          <label className="check"><input type="checkbox" checked={st.box} onChange={(e) => set({ box: e.target.checked })} /> Dark box behind text</label>
        </>
      )}
      <div className="row">
        <button className="grow" onClick={async () => {
          const text = await window.stagehand?.openSrt()
          if (!text) return
          const subs = parseSrt(text)
          if (!subs.length) return notify('No subtitles found in that file.')
          update((p) => ({ ...p, subtitles: [...p.subtitles, ...subs] }))
        }}>Import .srt</button>
        <button className="grow" disabled={!project.subtitles.length}
          onClick={() => window.stagehand?.saveSrt(formatSrt(project.subtitles), project.name)}>Export .srt</button>
      </div>
    </section>
  )
}

function SubtitleInspector({ id }: { id: string }) {
  const ed = useEditor()
  const s = ed.project.subtitles.find((x) => x.id === id)!
  const set = (patch: Record<string, unknown>) => ed.update((p) => updateSubtitle(p, id, patch))
  return (
    <>
      <Header title="Subtitle" onBack={() => ed.select(null)} />
      <section>
        <textarea rows={3} autoFocus value={s.text} onChange={(e) => set({ text: e.target.value })} />
        <div className="row">
          <NumberField label="In" value={s.start} min={0} step={0.1} suffix="s" format={sec} onChange={(v) => set({ start: Math.min(v, s.end - 0.1) })} />
          <NumberField label="Out" value={s.end} min={0} step={0.1} suffix="s" format={sec} onChange={(v) => set({ end: Math.max(v, s.start + 0.1) })} />
        </div>
      </section>
      <DeleteButton />
    </>
  )
}
