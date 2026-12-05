import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../editor'
import { evaluate } from '../engine/evaluate'
import { cameraMatrix, drawScene, hitWindow } from '../engine/draw'
import { fitRect, projectDuration } from '../state/project'
import { addCameraKey, addClick, addMediaWindow, addMove, addNoteWindow, updateAction, updateWindow } from '../state/edit'
import { MEDIA_DRAG_TYPE } from './MediaPool'
import { formatTime } from './Timeline'

const MARGIN = typeof window !== 'undefined' && window.innerWidth < 820 ? 8 : 40
const HANDLE_PX = 9

type Drag =
  | { kind: 'window'; id: string; startX: number; startY: number; baseX: number; baseY: number }
  | { kind: 'target'; id: string; startX: number; startY: number; baseX: number; baseY: number }

/** The preview: draws the scene every frame and lets you move windows and cursor targets. */
export default function Stage({ loop, setLoop }: { loop: boolean; setLoop(v: boolean): void }) {
  const ed = useEditor()
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [box, setBox] = useState({ w: 800, h: 450 })
  const [viewZoom, setViewZoom] = useState(1)
  const [muted, setMuted] = useState(false)
  const drag = useRef<Drag | null>(null)
  const latest = useRef(ed)
  latest.current = ed

  useEffect(() => {
    const el = boxRef.current!
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => { ed.library.muted = muted }, [muted, ed.library])

  const { width, height } = ed.project.canvas
  const fit = fitRect(width, height, Math.max(box.w - MARGIN * 2, 50), Math.max(box.h - MARGIN * 2, 50))
  const cssW = Math.round(fit.width * viewZoom)
  const cssH = Math.round(fit.height * viewZoom)

  // Draw continuously so loading videos and seeks show up without extra bookkeeping.
  useEffect(() => {
    const c = canvasRef.current!
    const dpr = window.devicePixelRatio || 1
    c.width = Math.round(cssW * dpr)
    c.height = Math.round(cssH * dpr)
    const ctx = c.getContext('2d')!
    let raf = 0
    const frame = () => {
      const e = latest.current
      const scene = evaluate(e.project, e.time)
      e.library.update(e.project, scene, e.playing)
      const selWin = e.selection?.kind === 'window' ? e.selection.id : null
      drawScene(ctx, e.project, scene, e.library, { selectedWindow: e.playing ? null : selWin })
      if (!e.playing) drawHandles(ctx)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [cssW, cssH])

  /** The selected cursor action's target, in canvas units. */
  function targetOf() {
    const e = latest.current
    if (e.selection?.kind !== 'action') return null
    const a = e.project.cursor.actions.find((x) => x.id === e.selection!.id)
    if (!a || a.kind === 'click') return null
    return { id: a.id, x: a.x, y: a.y }
  }

  function drawHandles(ctx: CanvasRenderingContext2D) {
    const t = targetOf()
    if (!t) return
    const e = latest.current
    const m = cameraMatrix(e.project, evaluate(e.project, e.time), ctx.canvas.width)
    const px = t.x * m.a + m.e, py = t.y * m.a + m.f
    const dpr = window.devicePixelRatio || 1
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.beginPath()
    ctx.arc(px, py, HANDLE_PX * dpr, 0, Math.PI * 2)
    ctx.lineWidth = 2 * dpr
    ctx.strokeStyle = '#f5a524'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(px, py, 2.5 * dpr, 0, Math.PI * 2)
    ctx.fillStyle = '#f5a524'
    ctx.fill()
  }

  /** Mouse position in canvas units (what windows and the cursor use). */
  function toCanvas(clientX: number, clientY: number) {
    const c = canvasRef.current!
    const r = c.getBoundingClientRect()
    const scale = c.width / r.width
    const e = latest.current
    const m = cameraMatrix(e.project, evaluate(e.project, e.time), c.width)
    const px = (clientX - r.left) * scale, py = (clientY - r.top) * scale
    return { x: (px - m.e) / m.a, y: (py - m.f) / m.a, pxPerUnit: m.a / scale }
  }

  const onMouseDown = (ev: React.PointerEvent) => {
    if (ev.button !== 0) return
    const pt = toCanvas(ev.clientX, ev.clientY)
    const t = targetOf()
    if (t && Math.hypot(pt.x - t.x, pt.y - t.y) * pt.pxPerUnit <= HANDLE_PX + 4) {
      ed.beginGesture()
      drag.current = { kind: 'target', id: t.id, startX: pt.x, startY: pt.y, baseX: t.x, baseY: t.y }
      return
    }
    const hit = hitWindow(evaluate(ed.project, ed.time), pt.x, pt.y)
    if (!hit) { ed.select(null); return }
    ed.select({ kind: 'window', id: hit.win.id })
    ed.beginGesture()
    drag.current = { kind: 'window', id: hit.win.id, startX: pt.x, startY: pt.y, baseX: hit.win.x, baseY: hit.win.y }
  }

  useEffect(() => {
    const move = (ev: PointerEvent) => {
      const d = drag.current
      if (!d) return
      const pt = toCanvas(ev.clientX, ev.clientY)
      const x = Math.round(d.baseX + pt.x - d.startX)
      const y = Math.round(d.baseY + pt.y - d.startY)
      const e = latest.current
      if (d.kind === 'window') e.gesture((p) => updateWindow(p, d.id, { x, y }))
      else e.gesture((p) => updateAction(p, d.id, { x, y }))
    }
    const up = () => {
      if (!drag.current) return
      drag.current = null
      latest.current.endGesture()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up) }
  }, [])

  const onDrop = (ev: React.DragEvent) => {
    ev.preventDefault()
    const pt = toCanvas(ev.clientX, ev.clientY)
    const id = ev.dataTransfer.getData(MEDIA_DRAG_TYPE)
    if (id) {
      const m = ed.project.media.find((x) => x.id === id)
      if (!m || m.kind === 'audio') return
      const [q, wid] = addMediaWindow(ed.project, m, ed.time)
      ed.update(() => updateWindow(q, wid, { x: Math.round(pt.x), y: Math.round(pt.y) }))
      ed.select({ kind: 'window', id: wid })
      return
    }
    const paths = [...ev.dataTransfer.files].map((f) => window.stagehand?.pathForFile(f) ?? '').filter(Boolean)
    if (paths.length) ed.importFiles(paths, pt)
  }

  const add = (fn: typeof addMove, kind: 'action' | 'window' | 'key') => {
    const [q, id] = fn(ed.project, ed.time)
    ed.update(() => q)
    ed.select({ kind, id })
  }

  // keep the drag-target handle honest: show which window a selected drag moves
  const selAction = ed.selection?.kind === 'action' ? ed.project.cursor.actions.find((a) => a.id === ed.selection!.id) : null
  const dragHint = selAction?.kind === 'drag' ? ed.project.windows.find((w) => w.id === selAction.windowId) : null

  return (
    <main className="stage-area">
      <div className="stage-tools">
        <button className="tool" title="Add a sticky-note window at the playhead" onClick={() => add(addNoteWindow, 'window')}>▭<span>Note</span></button>
        <button className="tool" title="Add a cursor move at the playhead" onClick={() => add(addMove, 'action')}>➤<span>Move</span></button>
        <button className="tool" title="Add a cursor click at the playhead" onClick={() => add(addClick, 'action')}>◉<span>Click</span></button>
        <button className="tool" title="Add a camera keyframe at the playhead" onClick={() => add(addCameraKey, 'key')}>◎<span>Cam key</span></button>
      </div>
      <div className="stage-box" ref={boxRef} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
        <canvas ref={canvasRef} className="stage-canvas" style={{ width: cssW, height: cssH }} onPointerDown={onMouseDown} />
      </div>
      {dragHint && (
        <div className="stage-hint">
          Dragging “{dragHint.title}”: move the orange ring to where its title bar should end up.
        </div>
      )}
      <div className="stage-controls">
        <div className="group">
          <button className="icon" title="Play / pause (Space)" onClick={() => ed.setPlaying(!ed.playing)}>{ed.playing ? '❚❚' : '▶'}</button>
          <button className={loop ? 'icon on' : 'icon'} title="Loop" onClick={() => setLoop(!loop)}>⟳</button>
          <button className={muted ? 'icon on' : 'icon'} title="Mute preview" onClick={() => setMuted(!muted)}>{muted ? '🔇' : '🔊'}</button>
          <span className="mono small">{formatTime(ed.time)} / {formatTime(projectDuration(ed.project))}</span>
        </div>
        <div className="spacer" />
        <div className="group">
          <button className="icon" onClick={() => setViewZoom((z) => Math.max(0.25, z / 1.25))}>−</button>
          <span className="small mono">{Math.round(viewZoom * 100)}%</span>
          <button className="icon" onClick={() => setViewZoom((z) => Math.min(4, z * 1.25))}>+</button>
          <button onClick={() => setViewZoom(1)}>Fit</button>
        </div>
      </div>
    </main>
  )
}
