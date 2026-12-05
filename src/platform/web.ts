// The browser version of the desktop bridge (window.stagehand), used on iPhone and other phones.
// Files come from file pickers, media is kept in IndexedDB, projects download as .stagehand files.

import { getBlob, putBlob } from './store'
import { isWebPath, setWebUrl, WEB_PREFIX, webUrl } from './urls'
import type { ProbeReply } from '../bridge'

const VIDEO = /\.(mp4|mov|m4v|webm|mkv)$/i
const IMAGE = /\.(png|jpe?g|gif|webp|bmp|heic)$/i
const AUDIO = /\.(mp3|wav|m4a|aac|ogg|flac|caf)$/i

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

/** Show a file picker. Must be called straight from a tap or click. */
function pick(accept: string, multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.multiple = multiple
    input.style.display = 'none'
    document.body.appendChild(input)
    input.onchange = () => { resolve([...(input.files ?? [])]); input.remove() }
    // a picker closed without choosing fires no change event on some browsers
    window.addEventListener('focus', () => setTimeout(() => { if (!input.files?.length) { resolve([]); input.remove() } }, 800), { once: true })
    input.click()
  })
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

const safeName = (n: string) => n.replace(/[\\/:*?"<>|]+/g, '_') || 'Untitled'

/** Keep a file in the browser and give it a path the project can store. */
function register(file: Blob, name: string): string {
  const path = `${WEB_PREFIX}${rid()}/${name}`
  setWebUrl(path, URL.createObjectURL(file))
  putBlob(path, file).catch(() => { /* storage full: the media still works until the page reloads */ })
  return path
}

/** After opening a project, turn its stored media back into playable URLs. */
export async function restoreMedia(paths: string[]): Promise<string[]> {
  const missing: string[] = []
  for (const p of paths) {
    if (!isWebPath(p) || webUrl(p)) continue
    const blob = await getBlob(p).catch(() => null)
    if (blob) setWebUrl(p, URL.createObjectURL(blob))
    else missing.push(p)
  }
  return missing
}

function kindOf(name: string, type: string): ProbeReply['kind'] | null {
  if (type.startsWith('video/') || VIDEO.test(name)) return 'video'
  if (type.startsWith('image/') || IMAGE.test(name)) return 'image'
  if (type.startsWith('audio/') || AUDIO.test(name)) return 'audio'
  return null
}

const types = new Map<string, string>()

async function probe(path: string): Promise<ProbeReply> {
  const fail = (error: string) => ({ ok: false, error, kind: 'image' as const, width: 0, height: 0, duration: 0, hasAudio: false })
  const url = webUrl(path)
  if (!url) return fail('That file is no longer available')
  const name = path.split('/').pop() ?? ''
  const kind = kindOf(name, types.get(path) ?? '')
  if (!kind) return fail(`Unsupported file type: ${name}`)
  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(fail(`Couldn't read ${name}`)), 15000)
    if (kind === 'image') {
      const img = new Image()
      img.onload = () => { clearTimeout(timeout); resolve({ ok: true, kind, width: img.naturalWidth, height: img.naturalHeight, duration: 0, hasAudio: false }) }
      img.onerror = () => { clearTimeout(timeout); resolve(fail(`Couldn't read ${name}`)) }
      img.src = url
      return
    }
    const el = document.createElement(kind === 'video' ? 'video' : 'audio')
    el.preload = 'metadata'
    el.muted = true
    el.onloadedmetadata = () => {
      clearTimeout(timeout)
      const v = el as HTMLVideoElement
      // browsers don't say whether a video has sound; assume yes, and a silent one is simply skipped when mixing
      resolve({ ok: true, kind, width: v.videoWidth || 0, height: v.videoHeight || 0, duration: Number.isFinite(el.duration) ? el.duration : 0, hasAudio: true })
    }
    el.onerror = () => { clearTimeout(timeout); resolve(fail(`Couldn't play ${name} in this browser`)) }
    el.src = url
  })
}

const AUTOSAVE = 'stagehand.autosave'

export function installWebPlatform() {
  window.stagehand = {
    platform: 'web',
    async openProject(path?: string) {
      if (path) return null
      const [f] = await pick('.stagehand,.json,application/json')
      if (!f) return null
      const text = await f.text()
      return { path: `${WEB_PREFIX}project/${f.name}`, text }
    },
    async saveProject(text, currentPath) {
      const name = currentPath ? currentPath.split('/').pop()! : 'Untitled.stagehand'
      download(new Blob([text], { type: 'application/json' }), name)
      return currentPath ?? `${WEB_PREFIX}project/${name}`
    },
    async writeAutosave(text) {
      try { localStorage.setItem(AUTOSAVE, text) } catch { /* full */ }
    },
    async readAutosave() {
      return localStorage.getItem(AUTOSAVE)
    },
    async launchFile() { return null },
    async autoRender() { return null },
    async startTime() { return 0 },
    async quit() {},
    async pickMedia() {
      const files = await pick('video/*,image/*,audio/*', true)
      return files.map((f) => { const p = register(f, safeName(f.name)); types.set(p, f.type); return p })
    },
    probeMedia: probe,
    pathForFile(file: File) {
      const p = register(file, safeName(file.name))
      types.set(p, file.type)
      return p
    },
    async renderStart() { return null },
    async renderFrame() {},
    async renderFinish() { return { ok: false, error: 'Not used on the web' } },
    async renderCancel() {},
    async showItem() {},
    async saveVoiceOver(data: Uint8Array, ext: string) {
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
      const blob = new Blob([data as BlobPart], { type: ext === 'mp4' ? 'audio/mp4' : `audio/${ext}` })
      const p = register(blob, `Voice over ${stamp}.${ext === 'mp4' ? 'm4a' : ext}`)
      types.set(p, blob.type)
      return p
    },
    async voices() { return [] },
    async speak() { return { ok: false, error: 'Speak uses the voices built into Windows, so it is only in the desktop app.' } },
    async openSrt() {
      const [f] = await pick('.srt')
      return f ? f.text() : null
    },
    async saveSrt(text, name) {
      download(new Blob([text], { type: 'text/plain' }), `${safeName(name)}.srt`)
      return name
    },
  }
}

export { download }
