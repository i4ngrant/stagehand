// Pure editing operations on a project. Each returns a new project.

import { cameraAt, cursorAt, grabOffset } from '../engine/evaluate'
import { AudioClip, CursorAction, MediaItem, NOTE_COLORS, Project, SettingChange, Subtitle, uid, WindowItem } from './project'

export type SelKind = 'window' | 'action' | 'key' | 'audio' | 'setting' | 'subtitle'
export interface Selection { kind: SelKind; id: string }

const round = (v: number, step = 0.01) => Math.round(v / step) * step

function baseWindow(p: Project, t: number): Omit<WindowItem, 'content' | 'aspect' | 'title' | 'end'> {
  const { width, height } = p.canvas
  // new windows land in the middle, nudged so stacked ones don't hide each other
  const n = p.windows.filter((w) => t >= w.start && t < w.end).length
  return {
    id: uid('win'),
    x: width / 2 + n * width * 0.03,
    y: height / 2 + n * height * 0.03,
    width: Math.round(Math.min(width, height * 1.6) * 0.5),
    start: round(t),
    mediaOffset: 0,
    speed: 1,
    volume: 1,
    chrome: 'light',
    entrance: { style: 'pop', duration: 0.45 },
    exit: { style: 'fade', duration: 0.3 },
  }
}

export function addMediaWindow(p: Project, m: MediaItem, t: number): [Project, string] {
  const base = baseWindow(p, t)
  const aspect = m.width && m.height ? m.width / m.height : 16 / 9
  // keep tall media from overflowing the canvas
  const maxH = p.canvas.height * 0.7
  const width = Math.round(Math.min(base.width, maxH * aspect))
  const length = m.kind === 'video' && m.duration > 0 ? m.duration : 5
  const w: WindowItem = { ...base, width, title: m.name, content: { type: 'media', mediaId: m.id }, aspect, end: round(t + length) }
  return [{ ...p, windows: [...p.windows, w] }, w.id]
}

export function addNoteWindow(p: Project, t: number): [Project, string] {
  const base = baseWindow(p, t)
  const color = NOTE_COLORS[p.windows.length % NOTE_COLORS.length]
  const w: WindowItem = {
    ...base,
    width: Math.round(base.width * 0.6),
    title: 'Note',
    content: { type: 'note', text: 'Write your note here', color },
    aspect: 1.25,
    end: round(t + 5),
  }
  return [{ ...p, windows: [...p.windows, w] }, w.id]
}

export function addAudioClip(p: Project, m: MediaItem, t: number): [Project, string] {
  const c: AudioClip = { id: uid('aud'), mediaId: m.id, start: round(t), offset: 0, duration: m.duration || 5, volume: 1, speed: 1 }
  return [{ ...p, audio: [...p.audio, c] }, c.id]
}

const clampTo = (v: number, max: number) => Math.min(max * 0.95, Math.max(max * 0.05, v))

export function addMove(p: Project, t: number): [Project, string] {
  const { cursor } = cursorAt(p, t)
  const a: CursorAction = {
    id: uid('act'), kind: 'move', time: round(t), duration: 0.8, ease: 'easeInOut',
    x: Math.round(clampTo(cursor.x - p.canvas.width * 0.15, p.canvas.width)),
    y: Math.round(clampTo(cursor.y - p.canvas.height * 0.1, p.canvas.height)),
  }
  return [{ ...p, cursor: { ...p.cursor, actions: [...p.cursor.actions, a] } }, a.id]
}

export function addDrag(p: Project, windowId: string, t: number): [Project, string] {
  const w = p.windows.find((x) => x.id === windowId)
  if (!w) return [p, '']
  const pos = cursorAt(p, t).positions.get(windowId)!
  const g = grabOffset(w)
  const a: CursorAction = {
    id: uid('act'), kind: 'drag', windowId, time: round(t), duration: 1.4, ease: 'easeInOut',
    x: Math.round(clampTo(pos.x + g.dx + p.canvas.width * 0.12, p.canvas.width)),
    y: Math.round(clampTo(pos.y + g.dy + p.canvas.height * 0.06, p.canvas.height)),
  }
  return [{ ...p, cursor: { ...p.cursor, actions: [...p.cursor.actions, a] } }, a.id]
}

export function addClick(p: Project, t: number): [Project, string] {
  const a: CursorAction = { id: uid('act'), kind: 'click', time: round(t), duration: 0.25 }
  return [{ ...p, cursor: { ...p.cursor, actions: [...p.cursor.actions, a] } }, a.id]
}

export function addCameraKey(p: Project, t: number): [Project, string] {
  const existing = p.cameraKeys.find((k) => Math.abs(k.time - t) < 0.01)
  if (existing) return [p, existing.id]
  const cam = cameraAt(p, t)
  const key = { id: uid('cam'), time: round(t), ease: 'easeInOut' as const, ...cam }
  return [{ ...p, cameraKeys: [...p.cameraKeys, key] }, key.id]
}

export function removeSelection(p: Project, sel: Selection): Project {
  switch (sel.kind) {
    case 'window':
      return {
        ...p,
        windows: p.windows.filter((w) => w.id !== sel.id),
        // drags of a deleted window go with it
        cursor: { ...p.cursor, actions: p.cursor.actions.filter((a) => !(a.kind === 'drag' && a.windowId === sel.id)) },
      }
    case 'action':
      return { ...p, cursor: { ...p.cursor, actions: p.cursor.actions.filter((a) => a.id !== sel.id) } }
    case 'key':
      return { ...p, cameraKeys: p.cameraKeys.filter((k) => k.id !== sel.id) }
    case 'audio':
      return { ...p, audio: p.audio.filter((c) => c.id !== sel.id) }
    case 'setting':
      return { ...p, settingChanges: p.settingChanges.filter((c) => c.id !== sel.id) }
    case 'subtitle':
      return { ...p, subtitles: p.subtitles.filter((s) => s.id !== sel.id) }
  }
}

