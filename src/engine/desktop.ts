// Draws the fake desktop: wallpaper media, desktop icons and the taskbar (all in canvas space).

import { DesktopIcon, Project } from '../state/project'
import { Scene } from './evaluate'
import type { Sources } from './draw'

export function drawWallpaperMedia(ctx: CanvasRenderingContext2D, p: Project, sources: Sources) {
  const id = p.wallpaper.mediaId
  if (!id) return
  const src = sources.get(id)
  if (!src) return
  const m = p.media.find((x) => x.id === id)
  const sw = m?.width || p.canvas.width, sh = m?.height || p.canvas.height
  // cover the canvas, cropping the overflow
  const k = Math.max(p.canvas.width / sw, p.canvas.height / sh)
  const w = sw * k, h = sh * k
  ctx.drawImage(src, (p.canvas.width - w) / 2, (p.canvas.height - h) / 2, w, h)
}

export function iconCell(p: Project) {
  const s = p.desktop.icons.scale * (p.canvas.height / 1080)
  const icon = 64 * s
  const label = 15 * s
  return { s, icon, label, cellW: 104 * s, cellH: icon + p.desktop.icons.gap * s + label * 2.6 }
}

/** Icons fill columns from the top-left, like a real desktop. */
export function iconPositions(p: Project) {
  const { cellW, cellH } = iconCell(p)
  const m = p.desktop.icons.margin
  const tb = p.desktop.taskbar
  const top = m + (tb.visible && tb.position === 'top' ? tb.height : 0)
  const usable = p.canvas.height - top - m - (tb.visible && tb.position === 'bottom' ? tb.height : 0)
  const perCol = Math.max(1, Math.floor(usable / cellH))
  return p.desktop.icons.items.map((_, i) => ({
    x: m + Math.floor(i / perCol) * cellW,
    y: top + (i % perCol) * cellH,
  }))
}

