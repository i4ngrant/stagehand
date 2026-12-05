// Browser self-test of the phone export path: npx vite, then open /tests/web/selftest.html
import { installWebPlatform } from '../../src/platform/web'
import { setWebUrl } from '../../src/platform/urls'
import { renderProjectWeb } from '../../src/engine/webExport'
import { addMediaWindow, addDrag, addSubtitle } from '../../src/state/edit'
import { MediaItem, newProject } from '../../src/state/project'

const out = document.getElementById('out')!
const log = (s: string) => { out.textContent = s; console.log('SELFTEST ' + s) }

;(async () => {
  try {
    installWebPlatform()
    const blob = await (await fetch('./clip.mp4')).blob()
    const path = 'web:test/clip.mp4'
    setWebUrl(path, URL.createObjectURL(blob))
    const probe = await window.stagehand!.probeMedia(path)
    const m: MediaItem = { id: 'm1', name: 'clip', kind: 'video', path, width: probe.width, height: probe.height, duration: probe.duration, hasAudio: true }
    let p = { ...newProject(), media: [m], minDuration: 2, canvas: { width: 1280, height: 720, fps: 30 } }
    let wid: string
    ;[p, wid] = addMediaWindow(p, m, 0)
    p = { ...p, windows: p.windows.map((w) => ({ ...w, end: 2 })) }
    ;[p] = addDrag(p, wid, 0.3)
    ;[p] = addSubtitle(p, 0.2, 'Hello from the phone build')
    const t0 = performance.now()
    const r = await renderProjectWeb(p, () => {}, () => false)
    if (!r.ok) return log('FAIL ' + r.error)
    const buf = new Uint8Array(await r.blob!.arrayBuffer())
    const txt = new TextDecoder('latin1').decode(buf)
    const hasAudio = txt.includes('mp4a') ? 'aac' : txt.includes('Opus') ? 'opus' : 'none'
    log(`OK bytes=${buf.length} audio=${hasAudio} probe=${probe.width}x${probe.height}/${probe.duration.toFixed(2)} ms=${Math.round(performance.now() - t0)}`)
    // hand the file back for inspection
    ;(window as unknown as { __mp4: Uint8Array }).__mp4 = buf
  } catch (e) {
    log('FAIL ' + (e as Error).stack)
  }
})()
