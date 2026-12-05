// The project document: everything that is saved in a .stagehand file.
// Positions are in canvas pixels; times are in seconds.

export const FORMAT_VERSION = 2

export interface CanvasPreset {
  id: string
  label: string
  width: number
  height: number
}

export const CANVAS_PRESETS: CanvasPreset[] = [
  { id: '1080p', label: 'Landscape 1920×1080', width: 1920, height: 1080 },
  { id: '4k', label: 'Landscape 3840×2160', width: 3840, height: 2160 },
  { id: 'square', label: 'Square 2000×2000', width: 2000, height: 2000 },
  { id: 'vertical', label: 'Vertical 1080×1920', width: 1080, height: 1920 },
]

export const WALLPAPER_SWATCHES = [
  '#1c2b4a', '#d8613c', '#26262b', '#0f1a2e', '#24493a', '#463461',
  '#5a3a2a', '#525b6b', '#c9c6be', '#f2f1ec', '#2f9e55', '#1f5fd1',
]

export const NOTE_COLORS = ['#ffe58a', '#ffc2a8', '#bfe8c4', '#bcd8ff', '#e3ccff', '#f4f2ee']

export type Ease = 'linear' | 'easeInOut' | 'easeOut' | 'easeIn' | 'spring'

export interface Camera {
  zoom: number
  centerX: number // 0..1 of canvas width
  centerY: number // 0..1 of canvas height
}

export interface CameraKey extends Camera {
  id: string
  time: number
  ease: Ease // how the camera arrives at this key from the previous one
}

export type MediaKind = 'video' | 'image' | 'audio'

export interface MediaItem {
  id: string
  name: string
  kind: MediaKind
  path: string
  width: number
  height: number
  duration: number // seconds; 0 for images
  hasAudio: boolean
}

export type Animation = 'pop' | 'fade' | 'slide' | 'zoom' | 'none'

export interface Motion {
  style: Animation
  duration: number
}

export type WindowContent =
  | { type: 'media'; mediaId: string }
  | { type: 'note'; text: string; color: string }

export type Chrome = 'light' | 'dark' | 'none'

export interface WindowItem {
  id: string
  title: string
  content: WindowContent
  x: number // centre, before any drags
  y: number
  width: number // content width; height follows the content's aspect ratio
  aspect: number // width / height of the content
  start: number
  end: number
  mediaOffset: number // seconds into the video at the window's start
  speed: number // playback rate of its video (retime)
  volume: number
  chrome: Chrome
  entrance: Motion
  exit: Motion
}

export type CursorAction =
  | { id: string; kind: 'move'; time: number; duration: number; x: number; y: number; ease: Ease }
  | { id: string; kind: 'drag'; time: number; duration: number; windowId: string; x: number; y: number; ease: Ease }
  | { id: string; kind: 'click'; time: number; duration: number }

export interface CursorTrack {
  visible: boolean
  startX: number
  startY: number
  size: number
  actions: CursorAction[]
}

export interface AudioClip {
  id: string
  mediaId: string
  start: number
  offset: number
  duration: number
  volume: number
  speed: number
}

export interface Shadows {
  windows: 'default' | 'custom' | 'none'
  icons: boolean
  taskbar: boolean
  blur: number
  opacity: number
  offsetY: number
}

export type IconKind = 'folder' | 'file' | 'trash' | 'app' | 'image'

export interface DesktopIcon {
  id: string
  label: string
  kind: IconKind
  color: string
  mediaId?: string // for kind 'image'
}

export interface Desktop {
  taskbar: { visible: boolean; position: 'bottom' | 'top'; style: 'light' | 'dark'; height: number; clock: string; showWindows: boolean }
  icons: { visible: boolean; scale: number; margin: number; gap: number; items: DesktopIcon[] }
}

export const defaultDesktop = (): Desktop => ({
  taskbar: { visible: false, position: 'bottom', style: 'dark', height: 56, clock: '9:41', showWindows: true },
  icons: { visible: true, scale: 1, margin: 24, gap: 6, items: [] },
})

/** What a setting change can change. Numbers and colours blend over the change's duration. */
export interface SettingValues {
  wallpaperColor?: string
  taskbar?: boolean
  icons?: boolean
  cursor?: boolean
  dofBlur?: number
  shake?: number
  vignette?: number
}

export interface SettingChange {
  id: string
  time: number
  duration: number
  values: SettingValues
}

export interface Subtitle {
  id: string
  start: number
  end: number
  text: string
}

export interface SubtitleStyle {
  visible: boolean
  size: number // px at the canvas height
  position: 'bottom' | 'top'
  margin: number
  color: string
  box: boolean // dark backing box
}

export interface Effects {
  dof: { enabled: boolean; blur: number; focus: 'front' | string } // focus: frontmost window or a window id
  shake: { enabled: boolean; amount: number; speed: number; rotation: number }
  lens: { enabled: boolean; vignette: number; edgeBlur: number }
  motionBlur: { enabled: boolean; shutter: number; samples: number }
}

export const defaultEffects = (): Effects => ({
  dof: { enabled: false, blur: 8, focus: 'front' },
  shake: { enabled: false, amount: 6, speed: 1.2, rotation: 0.3 },
  lens: { enabled: false, vignette: 0.35, edgeBlur: 0 },
  motionBlur: { enabled: false, shutter: 0.5, samples: 8 },
})

