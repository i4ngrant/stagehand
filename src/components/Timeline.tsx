import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../editor'
import { blade, SelKind, snapPoints, snapTime, updateAction, updateAudio, updateKey, updateSetting, updateSubtitle, updateWindow } from '../state/edit'
import VoiceTools from './VoiceTools'
import { Project, projectDuration } from '../state/project'

// narrower track names on phones (must match .t-head in the CSS)
const HEAD_W = typeof window !== 'undefined' && window.matchMedia('(max-width: 820px)').matches ? 96 : 150
const SNAP_PX = 8

export const formatTime = (sec: number) => {
  const m = Math.floor(sec / 60)
  const s = sec - m * 60
  return `${m}:${s.toFixed(2).padStart(5, '0')}`
}

type Mode = 'move' | 'start' | 'end' | 'slip' | 'retime'
export type Tool = 'select' | 'blade' | 'slip' | 'retime'

const TOOLS: { id: Tool; glyph: string; label: string; key: string }[] = [
  { id: 'select', glyph: '↖', label: 'Select, move and trim', key: 'V' },
  { id: 'blade', glyph: '✂', label: 'Blade: click a block to cut it', key: 'B' },
  { id: 'slip', glyph: '⇆', label: 'Slip: drag to change which part of the clip plays', key: 'Y' },
  { id: 'retime', glyph: '⏱', label: 'Retime: drag to speed up or slow down a clip', key: 'R' },
]

interface Grab {
  kind: SelKind
  id: string
  mode: Mode
  x0: number
  start0: number
  end0: number
  offset0: number
  speed0: number
  maxSrc: number // source length in seconds (Infinity for stills)
}

/** Start/end of any timeline item, so dragging works the same for every kind. */
function span(p: Project, kind: SelKind, id: string) {
  if (kind === 'window') { const w = p.windows.find((x) => x.id === id)!; return { start: w.start, end: w.end, offset: w.mediaOffset, speed: w.speed || 1 } }
  if (kind === 'action') { const a = p.cursor.actions.find((x) => x.id === id)!; return { start: a.time, end: a.time + a.duration, offset: 0, speed: 1 } }
  if (kind === 'key') { const k = p.cameraKeys.find((x) => x.id === id)!; return { start: k.time, end: k.time, offset: 0, speed: 1 } }
  if (kind === 'setting') { const c = p.settingChanges.find((x) => x.id === id)!; return { start: c.time, end: c.time + c.duration, offset: 0, speed: 1 } }
  if (kind === 'subtitle') { const s = p.subtitles.find((x) => x.id === id)!; return { start: s.start, end: s.end, offset: 0, speed: 1 } }
  const c = p.audio.find((x) => x.id === id)!
  return { start: c.start, end: c.start + c.duration, offset: c.offset, speed: c.speed || 1 }
}

function applySpan(p: Project, kind: SelKind, id: string, start: number, end: number, offset: number, speed = 1): Project {
  if (kind === 'window') return updateWindow(p, id, { start, end, mediaOffset: offset, speed })
  if (kind === 'action') return updateAction(p, id, { time: start, duration: end - start })
  if (kind === 'key') return updateKey(p, id, { time: start })
  if (kind === 'setting') return updateSetting(p, id, { time: start, duration: end - start })
  if (kind === 'subtitle') return updateSubtitle(p, id, { start, end })
  return updateAudio(p, id, { start, duration: end - start, offset, speed })
}

function sourceLength(p: Project, kind: SelKind, id: string) {
  let mediaId: string | undefined
  if (kind === 'window') { const w = p.windows.find((x) => x.id === id); if (w?.content.type === 'media') mediaId = w.content.mediaId }
  if (kind === 'audio') mediaId = p.audio.find((c) => c.id === id)?.mediaId
  const m = mediaId ? p.media.find((x) => x.id === mediaId) : undefined
  return m && m.kind !== 'image' && m.duration > 0 ? m.duration : Infinity
}

const SETTING_NAMES: Record<string, string> = {
  wallpaperColor: 'Wallpaper', taskbar: 'Taskbar', icons: 'Icons', cursor: 'Cursor', dofBlur: 'Focus blur', shake: 'Shake', vignette: 'Vignette',
}
export const settingLabel = (v: object) => Object.keys(v).map((k) => SETTING_NAMES[k] ?? k).join(', ') || 'Setting change'

