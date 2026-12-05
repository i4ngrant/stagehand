// Draws a Scene onto a 2D canvas. Used for both the live preview and the MP4 render.

import { Project, WindowItem } from '../state/project'
import { Scene, windowSize, WindowState } from './evaluate'
import { drawIcons, drawTaskbar, drawWallpaperMedia } from './desktop'
import { drawSubtitles } from './subtitles'

export interface Sources {
  /** A drawable frame for this media, or null while it is still loading. */
  get(mediaId: string): CanvasImageSource | null
}

export interface DrawOptions {
  selectedWindow?: string | null
}

const CHROME = {
  light: { body: '#f4f3ef', bar: '#e6e4de', text: '#3a3a40', line: 'rgba(0,0,0,0.08)' },
  dark: { body: '#1f2026', bar: '#2b2d35', text: '#d9d8d3', line: 'rgba(255,255,255,0.06)' },
  none: { body: 'transparent', bar: 'transparent', text: 'transparent', line: 'transparent' },
}
const DOTS = ['#f0605a', '#f5b83a', '#5ac26a']

/** Canvas-space → pixel transform for the camera. */
export function cameraMatrix(p: Project, scene: Scene, pixelW: number) {
  const s = pixelW / p.canvas.width
  const { zoom, centerX, centerY } = scene.camera
  const k = s * zoom
  const pixelH = p.canvas.height * s
  return { a: k, e: pixelW / 2 - centerX * p.canvas.width * k, f: pixelH / 2 - centerY * p.canvas.height * k }
}

export function drawScene(ctx: CanvasRenderingContext2D, p: Project, scene: Scene, sources: Sources, opts: DrawOptions = {}) {
  const pixelW = ctx.canvas.width
  const pixelH = ctx.canvas.height
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.fillStyle = scene.settings.wallpaperColor
  ctx.fillRect(0, 0, pixelW, pixelH)

  const m = cameraMatrix(p, scene, pixelW)
  const rot = (scene.camera.rotation * Math.PI) / 180
  const place = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    if (rot) {
      ctx.translate(pixelW / 2, pixelH / 2)
      ctx.rotate(rot)
      ctx.translate(-pixelW / 2, -pixelH / 2)
    }
    ctx.transform(m.a, 0, 0, m.a, m.e, m.f)
  }

  const fx = scene.settings.fx
  // depth of field: everything except the focused window goes soft
  const dof = fx.dof
  const focusId = !dof.enabled ? null
    : dof.focus === 'front' ? scene.windows[scene.windows.length - 1]?.win.id ?? null
    : dof.focus
  const blurPx = dof.blur * (pixelW / p.canvas.width)
  const soft = dof.enabled && blurPx > 0.3 ? `blur(${blurPx.toFixed(2)}px)` : 'none'

  // the desktop sits behind every window, so it goes soft with depth of field too
  place()
  ctx.filter = soft
  drawWallpaperMedia(ctx, p, sources)
  drawIcons(ctx, p, scene, sources)

  for (const ws of scene.windows) {
    place()
    ctx.filter = ws.win.id !== focusId ? soft : 'none'
    drawWindow(ctx, p, ws, sources, m.a, opts.selectedWindow === ws.win.id)
  }
  ctx.filter = 'none'
  place()
  drawTaskbar(ctx, p, scene)
  if (scene.cursor.visible) {
    place()
    ctx.globalAlpha = Math.min(1, scene.settings.cursor)
    drawCursor(ctx, p, scene.cursor.x, scene.cursor.y, scene.cursor.pressed)
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  if (fx.lens.enabled) drawLens(ctx, p, fx.lens)
  drawSubtitles(ctx, p, scene.t)
}

let scratch: HTMLCanvasElement | null = null
function scratchCanvas(w: number, h: number) {
  if (!scratch) scratch = document.createElement('canvas')
  if (scratch.width !== w || scratch.height !== h) { scratch.width = w; scratch.height = h }
  return scratch
}

