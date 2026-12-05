// Media probing and MP4 encoding with the bundled ffmpeg.

import { spawn, ChildProcessWithoutNullStreams } from 'child_process'
import path from 'path'

export function ffmpegPath(): string {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const p: string = require('ffmpeg-static')
  // inside the installed app the binary lives next to the asar archive, not in it
  return p.replace('app.asar', 'app.asar.unpacked')
}

export const VIDEO_EXT = ['mp4', 'mov', 'webm', 'mkv', 'm4v', 'avi']
export const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp']
export const AUDIO_EXT = ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac']

export type Kind = 'video' | 'image' | 'audio'

export function kindOf(file: string): Kind | null {
  const ext = path.extname(file).slice(1).toLowerCase()
  if (VIDEO_EXT.includes(ext)) return 'video'
  if (IMAGE_EXT.includes(ext)) return 'image'
  if (AUDIO_EXT.includes(ext)) return 'audio'
  return null
}

export interface ProbeResult {
  kind: Kind
  width: number
  height: number
  duration: number
  hasAudio: boolean
}

/** Read size, length and whether there's sound, from ffmpeg's description of the file. */
export function parseProbe(stderr: string, kind: Kind): ProbeResult {
  const dur = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr)
  const size = /Video:.*?(\d{2,5})x(\d{2,5})/.exec(stderr)
  return {
    kind,
    width: size ? Number(size[1]) : 0,
    height: size ? Number(size[2]) : 0,
    duration: kind === 'image' || !dur ? 0 : Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]),
    hasAudio: kind !== 'image' && /Stream #.*Audio:/.test(stderr),
  }
}

export function probe(file: string): Promise<ProbeResult> {
  const kind = kindOf(file)
  if (!kind) return Promise.reject(new Error(`Unsupported file type: ${path.basename(file)}`))
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegPath(), ['-hide_banner', '-i', file])
    let err = ''
    proc.stderr.on('data', (d) => (err += d))
    proc.on('error', reject)
    proc.on('close', () => {
      if (/No such file|Invalid data found/.test(err)) reject(new Error(`Couldn't read ${path.basename(file)}`))
      else resolve(parseProbe(err, kind))
    })
  })
}

export function convert(input: string, output: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegPath(), ['-y', '-hide_banner', '-loglevel', 'error', '-i', input, output])
    let err = ''
    proc.stderr.on('data', (d) => (err += d))
    proc.on('error', reject)
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err))))
  })
}

export interface AudioInput {
  path: string
  start: number // timeline seconds, from the start of the render
  offset: number // source seconds
  duration: number // timeline seconds
  volume: number
  speed?: number
}

/** atempo only takes 0.5–2 per stage, so chain stages for bigger changes. */
export function atempo(speed: number): string {
  const parts: string[] = []
  let s = speed
  while (s > 2) { parts.push('atempo=2'); s /= 2 }
  while (s < 0.5) { parts.push('atempo=0.5'); s /= 0.5 }
  if (Math.abs(s - 1) > 1e-4) parts.push(`atempo=${+s.toFixed(5)}`)
  return parts.map((x) => ',' + x).join('')
}

export interface RenderSpec {
  out: string
  width: number
  height: number
  fps: number
  duration: number
  audio: AudioInput[]
}

const n = (v: number) => Math.max(0, v).toFixed(3)

export function ffmpegArgs(spec: RenderSpec): string[] {
  const args = ['-y', '-hide_banner', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${spec.width}x${spec.height}`,
    '-r', String(spec.fps), '-i', '-']
  spec.audio.forEach((a) => args.push('-i', a.path))
  if (spec.audio.length) {
    const chains = spec.audio.map((a, i) => {
      const ms = Math.round(a.start * 1000)
      const sp = a.speed ?? 1
      return `[${i + 1}:a]atrim=start=${n(a.offset)}:duration=${n(a.duration * sp)},asetpts=PTS-STARTPTS${atempo(sp)},volume=${a.volume.toFixed(3)},adelay=${ms}:all=1[a${i}]`
    })
    const mixIn = spec.audio.map((_, i) => `[a${i}]`).join('')
    chains.push(`${mixIn}amix=inputs=${spec.audio.length}:normalize=0:duration=longest[aout]`)
    args.push('-filter_complex', chains.join(';'), '-map', '0:v', '-map', '[aout]', '-c:a', 'aac', '-b:a', '192k')
  }
  args.push('-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-t', n(spec.duration), spec.out)
  return args
}

export class Encoder {
  private proc: ChildProcessWithoutNullStreams
  private log = ''
  private done: Promise<number>

  constructor(spec: RenderSpec) {
    this.proc = spawn(ffmpegPath(), ffmpegArgs(spec))
    this.proc.stderr.on('data', (d) => {
      this.log = (this.log + d).slice(-4000)
    })
    this.proc.stdin.on('error', () => { /* reported via exit code */ })
    this.done = new Promise((resolve) => this.proc.on('close', (code) => resolve(code ?? -1)))
  }

  write(frame: Uint8Array): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.proc.exitCode !== null) return reject(new Error(this.tail()))
      if (this.proc.stdin.write(frame)) resolve()
      else this.proc.stdin.once('drain', () => resolve())
    })
  }

  async finish(): Promise<void> {
    this.proc.stdin.end()
    const code = await this.done
    if (code !== 0) throw new Error(this.tail())
  }

  cancel() {
    this.proc.kill()
  }

  private tail() {
    return this.log.split('\n').slice(-6).join('\n')
  }
}