export function addSettingChange(p: Project, t: number): [Project, string] {
  const c: SettingChange = { id: uid('set'), time: round(t), duration: 0.6, values: {} }
  return [{ ...p, settingChanges: [...p.settingChanges, c] }, c.id]
}

export function updateSetting(p: Project, id: string, patch: Partial<SettingChange>): Project {
  return { ...p, settingChanges: p.settingChanges.map((c) => (c.id === id ? { ...c, ...patch } : c)) }
}

export function addSubtitle(p: Project, t: number, text = 'New subtitle'): [Project, string] {
  // fill the gap up to the next subtitle, at most 3 seconds
  const next = p.subtitles.filter((s) => s.start > t).sort((a, b) => a.start - b.start)[0]
  const end = Math.min(t + 3, next ? next.start : Infinity)
  const s: Subtitle = { id: uid('sub'), start: round(t), end: round(Math.max(end, t + 0.5)), text }
  return [{ ...p, subtitles: [...p.subtitles, s] }, s.id]
}

export function updateSubtitle(p: Project, id: string, patch: Partial<Subtitle>): Project {
  return { ...p, subtitles: p.subtitles.map((s) => (s.id === id ? { ...s, ...patch } : s)) }
}

export function updateWindow(p: Project, id: string, patch: Partial<WindowItem>): Project {
  return { ...p, windows: p.windows.map((w) => (w.id === id ? { ...w, ...patch } : w)) }
}

export function updateAction(p: Project, id: string, patch: Record<string, unknown>): Project {
  return { ...p, cursor: { ...p.cursor, actions: p.cursor.actions.map((a) => (a.id === id ? ({ ...a, ...patch } as CursorAction) : a)) } }
}

export function updateKey(p: Project, id: string, patch: Record<string, unknown>): Project {
  return { ...p, cameraKeys: p.cameraKeys.map((k) => (k.id === id ? { ...k, ...patch } : k)) }
}

export function updateAudio(p: Project, id: string, patch: Partial<AudioClip>): Project {
  return { ...p, audio: p.audio.map((c) => (c.id === id ? { ...c, ...patch } : c)) }
}

/** Move a window up or down the stacking order. */
export function restack(p: Project, id: string, dir: 1 | -1): Project {
  const i = p.windows.findIndex((w) => w.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= p.windows.length) return p
  const windows = [...p.windows]
  ;[windows[i], windows[j]] = [windows[j], windows[i]]
  return { ...p, windows }
}

/** Snap a time to the nearest candidate within `tolerance` seconds. */
export function snapTime(t: number, candidates: number[], tolerance: number): number {
  let best = t, bestD = tolerance
  for (const c of candidates) {
    const d = Math.abs(c - t)
    if (d < bestD) { best = c; bestD = d }
  }
  return best
}

/** Edges other things can snap to, leaving out the item being dragged. */
export function snapPoints(p: Project, exclude: string | null, playhead: number): number[] {
  const pts = [0, playhead]
  for (const w of p.windows) if (w.id !== exclude) pts.push(w.start, w.end)
  for (const a of p.cursor.actions) if (a.id !== exclude) pts.push(a.time, a.time + a.duration)
  for (const k of p.cameraKeys) if (k.id !== exclude) pts.push(k.time)
  for (const c of p.audio) if (c.id !== exclude) pts.push(c.start, c.start + c.duration)
  for (const c of p.settingChanges) if (c.id !== exclude) pts.push(c.time, c.time + c.duration)
  for (const s of p.subtitles) if (s.id !== exclude) pts.push(s.start, s.end)
  return pts
}

/**
 * Blade: cut a window or audio clip in two at time t. The second half picks up exactly
 * where the first left off (same spot on screen, same frame of video), with no
 * exit/entrance animation at the cut, and later cursor drags follow the second half.
 */
export function blade(p: Project, sel: Selection, t: number): [Project, string | null] {
  t = round(t, 0.001)
  if (sel.kind === 'window') {
    const w = p.windows.find((x) => x.id === sel.id)
    if (!w || t <= w.start + 0.02 || t >= w.end - 0.02) return [p, null]
    const pos = cursorAt(p, t).positions.get(w.id)!
    const second: WindowItem = {
      ...w,
      id: uid('win'),
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      start: t,
      mediaOffset: w.mediaOffset + (t - w.start) * (w.speed || 1),
      entrance: { ...w.entrance, style: 'none' },
    }
    const first: WindowItem = { ...w, end: t, exit: { ...w.exit, style: 'none' } }
    const i = p.windows.findIndex((x) => x.id === w.id)
    const windows = [...p.windows.slice(0, i), first, second, ...p.windows.slice(i + 1)]
    const actions = p.cursor.actions.map((a) => (a.kind === 'drag' && a.windowId === w.id && a.time >= t ? { ...a, windowId: second.id } : a))
    return [{ ...p, windows, cursor: { ...p.cursor, actions } }, second.id]
  }
  if (sel.kind === 'audio') {
    const c = p.audio.find((x) => x.id === sel.id)
    if (!c || t <= c.start + 0.02 || t >= c.start + c.duration - 0.02) return [p, null]
    const cut = t - c.start
    const second: AudioClip = { ...c, id: uid('aud'), start: t, offset: c.offset + cut * (c.speed || 1), duration: c.duration - cut }
    const i = p.audio.findIndex((x) => x.id === c.id)
    const audio = [...p.audio.slice(0, i), { ...c, duration: cut }, second, ...p.audio.slice(i + 1)]
    return [{ ...p, audio }, second.id]
  }
  return [p, null]
}
