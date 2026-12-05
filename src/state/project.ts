// The project document: everything that is saved in a .stagehand file.

export const FORMAT_VERSION = 1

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

export interface Camera {
  zoom: number
  centerX: number // 0..1 of canvas width
  centerY: number // 0..1 of canvas height
}

export interface Project {
  version: number
  name: string
  canvas: { width: number; height: number; fps: number }
  wallpaper: { color: string }
  camera: Camera
  shadows: { windows: 'default' | 'custom' | 'none' }
  durationSec: number
}

export function newProject(): Project {
  return {
    version: FORMAT_VERSION,
    name: 'Untitled',
    canvas: { width: 1920, height: 1080, fps: 60 },
    wallpaper: { color: WALLPAPER_SWATCHES[0] },
    camera: { zoom: 1, centerX: 0.5, centerY: 0.5 },
    shadows: { windows: 'default' },
    durationSec: 10,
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
  return {
    ...d,
    ...raw,
    version: FORMAT_VERSION,
    canvas: { ...d.canvas, ...raw.canvas },
    wallpaper: { ...d.wallpaper, ...raw.wallpaper },
    camera: { ...d.camera, ...raw.camera },
    shadows: { ...d.shadows, ...raw.shadows },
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