export function drawIcons(ctx: CanvasRenderingContext2D, p: Project, scene: Scene, sources: Sources) {
  const a = scene.settings.icons
  if (a <= 0.01 || !p.desktop.icons.items.length) return
  const { s, icon, label, cellW } = iconCell(p)
  const pos = iconPositions(p)
  ctx.save()
  ctx.globalAlpha = a
  p.desktop.icons.items.forEach((it, i) => {
    const { x, y } = pos[i]
    const ix = x + (cellW - icon) / 2
    ctx.save()
    if (p.shadows.icons) {
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = 10 * s * ctx.getTransform().a
      ctx.shadowOffsetY = 3 * s * ctx.getTransform().a
    }
    drawGlyph(ctx, it, ix, y, icon, sources)
    ctx.restore()
    // label with a soft dark backing so it reads on any wallpaper
    ctx.font = `500 ${label}px "Segoe UI", system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.shadowColor = 'rgba(0,0,0,0.75)'
    ctx.shadowBlur = 4 * s * ctx.getTransform().a
    ctx.fillStyle = '#fff'
    wrapLabel(ctx, it.label, x + cellW / 2, y + icon + p.desktop.icons.gap * s, cellW - 6 * s, label * 1.25)
    ctx.shadowColor = 'transparent'
  })
  ctx.restore()
}

function wrapLabel(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, maxW: number, lineH: number) {
  const words = text.split(' ')
  let line = '', lines = 0
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, cx, y + lines * lineH, maxW)
      lines++
      line = w
      if (lines === 2) return
    } else line = test
  }
  if (line) ctx.fillText(line, cx, y + lines * lineH, maxW)
}

function drawGlyph(ctx: CanvasRenderingContext2D, it: DesktopIcon, x: number, y: number, size: number, sources: Sources) {
  const u = size / 64
  ctx.fillStyle = it.color
  switch (it.kind) {
    case 'folder': {
      ctx.beginPath()
      ctx.roundRect(x + 4 * u, y + 10 * u, 24 * u, 12 * u, 3 * u)
      ctx.fill()
      ctx.beginPath()
      ctx.roundRect(x + 4 * u, y + 16 * u, 56 * u, 40 * u, 5 * u)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.18)'
      ctx.fillRect(x + 4 * u, y + 22 * u, 56 * u, 3 * u)
      break
    }
    case 'file': {
      ctx.beginPath()
      ctx.moveTo(x + 12 * u, y + 4 * u)
      ctx.lineTo(x + 42 * u, y + 4 * u)
      ctx.lineTo(x + 54 * u, y + 16 * u)
      ctx.lineTo(x + 54 * u, y + 60 * u)
      ctx.lineTo(x + 12 * u, y + 60 * u)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = 'rgba(0,0,0,0.18)'
      for (let i = 0; i < 4; i++) ctx.fillRect(x + 19 * u, y + (26 + i * 8) * u, (i === 3 ? 18 : 28) * u, 3 * u)
      break
    }
    case 'trash': {
      ctx.beginPath()
      ctx.roundRect(x + 14 * u, y + 16 * u, 36 * u, 44 * u, 4 * u)
      ctx.fill()
      ctx.fillRect(x + 10 * u, y + 9 * u, 44 * u, 5 * u)
      ctx.fillRect(x + 26 * u, y + 4 * u, 12 * u, 5 * u)
      ctx.fillStyle = 'rgba(0,0,0,0.2)'
      for (let i = 0; i < 3; i++) ctx.fillRect(x + (21 + i * 9) * u, y + 22 * u, 3 * u, 32 * u)
      break
    }
    case 'app': {
      ctx.beginPath()
      ctx.roundRect(x + 6 * u, y + 6 * u, 52 * u, 52 * u, 13 * u)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      ctx.beginPath()
      ctx.arc(x + 32 * u, y + 32 * u, 12 * u, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'image': {
      const src = it.mediaId ? sources.get(it.mediaId) : null
      ctx.beginPath()
      ctx.roundRect(x + 4 * u, y + 4 * u, 56 * u, 56 * u, 8 * u)
      if (src) {
        ctx.save()
        ctx.clip()
        ctx.drawImage(src, x + 4 * u, y + 4 * u, 56 * u, 56 * u)
        ctx.restore()
      } else ctx.fill()
      break
    }
  }
}

export function drawTaskbar(ctx: CanvasRenderingContext2D, p: Project, scene: Scene) {
  const a = scene.settings.taskbar
  if (a <= 0.01) return
  const tb = p.desktop.taskbar
  const W = p.canvas.width, H = p.canvas.height
  const h = tb.height
  const y = tb.position === 'bottom' ? H - h : 0
  const dark = tb.style === 'dark'
  const k = ctx.getTransform().a
  ctx.save()
  ctx.globalAlpha = a
  if (p.shadows.taskbar) {
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = 24 * k
    ctx.shadowOffsetY = (tb.position === 'bottom' ? -4 : 4) * k
  }
  ctx.fillStyle = dark ? 'rgba(24,25,30,0.92)' : 'rgba(244,243,239,0.92)'
  ctx.fillRect(0, y, W, h)
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)'
  ctx.fillRect(0, tb.position === 'bottom' ? y : y + h - 1, W, 1)

  const fg = dark ? '#e8e6e1' : '#2a2a2e'
  const pad = h * 0.18
  const btn = h - pad * 2

  // start button: a 2×2 grid of squares
  const sx = pad * 1.5, sy = y + pad
  ctx.fillStyle = '#f5a524'
  const q = btn * 0.22, gap = btn * 0.08, ox = sx + btn / 2 - q - gap / 2, oy = sy + btn / 2 - q - gap / 2
  for (let i = 0; i < 4; i++) {
    ctx.beginPath()
    ctx.roundRect(ox + (i % 2) * (q + gap), oy + Math.floor(i / 2) * (q + gap), q, q, q * 0.25)
    ctx.fill()
  }

  // a button for every window on screen, frontmost highlighted
  if (tb.showWindows && scene.windows.length) {
    const bw = Math.min(W * 0.14, h * 3.6)
    const total = scene.windows.length * (bw + pad)
    let bx = Math.max(sx + btn + pad * 2, W / 2 - total / 2)
    scene.windows.forEach((ws, i) => {
      const front = i === scene.windows.length - 1
      ctx.globalAlpha = a * Math.min(1, ws.look.opacity * 1.5)
      ctx.fillStyle = front ? (dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.09)') : (dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)')
      ctx.beginPath()
      ctx.roundRect(bx, sy, bw, btn, btn * 0.18)
      ctx.fill()
      if (front) {
        ctx.fillStyle = '#f5a524'
        ctx.fillRect(bx + bw * 0.35, sy + btn - 3 * (h / 56), bw * 0.3, 3 * (h / 56))
      }
      ctx.fillStyle = fg
      ctx.font = `500 ${btn * 0.34}px "Segoe UI", system-ui, sans-serif`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(ws.win.title || 'Window', bx + btn * 0.35, sy + btn / 2, bw - btn * 0.7)
      bx += bw + pad
    })
    ctx.globalAlpha = a
  }

  if (tb.clock) {
    ctx.fillStyle = fg
    ctx.font = `500 ${h * 0.3}px "Segoe UI", system-ui, sans-serif`
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText(tb.clock, W - pad * 2, y + h / 2)
  }
  ctx.restore()
}
