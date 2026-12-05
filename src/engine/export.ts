// Renders the project frame by frame and streams the frames to ffmpeg.

import { Project, renderRange } from '../state/project'
import { evaluate } from './evaluate'
import { drawScene } from './draw'
import { MediaLibrary } from './media'
import type { RenderStartSpec } from '../bridge'

/**
 * The sound that goes into the MP4: videos' own audio plus audio clips,
 * clipped to the render range and timed from its start.
 */
export function audioInputs(p: Project, range = { start: 0, end: Infinity }): RenderStartSpec['audio'] {
  const media = new Map(p.media.map((m) => [m.id, m]))
  const out: RenderStartSpec['audio'] = []
  const add = (path: string, start: number, offset: number, duration: number, volume: number, speed: number) => {
    // cut to the range: skip what's before "in", stop at "out"
    const skip = Math.max(0, range.start - start)
    const s = start + skip
    const d = Math.min(start + duration, range.end) - s
    if (d <= 0.001 || volume <= 0) return
    out.push({ path, start: s - range.start, offset: offset + skip * speed, duration: d, volume, ...(speed !== 1 ? { speed } : {}) })
  }
  for (const w of p.windows) {
    if (w.content.type !== 'media') continue
    const m = media.get(w.content.mediaId)
    if (!m || !m.hasAudio) continue
    const speed = w.speed || 1
    const playable = Math.min(w.end - w.start, Math.max(0, m.duration - w.mediaOffset) / speed)
    add(m.path, w.start, w.mediaOffset, playable, w.volume, speed)
  }
  for (const c of p.audio) {
    const m = media.get(c.mediaId)
    if (m) add(m.path, c.start, c.offset, c.duration, c.volume, c.speed || 1)
  }
  return out
}

export interface RenderProgress {
  frame: number
  total: number
}

export async function renderProject(
  p: Project,
  name: string,
  onProgress: (r: RenderProgress) => void,
  isCancelled: () => boolean,
  out?: string,
): Promise<{ ok: boolean; path?: string; error?: string; cancelled?: boolean }> {
  const api = window.stagehand
  if (!api) return { ok: false, error: 'Rendering needs the desktop app' }
  const range = renderRange(p)
  const duration = range.end - range.start
  const { width, height, fps } = p.canvas
  const total = Math.max(1, Math.round(duration * fps))

  const path = await api.renderStart({ name, out, width, height, fps, duration, audio: audioInputs(p, range) })
  if (!path) return { ok: false, cancelled: true }

  // a separate set of media elements so the preview is left alone
  const lib = new MediaLibrary()
  lib.muted = true
  lib.sync(p.media)
  await lib.ready()

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const acc = document.createElement('canvas')
  acc.width = width
  acc.height = height

  try {
    for (let i = 0; i < total; i++) {
      if (isCancelled()) {
        await api.renderCancel()
        return { ok: false, cancelled: true }
      }
      const t = range.start + i / fps
      const scene = evaluate(p, t)
      await lib.seekExact(p, scene)
      drawFrame(ctx, p, t, lib, acc)
      const data = ctx.getImageData(0, 0, width, height).data
      await api.renderFrame(new Uint8Array(data.buffer, data.byteOffset, data.byteLength))
      onProgress({ frame: i + 1, total })
    }
  } catch (e) {
    await api.renderCancel()
    return { ok: false, error: (e as Error).message }
  } finally {
    lib.sync([])
  }
  return api.renderFinish()
}

/**
 * One output frame. With motion blur on, several moments across the shutter are drawn
 * and averaged, so fast moves smear the way a real camera would.
 * Videos stay on the frame's own time; only the motion is sampled.
 */
export function drawFrame(ctx: CanvasRenderingContext2D, p: Project, t: number, lib: MediaLibrary, acc: HTMLCanvasElement) {
  const mb = p.effects.motionBlur
  const n = mb.enabled ? Math.max(2, Math.min(32, Math.round(mb.samples))) : 1
  if (n === 1) {
    drawScene(ctx, p, evaluate(p, t), lib)
    return
  }
  const span = Math.max(0, Math.min(1, mb.shutter)) / p.canvas.fps
  const actx = acc.getContext('2d')!
  for (let i = 0; i < n; i++) {
    const ti = Math.max(0, t + (i / (n - 1) - 0.5) * span)
    drawScene(ctx, p, evaluate(p, ti), lib)
    actx.globalAlpha = 1 / (i + 1) // running average
    actx.drawImage(ctx.canvas, 0, 0)
  }
  actx.globalAlpha = 1
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(acc, 0, 0)
}
