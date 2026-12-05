import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../editor'
import { SelKind, snapPoints, snapTime, updateAction, updateAudio, updateKey, updateSetting, updateWindow } from '../state/edit'
import { Project, projectDuration } from '../state/project'

const HEAD_W = 150
const SNAP_PX = 8

export const formatTime = (sec: number) => {
  const m = Math.floor(sec / 60)
  const s = sec - m * 60
  return `${m}:${s.toFixed(2).padStart(5, '0')}`
}

type Mode = 'move' | 'start' | 'end'

interface Grab {
  kind: SelKind
  id: string
  mode: Mode
  x0: number
  start0: number
  end0: number
  offset0: number
}

/** Start/end of any timeline item, so dragging works the same for every kind. */
function span(p: Project, kind: SelKind, id: string) {
  if (kind === 'window') { const w = p.windows.find((x) => x.id === id)!; return { start: w.start, end: w.end, offset: w.mediaOffset } }
  if (kind === 'action') { const a = p.cursor.actions.find((x) => x.id === id)!; return { start: a.time, end: a.time + a.duration, offset: 0 } }
  if (kind === 'key') { const k = p.cameraKeys.find((x) => x.id === id)!; return { start: k.time, end: k.time, offset: 0 } }
  if (kind === 'setting') { const c = p.settingChanges.find((x) => x.id === id)!; return { start: c.time, end: c.time + c.duration, offset: 0 } }
  const c = p.audio.find((x) => x.id === id)!
  return { start: c.start, end: c.start + c.duration, offset: c.offset }
}

function applySpan(p: Project, kind: SelKind, id: string, start: number, end: number, offset: number): Project {
  if (kind === 'window') return updateWindow(p, id, { start, end, mediaOffset: offset })
  if (kind === 'action') return updateAction(p, id, { time: start, duration: end - start })
  if (kind === 'key') return updateKey(p, id, { time: start })
  if (kind === 'setting') return updateSetting(p, id, { time: start, duration: end - start })
  return updateAudio(p, id, { start, duration: end - start, offset })
}

const SETTING_NAMES: Record<string, string> = {
  wallpaperColor: 'Wallpaper', taskbar: 'Taskbar', icons: 'Icons', cursor: 'Cursor', dofBlur: 'Focus blur', shake: 'Shake', vignette: 'Vignette',
}
export const settingLabel = (v: object) => Object.keys(v).map((k) => SETTING_NAMES[k] ?? k).join(', ') || 'Setting change'