/** Lens: soft edges and a vignette, both strongest in the corners. */
function drawLens(ctx: CanvasRenderingContext2D, p: Project, lens: { vignette: number; edgeBlur: number }) {
  const { vignette, edgeBlur } = lens
  const w = ctx.canvas.width, h = ctx.canvas.height
  const r = Math.hypot(w, h) / 2
  if (edgeBlur > 0) {
    const s = scratchCanvas(w, h)
    const sc = s.getContext('2d')!
    sc.globalCompositeOperation = 'copy'
    sc.filter = `blur(${(edgeBlur * w / p.canvas.width).toFixed(2)}px)`
    sc.drawImage(ctx.canvas, 0, 0)
    sc.filter = 'none'
    sc.globalCompositeOperation = 'destination-in'
    const g = sc.createRadialGradient(w / 2, h / 2, r * 0.45, w / 2, h / 2, r)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(0,0,0,1)')
    sc.fillStyle = g
    sc.fillRect(0, 0, w, h)
    sc.globalCompositeOperation = 'source-over'
    ctx.drawImage(s, 0, 0)
  }
  if (vignette > 0) {
    const g = ctx.createRadialGradient(w / 2, h / 2, r * 0.35, w / 2, h / 2, r)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, `rgba(0,0,0,${Math.min(1, vignette)})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function drawWindow(ctx: CanvasRenderingContext2D, p: Project, ws: WindowState, sources: Sources, pxPerUnit: number, selected: boolean) {
  const w = ws.win
  const { contentW, contentH, titleH, totalW, totalH } = windowSize(w)
  const { opacity, scale, dy } = ws.look
  if (opacity <= 0.001 || scale <= 0.001) return
  const radius = Math.max(6, totalW * 0.012)
  const colors = CHROME[w.chrome]

  ctx.save()
  ctx.translate(ws.x, ws.y + dy)
  ctx.scale(scale, scale)
  ctx.globalAlpha = opacity
  const left = -totalW / 2, top = -totalH / 2

  // body with drop shadow (shadow sizes are in device pixels, so scale them by hand)
  const sh = p.shadows
  if (sh.windows !== 'none') {
    const k = pxPerUnit * scale
    const blur = sh.windows === 'custom' ? sh.blur : 40
    const alpha = sh.windows === 'custom' ? sh.opacity : 0.45
    const offY = sh.windows === 'custom' ? sh.offsetY : 18
    ctx.shadowColor = `rgba(0,0,0,${alpha * opacity})`
    ctx.shadowBlur = blur * k
    ctx.shadowOffsetY = offY * k
  }
  roundRect(ctx, left, top, totalW, totalH, radius)
  ctx.fillStyle = w.content.type === 'note' && w.chrome === 'none' ? w.content.color : colors.body === 'transparent' ? '#000' : colors.body
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetY = 0

  // title bar
  if (titleH > 0) {
    ctx.save()
    roundRect(ctx, left, top, totalW, totalH, radius)
    ctx.clip()
    ctx.fillStyle = colors.bar
    ctx.fillRect(left, top, totalW, titleH)
    ctx.fillStyle = colors.line
    ctx.fillRect(left, top + titleH - 1, totalW, 1)
    const r = titleH * 0.2
    DOTS.forEach((c, i) => {
      ctx.beginPath()
      ctx.arc(left + titleH * 0.6 + i * r * 3.2, top + titleH / 2, r, 0, Math.PI * 2)
      ctx.fillStyle = c
      ctx.fill()
    })
    ctx.fillStyle = colors.text
    ctx.font = `500 ${titleH * 0.42}px "Segoe UI", system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(w.title, 0, top + titleH / 2, totalW * 0.6)
    ctx.restore()
  }

  // content
  const cx = left, cy = top + titleH
  ctx.save()
  roundRect(ctx, left, top, totalW, totalH, radius)
  ctx.clip()
  if (w.content.type === 'note') {
    drawNote(ctx, w, cx, cy, contentW, contentH)
  } else {
    const src = sources.get(w.content.mediaId)
    if (src) ctx.drawImage(src, cx, cy, contentW, contentH)
    else {
      ctx.fillStyle = '#2a2a30'
      ctx.fillRect(cx, cy, contentW, contentH)
    }
  }
  ctx.restore()

  if (selected) {
    ctx.globalAlpha = 1
    ctx.lineWidth = 2 / (pxPerUnit * scale)
    ctx.strokeStyle = '#f5a524'
    roundRect(ctx, left - 3 / pxPerUnit, top - 3 / pxPerUnit, totalW + 6 / pxPerUnit, totalH + 6 / pxPerUnit, radius)
    ctx.stroke()
  }
  ctx.restore()
}

function drawNote(ctx: CanvasRenderingContext2D, w: WindowItem, x: number, y: number, cw: number, chh: number) {
  if (w.content.type !== 'note') return
  ctx.fillStyle = w.content.color
  ctx.fillRect(x, y, cw, chh)
  const size = cw * 0.075
  const pad = cw * 0.08
  ctx.fillStyle = '#2b2a26'
  ctx.font = `500 ${size}px "Segoe UI", system-ui, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  let line = '', ly = y + pad
  const maxW = cw - pad * 2
  const flush = () => { ctx.fillText(line, x + pad, ly); ly += size * 1.3; line = '' }
  for (const para of w.content.text.split('\n')) {
    for (const word of para.split(' ')) {
      const test = line ? `${line} ${word}` : word
      if (ctx.measureText(test).width > maxW && line) { flush(); line = word }
      else line = test
      if (ly > y + chh - pad) return
    }
    flush()
  }
}

export function drawCursor(ctx: CanvasRenderingContext2D, p: Project, x: number, y: number, pressed: boolean) {
  const size = p.canvas.height * 0.032 * p.cursor.size * (pressed ? 0.86 : 1)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 24, size / 24)
  ctx.beginPath()
  // classic arrow, tip at (0,0), 24 units tall
  ctx.moveTo(0, 0)
  ctx.lineTo(0, 22)
  ctx.lineTo(5.2, 17)
  ctx.lineTo(8.6, 24.6)
  ctx.lineTo(12.2, 23)
  ctx.lineTo(8.8, 15.6)
  ctx.lineTo(15.6, 15.6)
  ctx.closePath()
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = 4
  ctx.shadowOffsetY = 1.5
  ctx.fillStyle = '#111'
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 1.6
  ctx.strokeStyle = '#fff'
  ctx.stroke()
  ctx.restore()
}

/** Which window (topmost) is under a canvas-space point at this scene, if any. */
export function hitWindow(scene: Scene, x: number, y: number): WindowState | null {
  for (let i = scene.windows.length - 1; i >= 0; i--) {
    const ws = scene.windows[i]
    const { totalW, totalH } = windowSize(ws.win)
    const s = ws.look.scale
    if (Math.abs(x - ws.x) <= (totalW * s) / 2 && Math.abs(y - (ws.y + ws.look.dy)) <= (totalH * s) / 2) return ws
  }
  return null
}
