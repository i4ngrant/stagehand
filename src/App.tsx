import { useCallback, useEffect, useRef, useState } from 'react'
import { deserialize, newProject, Project, serialize } from './state/project'
import { commit, History, initHistory, redo, undo } from './state/history'
import TopBar from './components/TopBar'
import MediaPool from './components/MediaPool'
import Stage from './components/Stage'
import Inspector from './components/Inspector'
import Timeline from './components/Timeline'

const AUTOSAVE_MS = 3000

export default function App() {
  const [history, setHistory] = useState<History<Project>>(() => initHistory(newProject()))
  const [filePath, setFilePath] = useState<string | null>(null)
  const [savedText, setSavedText] = useState(() => serialize(history.present))
  const [error, setError] = useState<string | null>(null)
  const lastAutosave = useRef('')

  const project = history.present
  const text = serialize(project)
  const dirty = text !== savedText

  const update = useCallback((fn: (p: Project) => Project) => {
    setHistory((h) => commit(h, fn(h.present)))
  }, [])

  const load = useCallback((p: Project, path: string | null, asSaved: boolean) => {
    setHistory(initHistory(p))
    setFilePath(path)
    setSavedText(asSaved ? serialize(p) : '')
  }, [])

  const newFile = useCallback(() => load(newProject(), null, true), [load])

  const open = useCallback(async (path?: string) => {
    const res = await window.stagehand?.openProject(path)
    if (!res) return
    try {
      load(deserialize(res.text), res.path, true)
    } catch (e) {
      setError(`Couldn't open ${res.path}: ${(e as Error).message}`)
    }
  }, [load])

  const save = useCallback(async (saveAs = false) => {
    const path = await window.stagehand?.saveProject(text, filePath, saveAs)
    if (!path) return
    setFilePath(path)
    setSavedText(text)
  }, [text, filePath])

  // On launch: open a project passed by Explorer, otherwise restore the last session.
  useEffect(() => {
    ;(async () => {
      const launch = await window.stagehand?.launchFile()
      if (launch) return open(launch)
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

  // Autosave every few seconds while something changed.
  useEffect(() => {
    const id = setInterval(() => {
      if (text !== lastAutosave.current) {
        lastAutosave.current = text
        window.stagehand?.writeAutosave(text)
      }
    }, AUTOSAVE_MS)
    return () => clearInterval(id)
  }, [text])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'
      if (!e.ctrlKey) return
      const k = e.key.toLowerCase()
      if (k === 's') { e.preventDefault(); save(e.shiftKey) }
      else if (k === 'o') { e.preventDefault(); open() }
      else if (k === 'n') { e.preventDefault(); newFile() }
      else if (!typing && k === 'z' && !e.shiftKey) { e.preventDefault(); setHistory(undo) }
      else if (!typing && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); setHistory(redo) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save, open, newFile])

  const name = filePath ? filePath.split(/[\\/]/).pop()!.replace(/\.stagehand$/i, '') : project.name

  return (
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
        project={project}
      />
      {error && (
        <div className="banner" onClick={() => setError(null)}>
          {error} <span className="muted">(click to dismiss)</span>
        </div>
      )}
      <div className="workspace">
        <MediaPool />
        <Stage project={project} />
        <Inspector project={project} update={update} />
      </div>
      <Timeline project={project} />
    </div>
  )
}
