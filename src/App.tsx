import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { deserialize, MediaItem, newProject, Project, projectDuration, renderRange, serialize, uid } from './state/project'
import { checkpoint, commit, History, initHistory, redo, replace, settle, undo } from './state/history'
import { addAudioClip, addMediaWindow, removeSelection, Selection, updateWindow } from './state/edit'
import { MediaLibrary } from './engine/media'
import { renderProject } from './engine/export'
import { Editor, EditorContext } from './editor'
import TopBar from './components/TopBar'
import MediaPool from './components/MediaPool'
import Stage from './components/Stage'
import Inspector from './components/Inspector'
import Timeline from './components/Timeline'
import RenderDialog, { RenderState } from './components/RenderDialog'
import Tour, { tourDone } from './components/Tour'
import Shortcuts from './components/Shortcuts'

const AUTOSAVE_MS = 3000

export default function App() {
  const [history, setHistory] = useState<History<Project>>(() => initHistory(newProject()))
  const [filePath, setFilePath] = useState<string | null>(null)
  const [savedText, setSavedText] = useState(() => serialize(history.present))
  const [toast, setToast] = useState<string | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [time, setTimeRaw] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState(true)
  const [render, setRender] = useState<RenderState | null>(null)
  const cancelRender = useRef(false)
  const [tour, setTour] = useState(false)
  const [keysOpen, setKeysOpen] = useState(false)
  const [timelineH, setTimelineH] = useState(() => Number(localStorage.getItem('stagehand.timelineH')) || 280)
  const resizing = useRef<{ y0: number; h0: number } | null>(null)
  const lastAutosave = useRef('')
  const library = useMemo(() => new MediaLibrary(), [])

  const project = history.present
  const projectRef = useRef(project)
  projectRef.current = project
  const text = useMemo(() => serialize(project), [project])
  const dirty = text !== savedText
  const duration = projectDuration(project)
  const range = renderRange(project)

  useEffect(() => library.sync(project.media), [library, project.media])

  const notify = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 6000)
  }, [])

  const update = useCallback((fn: (p: Project) => Project) => setHistory((h) => commit(h, fn(h.present))), [])
  const beginGesture = useCallback(() => setHistory(checkpoint), [])
  const gesture = useCallback((fn: (p: Project) => Project) => setHistory((h) => replace(h, fn(h.present))), [])
  const endGesture = useCallback(() => setHistory(settle), [])
  const setTime = useCallback((t: number) => setTimeRaw(Math.max(0, t)), [])

  const load = useCallback((p: Project, path: string | null, asSaved: boolean) => {
    setHistory(initHistory(p))
    setFilePath(path)
    setSavedText(asSaved ? serialize(p) : '')
    setSelection(null)
    setTimeRaw(0)
    setPlaying(false)
  }, [])

  const dirtyRef = useRef(false)
  dirtyRef.current = dirty
  const okToDiscard = () => !dirtyRef.current || window.confirm('Discard unsaved changes to this project?')

  const newFile = useCallback(() => { if (okToDiscard()) load(newProject(), null, true) }, [load])

  const open = useCallback(async (path?: string) => {
    if (!path && !okToDiscard()) return
    const res = await window.stagehand?.openProject(path)
    if (!res) return
    try {
      load(deserialize(res.text), res.path, true)
    } catch (e) {
      notify(`Couldn't open ${res.path}: ${(e as Error).message}`)
    }
  }, [load, notify])

  const save = useCallback(async (saveAs = false) => {
    const path = await window.stagehand?.saveProject(text, filePath, saveAs)
    if (!path) return
    setFilePath(path)
    setSavedText(text)
  }, [text, filePath])

  const importFiles = useCallback(async (paths: string[], at?: { x: number; y: number }) => {
    const api = window.stagehand
    if (!api) return []
    const items: MediaItem[] = []
    for (const path of paths) {
      const r = await api.probeMedia(path)
      if (!r.ok) { notify(r.error ?? `Couldn't import ${path}`); continue }
      const name = path.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, '')
      items.push({ id: uid('med'), name, kind: r.kind, path, width: r.width, height: r.height, duration: r.duration, hasAudio: r.hasAudio })
    }
    if (!items.length) return []
    let lastSel: Selection | null = null
    {
      const p = projectRef.current
      let next = { ...p, media: [...p.media, ...items] }
      // dropped on the stage: also put them on the timeline at the playhead
      if (at) {
        for (const m of items) {
          if (m.kind === 'audio') {
            const [q, id] = addAudioClip(next, m, time)
            next = q
            lastSel = { kind: 'audio', id }
          } else {
            const [q, id] = addMediaWindow(next, m, time)
            next = updateWindow(q, id, { x: Math.round(at.x), y: Math.round(at.y) })
            lastSel = { kind: 'window', id }
          }
        }
      }
      update(() => next)
    }
    if (lastSel) setSelection(lastSel)
    return items
  }, [update, notify, time])

  // On launch: open a project passed by Explorer, otherwise restore the last session.
  useEffect(() => {
    ;(async () => {
      const api = window.stagehand
      const launch = await api?.launchFile()
      if (launch) {
        const auto = await api!.autoRender()
        if (auto) {
          const res = await api!.openProject(launch)
          const p = deserialize(res!.text)
          const r = await renderProject(p, 'smoke', () => {}, () => false, auto)
          if (!r.ok) console.error('render failed', r.error)
          return api!.quit(r.ok ? 0 : 1)
        }
        await open(launch)
        setTimeRaw(await api!.startTime())
        return
      }
      if (!tourDone()) setTour(true)
      const restored = await window.stagehand?.readAutosave()
      if (!restored) return
      try {
        load(deserialize(restored), null, false)
        lastAutosave.current = restored
      } catch {
        /* a damaged autosave is ignored */
      }
    })()
  }, [open, load])

  useEffect(() => {
    const id = setInterval(() => {
      if (text !== lastAutosave.current) {
        lastAutosave.current = text
        window.stagehand?.writeAutosave(text)
      }
    }, AUTOSAVE_MS)
    return () => clearInterval(id)
  }, [text])

  // Playback clock
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      setTimeRaw((t) => {
        const next = t + dt
        if (next < range.end || t > range.end + 0.05) return next
        if (loop) return range.start
        setPlaying(false)
        return range.end
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, loop, range.start, range.end])

  useEffect(() => { if (!playing) library.pauseAll() }, [playing, library])

  const startRender = useCallback(async () => {
    setPlaying(false)
    cancelRender.current = false
    const name = filePath ? filePath.split(/[\\/]/).pop()!.replace(/\.stagehand$/i, '') : project.name
    setRender({ phase: 'running', frame: 0, total: 1 })
    const res = await renderProject(project, name, (r) => setRender({ phase: 'running', ...r }), () => cancelRender.current)
    if (res.cancelled) setRender(null)
    else if (res.ok) setRender({ phase: 'done', frame: 1, total: 1, path: res.path })
    else setRender({ phase: 'error', frame: 0, total: 1, error: res.error })
  }, [project, filePath])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT'
      const k = e.key.toLowerCase()
      if (e.ctrlKey) {
        if (k === 's') { e.preventDefault(); save(e.shiftKey) }
        else if (k === 'o') { e.preventDefault(); open() }
        else if (k === 'n') { e.preventDefault(); newFile() }
        else if (k === 'i') { e.preventDefault(); window.stagehand?.pickMedia().then((p) => importFiles(p)) }
        else if (!typing && k === 'z' && !e.shiftKey) { e.preventDefault(); setHistory(undo) }
        else if (!typing && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); setHistory(redo) }
        return
      }
      if (typing || render || tour || keysOpen) return
      if (e.key === '?') { setKeysOpen(true); return }
      const frame = 1 / project.canvas.fps
      if (e.key === ' ') { e.preventDefault(); setPlaying((v) => !v) }
      else if (e.key === 'Home') setTimeRaw(0)
      else if (e.key === 'End') setTimeRaw(duration)
      else if (e.key === 'ArrowLeft') setTimeRaw((t) => Math.max(0, t - (e.shiftKey ? 1 : frame)))
      else if (e.key === 'ArrowRight') setTimeRaw((t) => t + (e.shiftKey ? 1 : frame))
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selection) {
        update((p) => removeSelection(p, selection))
        setSelection(null)
      } else if (e.key === 'Escape') setSelection(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save, open, newFile, importFiles, selection, update, duration, project.canvas.fps, render, tour, keysOpen])

  useEffect(() => {
    const move = (e: MouseEvent) => {
      const r = resizing.current
      if (!r) return
      setTimelineH(Math.min(window.innerHeight - 300, Math.max(150, r.h0 + r.y0 - e.clientY)))
    }
    const up = () => {
      if (!resizing.current) return
      resizing.current = null
      document.body.classList.remove('resizing')
      setTimelineH((h) => { localStorage.setItem('stagehand.timelineH', String(h)); return h })
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
  }, [])

  const name = filePath ? filePath.split(/[\\/]/).pop()!.replace(/\.stagehand$/i, '') : project.name

  const editor: Editor = {
    project, update, beginGesture, gesture, endGesture,
    selection, select: setSelection,
    time, setTime, playing, setPlaying,
    library, importFiles, notify,
  }

  return (
    <EditorContext.Provider value={editor}>
      <div className="app">
        <TopBar
          name={name}
          dirty={dirty}
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          onUndo={() => setHistory(undo)}
          onRedo={() => setHistory(redo)}
          onNew={newFile}
          onOpen={() => open()}
          onSave={() => save(false)}
          onRender={startRender}
          onHelp={() => setKeysOpen(true)}
          project={project}
        />
        <div className="workspace">
          <MediaPool />
          <Stage loop={loop} setLoop={setLoop} />
          <Inspector />
        </div>
        <div className="resize-handle" title="Drag to resize the timeline"
          onMouseDown={(e) => { resizing.current = { y0: e.clientY, h0: timelineH }; document.body.classList.add('resizing') }} />
        <Timeline height={timelineH} />
        {tour && <Tour onClose={() => setTour(false)} />}
        {keysOpen && <Shortcuts onClose={() => setKeysOpen(false)} onTour={() => { setKeysOpen(false); setTour(true) }} />}
        {toast && <div className="toast" onClick={() => setToast(null)}>{toast}</div>}
        {render && (
          <RenderDialog
            state={render}
            onCancel={() => { cancelRender.current = true }}
            onClose={() => setRender(null)}
          />
        )}
      </div>
    </EditorContext.Provider>
  )
}
