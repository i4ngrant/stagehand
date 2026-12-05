import { describe, expect, it } from 'vitest'
import { ffmpegArgs, kindOf, parseProbe } from '../electron/media'

const VIDEO_STDERR = `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'a.mp4':
  Duration: 00:01:05.50, start: 0.000000, bitrate: 1000 kb/s
  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 1920x1080 [SAR 1:1 DAR 16:9], 30 fps
  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, stereo, fltp, 128 kb/s`

describe('probe parsing', () => {
  it('reads size, duration and audio from a video', () => {
    expect(parseProbe(VIDEO_STDERR, 'video')).toEqual({ kind: 'video', width: 1920, height: 1080, duration: 65.5, hasAudio: true })
  })
  it('treats images as still and silent', () => {
    const s = `Input #0, png_pipe, from 'a.png':\n  Duration: N/A, bitrate: N/A\n  Stream #0:0: Video: png, rgba(pc), 800x600, 25 fps`
    expect(parseProbe(s, 'image')).toEqual({ kind: 'image', width: 800, height: 600, duration: 0, hasAudio: false })
  })
  it('knows file types by extension', () => {
    expect(kindOf('C:\\x\\Clip.MP4')).toBe('video')
    expect(kindOf('a.jpeg')).toBe('image')
    expect(kindOf('a.wav')).toBe('audio')
    expect(kindOf('a.txt')).toBeNull()
  })
})

describe('ffmpeg arguments', () => {
  it('mixes audio inputs with delays', () => {
    const args = ffmpegArgs({ out: 'o.mp4', width: 1920, height: 1080, fps: 60, duration: 5,
      audio: [{ path: 'a.mp4', start: 1.5, offset: 0, duration: 3, volume: 1 }] })
    const fc = args[args.indexOf('-filter_complex') + 1]
    expect(fc).toContain('adelay=1500:all=1')
    expect(fc).toContain('amix=inputs=1')
    expect(args.at(-1)).toBe('o.mp4')
  })
  it('has no audio map when there is no sound', () => {
    const args = ffmpegArgs({ out: 'o.mp4', width: 100, height: 100, fps: 30, duration: 1, audio: [] })
    expect(args).not.toContain('-filter_complex')
  })
})

describe('atempo', async () => {
  const { atempo } = await import('../electron/media')
  it('chains stages outside 0.5–2', () => {
    expect(atempo(1)).toBe('')
    expect(atempo(1.5)).toBe(',atempo=1.5')
    expect(atempo(4)).toBe(',atempo=2,atempo=2')
    expect(atempo(0.25)).toBe(',atempo=0.5,atempo=0.5')
  })
})
