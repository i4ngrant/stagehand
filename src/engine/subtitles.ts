// Subtitles: SRT import/export and drawing (in screen space, so the camera doesn't move them).

import { Project, Subtitle, uid } from '../state/project'

const toSec = (h: string, m: string, s: string, ms: string) => Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, '0')) / 1000

export function parseSrt(text: string): Subtitle[] {
  const out: Subtitle[] = []
  const blocks = text.replace(/^﻿/, '').replace(/\r/g, '').split(/\n\s*\n/)
  for (const b of blocks) {
    const lines = b.split('\n').filter((l) => l.trim() !== '')
    const i = lines.findIndex((l) => l.includes('-->'))
    if (i < 0) continue
    const m = /(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)/.exec(lines[i])
    if (!m) continue
    const text = lines.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim()
    if (!text) continue
    out.push({ id: uid('sub'), start: toSec(m[1], m[2], m[3], m[4]), end: toSec(m[5], m[6], m[7], m[8]), text })
  }
  return out.sort((a, b) => a.start - b.start)
}

const stamp = (t: number) => {
  const ms = Math.round(Math.max(0, t) * 1000)
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000)
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${p(h)}:${p(m)}:${p(s)},${p(ms % 1000, 3)}`
}

export function formatSrt(subs: Subtitle[]): string {
  return [...subs].sort((a, b) => a.start - b.start)
    .map((s, i) => `${i + 1}\n${stamp(s.start)} --> ${stamp(s.end)}\n${s.text}\n`).join('\n')
}

/** Split a script into subtitle-sized pieces spread over a duration, by sentence. */
export function splitIntoSubtitles(text: string, start: number, duration: number): Subtitle[] {
  const parts = text.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]*\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? []
  const chunks: string[] = []
  for (const part of parts) {
    // long sentences break at about 12 words
    const words = part.split(' ')
    for (let i = 0; i < words.length; i += 12) chunks.push(words.slice(i, i + 12).join(' '))
  }
  const total = chunks.reduce((n, c) => n + c.length, 0) || 1
  let t = start
  return chunks.map((c) => {
    const d = (duration * c.length) / total
    const s = { id: uid('sub'), start: +t.toFixed(3), end: +(t + d).toFixed(3), text: c }
    t += d
    return s
  })
}

export function drawSubtitles(ctx: CanvasRenderingContext2D, p: Project, t: number) {
  const st = p.subtitleStyle
  if (!st.visible) return
  const sub = p.subtitles.find((s) => t >= s.start && t < s.end)
  if (!sub) return
  const k = ctx.canvas.width / p.canvas.width
  const size = st.size * k
  const W = ctx.canvas.width, H = ctx.canvas.height
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const maxW = W * 0.8
  const lines: string[] = []
  for (const para of sub.text.split('\n')) {
    let line = ''
    for (const w of para.split(' ')) {
      const test = line ? `${line} ${w}` : w
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w } else line = test
    }
    if (line) lines.push(line)
  }
  const lh = size * 1.3
  const blockH = lines.length * lh
  const top = st.position === 'bottom' ? H - st.margin * k - blockH : st.margin * k
  lines.forEach((line, i) => {
    const y = top + i * lh + lh / 2
    if (st.box) {
      const w = ctx.measureText(line).width + size * 0.8
      ctx.fillStyle = 'rgba(0,0,0,0.62)'
      ctx.beginPath()
      ctx.roundRect(W / 2 - w / 2, y - lh / 2, w, lh, size * 0.18)
      ctx.fill()
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.9)'
      ctx.shadowBlur = size * 0.25
    }
    ctx.fillStyle = st.color
    ctx.fillText(line, W / 2, y)
  })
  ctx.restore()
}