export interface Project {
  version: number
  name: string
  canvas: { width: number; height: number; fps: number }
  wallpaper: { color: string; mediaId?: string }
  desktop: Desktop
  settingChanges: SettingChange[]
  camera: Camera // used when there are no camera keys
  cameraKeys: CameraKey[]
  shadows: Shadows
  media: MediaItem[]
  windows: WindowItem[]
  cursor: CursorTrack
  audio: AudioClip[]
  effects: Effects
  range: { in: number | null; out: number | null } // render and loop range
  subtitles: Subtitle[]
  subtitleStyle: SubtitleStyle
  minDuration: number
}

export function newProject(): Project {
  return {
    version: FORMAT_VERSION,
    name: 'Untitled',
    canvas: { width: 1920, height: 1080, fps: 60 },
    wallpaper: { color: WALLPAPER_SWATCHES[0] },
    desktop: defaultDesktop(),
    settingChanges: [],
    camera: { zoom: 1, centerX: 0.5, centerY: 0.5 },
    cameraKeys: [],
    shadows: { windows: 'default', icons: true, taskbar: true, blur: 40, opacity: 0.45, offsetY: 18 },
    media: [],
    windows: [],
    cursor: { visible: true, startX: 1500, startY: 800, size: 1, actions: [] },
    audio: [],
    effects: defaultEffects(),
    range: { in: null, out: null },
    subtitles: [],
    subtitleStyle: { visible: true, size: 44, position: 'bottom', margin: 70, color: '#ffffff', box: true },
    minDuration: 10,
  }
}

export function serialize(p: Project): string {
  return JSON.stringify(p, null, 2)
}

/** Parse a saved project. Missing fields fall back to defaults so older files still open. */
export function deserialize(text: string): Project {
  const raw = JSON.parse(text)
  if (typeof raw !== 'object' || raw === null) throw new Error('Not a Stagehand project')
  if (typeof raw.version === 'number' && raw.version > FORMAT_VERSION) {
    throw new Error('This project was made with a newer version of Stagehand')
  }
  const d = newProject()
  const shadows = typeof raw.shadows === 'object' ? raw.shadows : {}
  return {
    ...d,
    ...raw,
    version: FORMAT_VERSION,
    canvas: { ...d.canvas, ...raw.canvas },
    wallpaper: { ...d.wallpaper, ...raw.wallpaper },
    camera: { ...d.camera, ...raw.camera },
    shadows: { ...d.shadows, ...shadows },
    desktop: {
      taskbar: { ...d.desktop.taskbar, ...raw.desktop?.taskbar },
      icons: { ...d.desktop.icons, ...raw.desktop?.icons },
    },
    settingChanges: raw.settingChanges ?? [],
    effects: {
      dof: { ...d.effects.dof, ...raw.effects?.dof },
      shake: { ...d.effects.shake, ...raw.effects?.shake },
      lens: { ...d.effects.lens, ...raw.effects?.lens },
      motionBlur: { ...d.effects.motionBlur, ...raw.effects?.motionBlur },
    },
    cursor: { ...d.cursor, ...raw.cursor },
    cameraKeys: raw.cameraKeys ?? [],
    media: raw.media ?? [],
    windows: (raw.windows ?? []).map((w: WindowItem) => ({ ...w, speed: w.speed ?? 1 })),
    audio: (raw.audio ?? []).map((c: AudioClip) => ({ ...c, speed: c.speed ?? 1 })),
    range: { in: null, out: null, ...raw.range },
    subtitles: raw.subtitles ?? [],
    subtitleStyle: { ...d.subtitleStyle, ...raw.subtitleStyle },
    minDuration: raw.minDuration ?? raw.durationSec ?? d.minDuration,
  }
}

export function presetFor(width: number, height: number): CanvasPreset | undefined {
  return CANVAS_PRESETS.find((p) => p.width === width && p.height === height)
}

/** Largest rectangle with the canvas aspect ratio that fits in the given box. */
export function fitRect(canvasW: number, canvasH: number, boxW: number, boxH: number) {
  const scale = Math.min(boxW / canvasW, boxH / canvasH)
  return { width: canvasW * scale, height: canvasH * scale, scale }
}

/** End of the last thing on the timeline, never shorter than minDuration. */
export function projectDuration(p: Project): number {
  let end = p.minDuration
  for (const w of p.windows) end = Math.max(end, w.end)
  for (const a of p.cursor.actions) end = Math.max(end, a.time + a.duration)
  for (const k of p.cameraKeys) end = Math.max(end, k.time)
  for (const c of p.audio) end = Math.max(end, c.start + c.duration)
  for (const c of p.settingChanges) end = Math.max(end, c.time + c.duration)
  for (const s of p.subtitles) end = Math.max(end, s.end)
  return end
}

let counter = 0
export function uid(prefix: string): string {
  counter = (counter + 1) % 1e6
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

/** The part of the timeline that renders and loops: the in/out flags, or everything. */
export function renderRange(p: Project): { start: number; end: number } {
  const total = projectDuration(p)
  const start = Math.max(0, Math.min(p.range.in ?? 0, total))
  const end = Math.min(total, p.range.out ?? total)
  return end - start > 0.01 ? { start, end } : { start: 0, end: total }
}