export default function Timeline({ height }: { height: number }) {
  const ed = useEditor()
  const { project, selection, time } = ed
  const duration = projectDuration(project)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [pps, setPps] = useState(80) // pixels per second
  const [snap, setSnap] = useState(true)
  const [tool, setTool] = useState<Tool>('select')
  const grab = useRef<Grab | null>(null)
  const scrubbing = useRef(false)
  const latest = useRef({ ed, pps, snap, tool })
  latest.current = { ed, pps, snap, tool }

  // Fit the whole project the first time we know the width.
  const fitted = useRef(false)
  useEffect(() => {
    const el = scrollRef.current
    if (!el || fitted.current) return
    fitted.current = true
    setPps(Math.max(20, (el.clientWidth - HEAD_W - 60) / duration))
  }, [duration])

  const contentW = Math.max(duration + 5, 15) * pps

  const timeAt = (clientX: number) => {
    const el = scrollRef.current!
    const r = el.getBoundingClientRect()
    return Math.max(0, (clientX - r.left - HEAD_W + el.scrollLeft) / latest.current.pps)
  }

  useEffect(() => {
    const move = (ev: PointerEvent) => {
      const { ed, pps, snap } = latest.current
      if (scrubbing.current) { ed.setTime(timeAt(ev.clientX)); return }
      const g = grab.current
      if (!g) return
      let dt = (ev.clientX - g.x0) / pps
      const p = ed.project
      const maxLen = g.maxSrc
      const doSnap = snap && !ev.altKey
      const pts = doSnap ? snapPoints(p, g.id, ed.time) : []
      const tol = SNAP_PX / pps
      let start = g.start0, end = g.end0, offset = g.offset0, speed = g.speed0
      const len0 = g.end0 - g.start0
      if (g.mode === 'move') {
        start = Math.max(0, g.start0 + dt)
        if (doSnap) {
          const s1 = snapTime(start, pts, tol), e1 = snapTime(start + len0, pts, tol)
          if (s1 !== start) start = s1
          else if (e1 !== start + len0) start = e1 - len0
        }
        start = Math.max(0, start)
        end = start + len0
      } else if (g.mode === 'start') {
        // trimming the front also moves where the media starts playing
        dt = Math.max(dt, -g.start0, -g.offset0 / speed)
        start = g.start0 + dt
        if (doSnap) start = snapTime(start, pts, tol)
        start = Math.min(start, g.end0 - 0.05)
        offset = Math.max(0, g.offset0 + (start - g.start0) * speed)
      } else if (g.mode === 'end') {
        end = g.end0 + dt
        if (doSnap) end = snapTime(end, pts, tol)
        end = Math.max(g.start0 + 0.05, Math.min(end, g.start0 + (maxLen - g.offset0) / speed))
      } else if (g.mode === 'slip') {
        // same place on the timeline, different part of the clip
        const room = Number.isFinite(maxLen) ? Math.max(0, maxLen - len0 * speed) : Infinity
        offset = Math.max(0, Math.min(room, g.offset0 - dt * speed))
      } else if (g.mode === 'retime') {
        // stretch the block; the same stretch of clip plays faster or slower to fit
        end = g.end0 + dt
        if (doSnap) end = snapTime(end, pts, tol)
        end = Math.max(g.start0 + 0.1, end)
        speed = Math.min(10, Math.max(0.1, (g.speed0 * len0) / (end - g.start0)))
        end = g.start0 + (g.speed0 * len0) / speed
      }
      const r = (v: number) => Math.round(v * 1000) / 1000
      ed.gesture((q) => applySpan(q, g.kind, g.id, r(start), r(end), r(offset), Math.round(speed * 10000) / 10000))
    }
    const up = () => {
      scrubbing.current = false
      if (grab.current) { grab.current = null; latest.current.ed.endGesture() }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up) }
  }, [])

  const startGrab = (ev: React.PointerEvent, kind: SelKind, id: string, mode: Mode) => {
    if (ev.button !== 0) return
    ev.stopPropagation()
    const timed = kind === 'window' || kind === 'audio'
    if (tool === 'blade') {
      if (!timed) return ed.select({ kind, id })
      let t = timeAt(ev.clientX)
      if (Math.abs(t - ed.time) * pps < SNAP_PX) t = ed.time // cut on the playhead when close
      const [q, second] = blade(project, { kind, id }, t)
      if (second) { ed.update(() => q); ed.select({ kind, id: second }) }
      return
    }
    ed.select({ kind, id })
    const maxSrc = sourceLength(project, kind, id)
    if (timed && tool === 'slip') {
      if (!Number.isFinite(maxSrc)) return ed.notify('Slip works on video and audio clips.')
      mode = 'slip'
    }
    if (timed && tool === 'retime') {
      if (!Number.isFinite(maxSrc)) return ed.notify('Retime works on video and audio clips.')
      mode = 'retime'
    }
    const s = span(project, kind, id)
    ed.beginGesture()
    grab.current = { kind, id, mode, x0: ev.clientX, start0: s.start, end0: s.end, offset0: s.offset, speed0: s.speed, maxSrc }
  }

  const setFlag = (which: 'in' | 'out') => {
    const t = Math.round(ed.time * 1000) / 1000
    ed.update((p) => {
      const r = { ...p.range, [which]: t }
      // keep in before out
      if (r.in !== null && r.out !== null && r.in >= r.out) { if (which === 'in') r.out = null; else r.in = null }
      return { ...p, range: r }
    })
  }
  const clearFlags = () => ed.update((p) => ({ ...p, range: { in: null, out: null } }))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || e.ctrlKey) return
      const k = e.key.toLowerCase()
      if (e.altKey && k === 'x') { e.preventDefault(); clearFlags(); return }
      if (e.altKey) return
      if (k === 'v') setTool('select')
      else if (k === 'b') setTool('blade')
      else if (k === 'y') setTool('slip')
      else if (k === 'r') setTool('retime')
      else if (k === 'i') setFlag('in')
      else if (k === 'o') setFlag('out')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const onWheel = (ev: React.WheelEvent) => {
    if (!ev.ctrlKey) return
    const el = scrollRef.current!
    const t = timeAt(ev.clientX)
    const next = Math.min(800, Math.max(8, pps * (ev.deltaY < 0 ? 1.2 : 1 / 1.2)))
    setPps(next)
    // keep the time under the mouse in place
    requestAnimationFrame(() => { el.scrollLeft = t * next - (ev.clientX - el.getBoundingClientRect().left - HEAD_W) })
  }

  const isSel = (kind: SelKind, id: string) => selection?.kind === kind && selection.id === id
  const step = pps > 160 ? 0.5 : pps > 50 ? 1 : pps > 20 ? 5 : 10
  const ticks: number[] = []
  for (let t = 0; t <= contentW / pps; t += step) ticks.push(t)

  const block = (kind: SelKind, id: string, start: number, end: number, label: string, cls: string, trimStart = true) => (
    <div
      key={id}
      className={`block ${cls}${isSel(kind, id) ? ' selected' : ''} tool-${tool}`}
      style={{ left: start * pps, width: Math.max(6, (end - start) * pps) }}
      onPointerDown={(e) => startGrab(e, kind, id, 'move')}
      title={`${label}  ${formatTime(start)} → ${formatTime(end)}`}
    >
      {trimStart && <div className="trim left" onPointerDown={(e) => startGrab(e, kind, id, 'start')} />}
      <span className="block-label">{label}</span>
      <div className="trim right" onPointerDown={(e) => startGrab(e, kind, id, 'end')} />
    </div>
  )

  const mediaName = (id: string) => project.media.find((m) => m.id === id)?.name ?? 'Missing media'
  const winName = (id: string) => project.windows.find((w) => w.id === id)?.title ?? '?'

  return (
    <footer className="timeline" style={{ height }}>
      <div className="timeline-tools">
        <span className="panel-title">Timeline</span>
        <div className="group">
          {TOOLS.map((t) => (
            <button key={t.id} className={tool === t.id ? 'icon on' : 'icon'} title={`${t.label} (${t.key})`} onClick={() => setTool(t.id)}>{t.glyph}</button>
          ))}
          <span className="divider" />
          <button className={snap ? 'icon on' : 'icon'} title="Snap to edges and the playhead (hold Alt to skip)" onClick={() => setSnap(!snap)}>⋈</button>
        </div>
        <span className="mono small">{formatTime(time)} / {formatTime(duration)}</span>
        <VoiceTools />
        <div className="group">
          <button title="Set the in flag at the playhead (I)" className={project.range.in !== null ? 'on' : ''} onClick={() => setFlag('in')}>⚑ In</button>
          <button title="Set the out flag at the playhead (O)" className={project.range.out !== null ? 'on' : ''} onClick={() => setFlag('out')}>Out ⚑</button>
          {(project.range.in !== null || project.range.out !== null) && (
            <button className="icon" title="Clear flags (Alt+X)" onClick={clearFlags}>×</button>
          )}
        </div>
        <div className="spacer" />
        <span className="muted small">Ctrl+scroll to zoom</span>
        <div className="group">
          <button className="icon" onClick={() => setPps((v) => Math.max(8, v / 1.25))}>−</button>
          <button className="icon" onClick={() => setPps((v) => Math.min(800, v * 1.25))}>+</button>
        </div>
      </div>
      <div className="timeline-scroll" ref={scrollRef} onWheel={onWheel}>
        <div className="timeline-inner" style={{ width: HEAD_W + contentW }}>
          <div className="t-row ruler-row">
            <div className="t-head" />
            <div className="t-lane ruler" style={{ width: contentW }}
              onPointerDown={(e) => { scrubbing.current = true; ed.setPlaying(false); ed.setTime(timeAt(e.clientX)) }}>
              {ticks.map((t) => (
                <span key={t} className="tick" style={{ left: t * pps }}>{t % 1 === 0 ? `${t}s` : ''}</span>
              ))}
              {project.range.in !== null && <span className="flag in" style={{ left: project.range.in * pps }} title="In">⚑</span>}
              {project.range.out !== null && <span className="flag out" style={{ left: project.range.out * pps }} title="Out">⚑</span>}
            </div>
          </div>

          <div className="t-row">
            <div className="t-head"><span className="glyph">◎</span> Camera</div>
            <div className="t-lane" style={{ width: contentW }} onPointerDown={() => ed.select(null)}>
              {project.cameraKeys.map((k) => (
                <div key={k.id} className={`diamond${isSel('key', k.id) ? ' selected' : ''}`} style={{ left: k.time * pps }}
                  title={`${k.zoom.toFixed(2)}× at ${formatTime(k.time)}`} onPointerDown={(e) => startGrab(e, 'key', k.id, 'move')} />
              ))}
            </div>
          </div>

          <div className="t-row">
            <div className="t-head"><span className="glyph">➤</span> Cursor</div>
            <div className="t-lane" style={{ width: contentW }} onPointerDown={() => ed.select(null)}>
              {project.cursor.actions.map((a) =>
                block('action', a.id, a.time, a.time + a.duration,
                  a.kind === 'drag' ? `Drag ${winName(a.windowId)}` : a.kind === 'move' ? 'Move' : 'Click',
                  `cursor ${a.kind}`, false))}
            </div>
          </div>

          <div className="t-row">
            <div className="t-head"><span className="glyph">⚙</span> Settings</div>
            <div className="t-lane" style={{ width: contentW }} onPointerDown={() => ed.select(null)}>
              {project.settingChanges.map((c) =>
                block('setting', c.id, c.time, c.time + c.duration, settingLabel(c.values), 'setting', false))}
            </div>
          </div>

          {project.windows.map((w) => (
            <div className="t-row" key={w.id}>
              <div className={`t-head${isSel('window', w.id) ? ' on' : ''}`} onClick={() => ed.select({ kind: 'window', id: w.id })}>
                <span className="glyph">{w.content.type === 'note' ? '▤' : '▭'}</span> <span className="ellipsis">{w.title || 'Untitled'}</span>
              </div>
              <div className="t-lane" style={{ width: contentW }} onPointerDown={() => ed.select(null)}>
                {block('window', w.id, w.start, w.end, `${w.title || 'Window'}${(w.speed || 1) !== 1 ? `  ·  ${+(w.speed).toFixed(2)}×` : ''}`, w.content.type === 'note' ? 'note' : 'window')}
              </div>
            </div>
          ))}

          <div className="t-row">
            <div className="t-head"><span className="glyph">❝</span> Subtitles</div>
            <div className="t-lane" style={{ width: contentW }} onPointerDown={() => ed.select(null)}>
              {project.subtitles.map((s) => block('subtitle', s.id, s.start, s.end, s.text, 'subtitle'))}
            </div>
          </div>

          {project.audio.map((c) => (
            <div className="t-row" key={c.id}>
              <div className={`t-head${isSel('audio', c.id) ? ' on' : ''}`} onClick={() => ed.select({ kind: 'audio', id: c.id })}>
                <span className="glyph">♪</span> <span className="ellipsis">{mediaName(c.mediaId)}</span>
              </div>
              <div className="t-lane" style={{ width: contentW }} onPointerDown={() => ed.select(null)}>
                {block('audio', c.id, c.start, c.start + c.duration, `${mediaName(c.mediaId)}${(c.speed || 1) !== 1 ? `  ·  ${+(c.speed).toFixed(2)}×` : ''}`, 'audio')}
              </div>
            </div>
          ))}
          {project.audio.length === 0 && (
            <div className="t-row">
              <div className="t-head"><span className="glyph">♪</span> Audio</div>
              <div className="t-lane" style={{ width: contentW }} />
            </div>
          )}

          {project.range.in !== null && project.range.in > 0 && (
            <div className="outside" style={{ left: HEAD_W, width: project.range.in * pps }} />
          )}
          {project.range.out !== null && (
            <div className="outside" style={{ left: HEAD_W + project.range.out * pps, right: 0 }} />
          )}
          <div className="playhead" style={{ left: HEAD_W + time * pps }} />
        </div>
      </div>
    </footer>
  )
}
