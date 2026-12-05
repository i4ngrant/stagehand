// Keeps one <video>/<img>/<audio> element per media item and keeps them in step with the playhead.

import { MediaItem, Project } from '../state/project'
import { Scene } from './evaluate'
import { Sources } from './draw'

import { isWebPath, webUrl } from '../platform/urls'

/** A URL the page can load this media from (a local file on desktop, a stored blob on the web). */
export function mediaUrl(p: string): string {
  if (isWebPath(p)) return webUrl(p) ?? ''
  return fileUrl(p)
}

export function fileUrl(p: string): string {
  const norm = p.replace(/\\/g, '/')
  return encodeURI(`file://${norm.startsWith('/') ? '' : '/'}${norm}`).replace(/#/g, '%23').replace(/\?/g, '%3F')
}

type El = HTMLVideoElement | HTMLImageElement | HTMLAudioElement

const DRIFT = 0.2 // seconds a playing video may drift before it is re-seeked

export class MediaLibrary implements Sources {
  private els = new Map<string, El>()
  private items = new Map<string, MediaItem>()
  muted = false

  sync(media: MediaItem[]) {
    const ids = new Set(media.map((m) => m.id))
    for (const [id, el] of this.els) {
      if (!ids.has(id)) {
        if (!(el instanceof HTMLImageElement)) { el.pause(); el.removeAttribute('src'); el.load() }
        this.els.delete(id)
        this.items.delete(id)
      }
    }
    for (const m of media) {
      this.items.set(m.id, m)
      if (this.els.has(m.id)) continue
      let el: El
      if (m.kind === 'image') {
        el = new Image()
      } else {
        el = m.kind === 'video' ? document.createElement('video') : new Audio()
        el.preload = 'auto'
        if (el instanceof HTMLVideoElement) el.playsInline = true
      }
      const url = mediaUrl(m.path)
      if (!url) continue // not restored yet; picked up on a later sync
      el.src = url
      this.els.set(m.id, el)
    }
  }

  get(id: string): CanvasImageSource | null {
    const el = this.els.get(id)
    if (!el) return null
    if (el instanceof HTMLImageElement) return el.complete && el.naturalWidth ? el : null
    if (el instanceof HTMLVideoElement) return el.readyState >= 2 ? el : null
    return null
  }

  /** What each timed element should be doing at this moment. */
  private targets(p: Project, scene: Scene) {
    const want = new Map<string, { time: number; volume: number; rate: number }>()
    for (const ws of scene.windows) {
      if (ws.win.content.type !== 'media' || want.has(ws.win.content.mediaId)) continue
      want.set(ws.win.content.mediaId, { time: ws.mediaTime, volume: ws.win.volume, rate: ws.win.speed || 1 })
    }
    const wp = p.wallpaper.mediaId ? this.items.get(p.wallpaper.mediaId) : undefined
    if (wp?.kind === 'video' && wp.duration > 0) want.set(wp.id, { time: scene.t % wp.duration, volume: 0, rate: 1 })
    for (const c of p.audio) {
      if (scene.t >= c.start && scene.t < c.start + c.duration && !want.has(c.mediaId)) {
        want.set(c.mediaId, { time: c.offset + (scene.t - c.start) * (c.speed || 1), volume: c.volume, rate: c.speed || 1 })
      }
    }
    return want
  }

  /** Live preview: play or hold each video/audio at the right spot. */
  update(p: Project, scene: Scene, playing: boolean) {
    const want = this.targets(p, scene)
    for (const [id, el] of this.els) {
      if (el instanceof HTMLImageElement) continue
      const w = want.get(id)
      const dur = this.items.get(id)?.duration || Infinity
      if (!w || w.time >= dur) {
        if (!el.paused) el.pause()
        if (w && el.readyState >= 1 && Math.abs(el.currentTime - dur) > 0.05) el.currentTime = Math.max(0, dur - 0.04)
        continue
      }
      el.volume = Math.min(1, Math.max(0, w.volume))
      el.muted = this.muted
      const rate = Math.min(16, Math.max(0.0625, w.rate))
      if (el.playbackRate !== rate) el.playbackRate = rate
      if (playing) {
        if (el.paused) { el.currentTime = w.time; el.play().catch(() => {}) }
        else if (Math.abs(el.currentTime - w.time) > DRIFT) el.currentTime = w.time
      } else {
        if (!el.paused) el.pause()
        if (el.readyState >= 1 && Math.abs(el.currentTime - w.time) > 0.01) el.currentTime = w.time
      }
    }
  }

  pauseAll() {
    for (const el of this.els.values()) if (!(el instanceof HTMLImageElement)) el.pause()
  }

  /** Render: seek every visible video to its exact frame and wait until it's there. */
  async seekExact(p: Project, scene: Scene) {
    const want = this.targets(p, scene)
    const waits: Promise<void>[] = []
    for (const [id, w] of want) {
      const el = this.els.get(id)
      if (!(el instanceof HTMLVideoElement)) continue
      const dur = this.items.get(id)?.duration || Infinity
      const t = Math.min(w.time, Math.max(0, dur - 0.04))
      waits.push(seekTo(el, t))
    }
    await Promise.all(waits)
  }

  /** Wait until every image and video has loaded enough to draw. */
  async ready(timeoutMs = 15000) {
    const waits = [...this.els.values()].map((el) => new Promise<void>((resolve) => {
      if (el instanceof HTMLImageElement) {
        if (el.complete) return resolve()
        el.addEventListener('load', () => resolve(), { once: true })
        el.addEventListener('error', () => resolve(), { once: true })
      } else {
        if (el.readyState >= 2) return resolve()
        el.addEventListener('loadeddata', () => resolve(), { once: true })
        el.addEventListener('error', () => resolve(), { once: true })
      }
    }))
    await Promise.race([Promise.all(waits), new Promise((r) => setTimeout(r, timeoutMs))])
  }
}

function seekTo(el: HTMLVideoElement, t: number): Promise<void> {
  el.pause()
  if (Math.abs(el.currentTime - t) < 0.0005 && el.readyState >= 2) return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); resolve() }
    const timer = setTimeout(done, 5000)
    el.addEventListener('seeked', done, { once: true })
    el.currentTime = t
  })
}