export default function Timeline() {
  const ed = useEditor()
  const { project, selection, time } = ed
  const duration = projectDuration(project)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [pps, setPps] = useState(80) // pixels per second
  const [snap, setSnap] = useState(true)
  const grab = useRef<Grab | null>(null)
  const scrubbing = useRef(false)
  const latest = useRef({ ed, pps, snap })
  latest.current = { ed, pps, snap }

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
    const move = (ev: MouseEvent) => {
      const { ed, pps, snap } = latest.current
      if (scrubbing.current) { ed.setTime(timeAt(ev.clientX)); return }
      const g = grab.current
      if (!g) return
      let dt = (ev.clientX - g.x0) / pps
      const p = ed.project
      const media = g.kind === 'window'
        ? p.media.find((m) => { const w = p.windows.find((x) => x.id === g.id); return w?.content.type === 'media' && w.content.mediaId === m.id })
        : g.kind === 'audio' ? p.media.find((m) => m.id === p.audio.find((c) => c.id === g.id)?.mediaId) : undefined
      const maxLen = media && media.kind !== 'image' && media.duration > 0 ? media.duration : Infinity
      const doSnap = snap && !ev.altKey
      const pts = doSnap ? snapPoints(p, g.id, ed.time) : []
      const tol = SNAP_PX / pps
      let start = g.start0, end = g.end0, offset = g.offset0
      if (g.mode === 'move') {
        start = Math.max(0, g.start0 + dt)
        if (doSnap) {
          const s1 = snapTime(start, pts, tol), e1 = snapTime(start + (g.end0 - g.start0), pts, tol)
          if (s1 !== start) start = s1
          else if (e1 !== start + (g.end0 - g.start0)) start = e1 - (g.end0 - g.start0)
        }
        start = Math.max(0, start)
        end = start + (g.end0 - g.start0)
      } else if (g.mode === 'start') {
        // trimming the front also moves where the media starts playing
        dt = Math.max(dt, -g.start0, -g.offset0)
        start = g.start0 + dt
        if (doSnap) start = snapTime(start, pts, tol)
        start = Math.min(start, g.end0 - 0.05)
        offset = Math.max(0, g.offset0 + (start - g.start0))
      } else {
        end = g.end0 + dt
        if (doSnap) end = snapTime(end, pts, tol)
        end = Math.max(g.start0 + 0.05, Math.min(end, g.start0 + (maxLen - g.offset0)))
      }
      const r = (v: number) => Math.round(v * 1000) / 1000
      ed.gesture((q) => applySpan(q, g.kind, g.id, r(start), r(end), r(offset)))
    }
    const up = () => {
      scrubbing.current = false
      if (grab.current) { grab.current = null; latest.current.ed.endGesture() }
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
  }, [])

  const startGrab = (ev: React.MouseEvent, kind: SelKind, id: string, mode: Mode) => {
    if (ev.button !== 0) return
    ev.stopPropagation()
    ed.select({ kind, id })
    const s = span(project, kind, id)
    ed.beginGesture()
    grab.current = { kind, id, mode, x0: ev.clientX, start0: s.start, end0: s.end, offset0: s.offset }
  }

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
      className={`block ${cls}${isSel(kind, id) ? ' selected' : ''}`}
      style={{ left: start * pps, width: Math.max(6, (end - start) * pps) }}
      onMouseDown={(e) => startGrab(e, kind, id, 'move')}
      title={`${label}  ${formatTime(start)} → ${formatTime(end)}`}
    >
      {trimStart && <div className="trim left" onMouseDown={(e) => startGrab(e, kind, id, 'start')} />}
      <span className="block-label">{label}</span>
      <div className="trim right" onMouseDown={(e) => startGrab(e, kind, id, 'end')} />
    </div>
  )

  const mediaName = (id: string) => project.media.find((m) => m.id === id)?.name ?? 'Missing media'
  const winName = (id: string) => project.windows.find((w) => w.id === id)?.title ?? '?'

  return (
    <footer className="timeline">
      <div className="timeline-tools">
        <span className="panel-title">Timeline</span>
        <div className="group">
          <button className="icon on" title="Select and move (V)">↖</button>
          <button className={snap ? 'icon on' : 'icon'} title="Snap to edges and the playhead (hold Alt to skip)" onClick={() => setSnap(!snap)}>⋈</button>
        </div>
        <span className="mono small">{formatTime(time)} / {formatTime(duration)}</span>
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
              onMouseDown={(e) => { scrubbing.current = true; ed.setPlaying(false); ed.setTime(timeAt(e.clientX)) }}>
              {ticks.map((t) => (
                <span key={t} className="tick" style={{ left: t * pps }}>{t % 1 === 0 ? `${t}s` : ''}</span>
              ))}
            </div>
          </div>

          <div className="t-row">
            <div className="t-head"><span className="glyph">◎</span> Camera</div>
            <div className="t-lane" style={{ width: contentW }} onMouseDown={() => ed.select(null)}>
              {project.cameraKeys.map((k) => (
                <div key={k.id} className={`diamond${isSel('key', k.id) ? ' selected' : ''}`} style={{ left: k.time * pps }}
                  title={`${k.zoom.toFixed(2)}× at ${formatTime(k.time)}`} onMouseDown={(e) => startGrab(e, 'key', k.id, 'move')} />
              ))}
            </div>
          </div>

          <div className="t-row">
            <div className="t-head"><span className="glyph">➤</span> Cursor</div>
            <div className="t-lane" style={{ width: contentW }} onMouseDown={() => ed.select(null)}>
              {project.cursor.actions.map((a) =>
                block('action', a.id, a.time, a.time + a.duration,
                  a.kind === 'drag' ? `Drag ${winName(a.windowId)}` : a.kind === 'move' ? 'Move' : 'Click',
                  `cursor ${a.kind}`, false))}
            </div>
          </div>

          <div className="t-row">
            <div className="t-head"><span className="glyph">⚙</span> Settings</div>
            <div className="t-lane" style={{ width: contentW }} onMouseDown={() => ed.select(null)}>
              {project.settingChanges.map((c) =>
                block('setting', c.id, c.time, c.time + c.duration, settingLabel(c.values), 'setting', false))}
            </div>
          </div>

          {project.windows.map((w) => (
            <div className="t-row" key={w.id}>
              <div className={`t-head${isSel('window', w.id) ? ' on' : ''}`} onClick={() => ed.select({ kind: 'window', id: w.id })}>
                <span className="glyph">{w.content.type === 'note' ? '▤' : '▭'}</span> <span className="ellipsis">{w.title || 'Untitled'}</span>
              </div>
              <div className="t-lane" style={{ width: contentW }} onMouseDown={() => ed.select(null)}>
                {block('window', w.id, w.start, w.end, w.title || 'Window', w.content.type === 'note' ? 'note' : 'window')}
              </div>
            </div>
          ))}

          <div className="t-row">
            <div className="t-head"><span className="glyph">♪</span> Audio</div>
            <div className="t-lane" style={{ width: contentW }} onMouseDown={() => ed.select(null)}>
              {project.audio.map((c) => block('audio', c.id, c.start, c.start + c.duration, mediaName(c.mediaId), 'audio'))}
            </div>
          </div>

          <div className="playhead" style={{ left: HEAD_W + time * pps }} />
        </div>
      </div>
    </footer>
  )
}
