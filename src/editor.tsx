import { createContext, useContext } from 'react'
import { MediaItem, Project } from './state/project'
import { Selection } from './state/edit'
import { MediaLibrary } from './engine/media'

export interface Editor {
  project: Project
  /** One undoable edit. */
  update(fn: (p: Project) => Project): void
  /** Start / continue / end a gesture that undoes as one step. */
  beginGesture(): void
  gesture(fn: (p: Project) => Project): void
  endGesture(): void
  selection: Selection | null
  select(s: Selection | null): void
  time: number
  setTime(t: number): void
  playing: boolean
  setPlaying(v: boolean): void
  library: MediaLibrary
  importFiles(paths: string[], at?: { x: number; y: number }): Promise<MediaItem[]>
  notify(msg: string): void
}

export const EditorContext = createContext<Editor | null>(null)

export function useEditor(): Editor {
  const e = useContext(EditorContext)
  if (!e) throw new Error('useEditor outside EditorContext')
  return e
}
