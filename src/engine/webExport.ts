// MP4 export inside the browser (phones): frames are encoded with WebCodecs and
// sound is mixed with an OfflineAudioContext, then written into an MP4 by mediabunny.

import { AudioBufferSource, BufferTarget, CanvasSource, canEncodeVideo, getFirstEncodableAudioCodec, Mp4OutputFormat, Output, QUALITY_HIGH, QUALITY_MEDIUM } from 'mediabunny'
import { Project, renderRange } from '../state/project'
import { evaluate } from './evaluate'
import { audioInputs, drawFrame, RenderProgress } from './export'
import { MediaLibrary, mediaUrl } from './media'

const RATE = 48000

/** Mix every sound in the range into one stereo buffer. Sources a browser can't decode are skipped. */
export async function mixAudio(p: Project, range: { start: number; end: number }): Promise<AudioBuffer | null> {
  const inputs = audioInputs(p, range)
  if (!inputs.length) return null
  const length = Math.max(1, Math.ceil((range.end - range.start) * RATE))
  const ctx = new OfflineAudioContext(2, length, RATE)
  const decoded = new Map<string, AudioBuffer | null>()
  let any = false
  for (const a of inputs) {
    if (!decoded.has(a.path)) {
      try {
        const buf = await (await fetch(mediaUrl(a.path))).arrayBuffer()
        decoded.set(a.path, await ctx.decodeAudioData(buf))
      } catch {
        decoded.set(a.path, null) // e.g. a video with no sound
      }
    }
    const buffer = decoded.get(a.path)
    if (!buffer) continue
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = a.speed ?? 1
    const gain = ctx.createGain()
    gain.gain.value = a.volume
    src.connect(gain).connect(ctx.destination)
    src.start(a.start, a.offset, a.duration * (a.speed ?? 1))
    any = true
  }
  return any ? ctx.startRendering() : null
}

export async function renderProjectWeb(
  p: Project,
  onProgress: (r: RenderProgress) => void,
  isCancelled: () => boolean,
): Promise<{ ok: boolean; blob?: Blob; error?: string; cancelled?: boolean; silent?: boolean }> {
  const range = renderRange(p)
  const { width, height, fps } = p.canvas
  const w = width + (width % 2), h = height + (height % 2) // H.264 wants even sizes
  const total = Math.max(1, Math.round((range.end - range.start) * fps))

  if (typeof VideoEncoder === 'undefined' || !(await canEncodeVideo('avc', { width: w, height: h }))) {
    return { ok: false, error: `This browser can't encode ${w}×${h} H.264 video. Try a smaller canvas size, or update iOS.` }
  }

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const acc = document.createElement('canvas')
  acc.width = w
  acc.height = h

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate: QUALITY_HIGH })
  output.addVideoTrack(video, { frameRate: fps })

  const mixed = await mixAudio(p, range).catch(() => null)
  let audio: AudioBufferSource | null = null
  let silent = false
  if (mixed) {
    // AAC plays everywhere; Opus is the fallback where the browser can't make AAC
    const codec = typeof AudioEncoder === 'undefined' ? null
      : await getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: RATE }).catch(() => null)
    if (codec) {
      audio = new AudioBufferSource({ codec, bitrate: QUALITY_MEDIUM })
      output.addAudioTrack(audio)
    } else silent = true
  }

  const lib = new MediaLibrary()
  lib.muted = true
  lib.sync(p.media)
  await lib.ready()

  try {
    await output.start()
    if (audio && mixed) await audio.add(mixed)
    for (let i = 0; i < total; i++) {
      if (isCancelled()) {
        await output.cancel()
        return { ok: false, cancelled: true }
      }
      const t = range.start + i / fps
      await lib.seekExact(p, evaluate(p, t))
      drawFrame(ctx, p, t, lib, acc)
      await video.add(i / fps, 1 / fps)
      onProgress({ frame: i + 1, total })
    }
    await output.finalize()
    const buf = (output.target as BufferTarget).buffer!
    return { ok: true, blob: new Blob([buf], { type: 'video/mp4' }), silent }
  } catch (e) {
    await output.cancel().catch(() => {})
    return { ok: false, error: (e as Error).message }
  } finally {
    lib.sync([])
  }
}

/** Hand the video to the phone: the share sheet ("Save Video") where there is one, otherwise a download. */
export async function deliverVideo(blob: Blob, name: string) {
  const file = new File([blob], `${name}.mp4`, { type: 'video/mp4' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const { download } = await import('../platform/web')
  download(blob, file.name)
}
