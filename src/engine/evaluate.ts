// Pure scene evaluation: given a project and a time, where is everything?
// Preview, render and tests all go through this, so what you see is what renders.

import { Animation, Camera, CameraKey, CursorAction, Ease, Motion, Project, WindowItem } from '../state/project'
import { LiveSettings, settingsAt } from './settings'

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const lerp = (a: number, b: number, p: number) => a + (b - a) * p

export function ease(kind: Ease, p: number): number {
  p = clamp01(p)
  switch (kind) {
    case 'linear': return p
    case 'easeIn': return p * p * p
    case 'easeOut': return 1 - (1 - p) ** 3
    case 'easeInOut': return p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2
    case 'spring': return p >= 1 ? 1 : 1 - Math.exp(-7 * p) * Math.cos(9 * p)
  }
}

const backOut = (p: number) => {
  const c1 = 1.70158, c3 = c1 + 1
  return 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2
}

// ---------- window geometry ----------

export function windowSize(w: WindowItem) {
  const contentH = w.width / w.aspect
  const titleH = w.chrome === 'none' ? 0 : Math.max(24, Math.round(w.width * 0.04))
  return { contentW: w.width, contentH, titleH, totalW: w.width, totalH: contentH + titleH }
}

/** Where the cursor grabs a window to drag it: the middle of its title bar. */
export function grabOffset(w: WindowItem) {
  const { totalH, titleH } = windowSize(w)
  return { dx: 0, dy: titleH ? -totalH / 2 + titleH / 2 : 0 }
}

// ---------- camera ----------

export function cameraAt(p: Project, t: number): Camera {
  const keys = [...p.cameraKeys].sort((a, b) => a.time - b.time)
  if (!keys.length) return p.camera
  if (t <= keys[0].time) return pick(keys[0])
  const last = keys[keys.length - 1]
  if (t >= last.time) return pick(last)
  let i = 1
  while (keys[i].time < t) i++
  const a = keys[i - 1], b = keys[i]
  const e = ease(b.ease, (t - a.time) / Math.max(1e-6, b.time - a.time))
  return {
    // zoom interpolates in log space so 1× → 4× feels even
    zoom: Math.exp(lerp(Math.log(a.zoom), Math.log(b.zoom), e)),
    centerX: lerp(a.centerX, b.centerX, e),
    centerY: lerp(a.centerY, b.centerY, e),
  }
}
const pick = (k: CameraKey): Camera => ({ zoom: k.zoom, centerX: k.centerX, centerY: k.centerY })

// ---------- cursor and drags ----------

export const DRAG_APPROACH = 0.4 // share of a drag spent travelling to the title bar

export interface CursorState {
  x: number
  y: number
  pressed: boolean
  visible: boolean
}

export interface CursorResult {
  cursor: CursorState
  positions: Map<string, { x: number; y: number }> // window centres after drags
  dragging: string | null
}

export const sortedActions = (actions: CursorAction[]) => [...actions].sort((a, b) => a.time - b.time)

export function cursorAt(p: Project, t: number): CursorResult {
  const positions = new Map<string, { x: number; y: number }>()
  for (const w of p.windows) positions.set(w.id, { x: w.x, y: w.y })
  const byId = new Map(p.windows.map((w) => [w.id, w]))
  let x = p.cursor.startX, y = p.cursor.startY
  let pressed = false
  let dragging: string | null = null

  for (const a of sortedActions(p.cursor.actions)) {
    if (a.time > t) break
    const prog = a.duration > 0 ? (t - a.time) / a.duration : 1
    const done = prog >= 1
    if (a.kind === 'move') {
      const e = ease(a.ease, prog)
      x = lerp(x, a.x, e)
      y = lerp(y, a.y, e)
    } else if (a.kind === 'click') {
      if (!done && prog < 0.5) pressed = true
    } else if (a.kind === 'drag') {
      const w = byId.get(a.windowId)
      if (!w) continue
      const pos = positions.get(w.id)!
      const g = grabOffset(w)
      const gx = pos.x + g.dx, gy = pos.y + g.dy
      if (prog < DRAG_APPROACH) {
        const e = ease('easeInOut', prog / DRAG_APPROACH)
        x = lerp(x, gx, e)
        y = lerp(y, gy, e)
      } else {
        const e = ease(a.ease, (prog - DRAG_APPROACH) / (1 - DRAG_APPROACH))
        x = lerp(gx, a.x, e)
        y = lerp(gy, a.y, e)
        positions.set(w.id, { x: x - g.dx, y: y - g.dy })
        if (!done) { pressed = true; dragging = w.id }
      }
    }
  }
  return { cursor: { x, y, pressed, visible: p.cursor.visible }, positions, dragging }
}

// ---------- window entrance / exit ----------

export interface Look {
  opacity: number
  scale: number
  dy: number
}

export function animate(style: Animation, p: number, slideDistance: number): Look {
  p = clamp01(p)
  switch (style) {
    case 'none': return { opacity: 1, scale: 1, dy: 0 }
    case 'fade': return { opacity: ease('easeOut', p), scale: 1, dy: 0 }
    case 'pop': return { opacity: clamp01(p * 3), scale: 0.6 + 0.4 * backOut(p), dy: 0 }
    case 'zoom': return { opacity: clamp01(p * 2), scale: 0.15 + 0.85 * ease('easeOut', p), dy: 0 }
    case 'slide': return { opacity: clamp01(p * 2), scale: 1, dy: (1 - ease('easeOut', p)) * slideDistance }
  }
}

function motionProgress(m: Motion, elapsed: number) {
  return m.style === 'none' || m.duration <= 0 ? 1 : elapsed / m.duration
}

export interface WindowState {
  win: WindowItem
  x: number
  y: number
  look: Look
  mediaTime: number // where its video should be
}

export interface SceneCamera extends Camera {
  rotation: number // degrees, from shake
}

export interface Scene {
  t: number
  camera: SceneCamera
  windows: WindowState[]
  cursor: CursorState
  settings: LiveSettings
}

export function isVisible(w: WindowItem, t: number) {
  return t >= w.start && t < w.end
}

export function evaluate(p: Project, t: number): Scene {
  const { cursor, positions } = cursorAt(p, t)
  const slide = p.canvas.height * 0.12
  const windows: WindowState[] = []
  for (const w of p.windows) {
    if (!isVisible(w, t)) continue
    const inn = animate(w.entrance.style, motionProgress(w.entrance, t - w.start), slide)
    const out = animate(w.exit.style, motionProgress(w.exit, w.end - t), slide)
    const pos = positions.get(w.id)!
    windows.push({
      win: w,
      x: pos.x,
      y: pos.y,
      look: { opacity: inn.opacity * out.opacity, scale: inn.scale * out.scale, dy: inn.dy + out.dy },
      mediaTime: w.mediaOffset + (t - w.start) * (w.speed || 1),
    })
  }
  const settings = settingsAt(p, t)
  const cam = shaken({ ...p, effects: settings.fx }, cameraAt(p, t), t)
  return { t, camera: cam, windows, cursor: { ...cursor, visible: settings.cursor > 0.01 }, settings }
}

// ---------- camera shake ----------

/** Smooth, repeatable wobble in -1..1 (sum of detuned sines, so it never visibly loops). */
export function wobble(t: number, seed: number): number {
  const a = Math.sin(t * 2.1 + seed * 1.7) * 0.5
  const b = Math.sin(t * 4.7 + seed * 3.1) * 0.3
  const c = Math.sin(t * 9.3 + seed * 5.3) * 0.2
  return a + b + c
}

export function shaken(p: Project, cam: Camera, t: number): SceneCamera {
  const s = p.effects.shake
  if (!s.enabled || s.amount <= 0) return { ...cam, rotation: 0 }
  const k = t * s.speed * Math.PI
  // amount is in canvas pixels at 1× zoom; divide by zoom so a close-up doesn't shake wildly
  const dx = (wobble(k, 1) * s.amount) / cam.zoom / p.canvas.width
  const dy = (wobble(k, 2) * s.amount) / cam.zoom / p.canvas.height
  return { ...cam, centerX: cam.centerX + dx, centerY: cam.centerY + dy, rotation: wobble(k, 3) * s.rotation }
}
