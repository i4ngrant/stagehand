import { Project, presetFor } from '../state/project'

interface Props {
  name: string
  dirty: boolean
  canUndo: boolean
  canRedo: boolean
  onUndo(): void
  onRedo(): void
  onNew(): void
  onOpen(): void
  onSave(): void
  onRender(): void
  onHelp(): void
  sheet: 'media' | 'inspect' | null
  setSheet(s: 'media' | 'inspect' | null): void
  project: Project
}

export default function TopBar(p: Props) {
  const { width, height } = p.project.canvas
  const preset = presetFor(width, height)
  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo" aria-hidden>◩</span>
        Stagehand
      </div>
      <div className="project-name" title={p.name}>{p.name}</div>
      <div className="group">
        <button className="icon" title="Undo (Ctrl+Z)" disabled={!p.canUndo} onClick={p.onUndo}>↶</button>
        <button className="icon" title="Redo (Ctrl+Y)" disabled={!p.canRedo} onClick={p.onRedo}>↷</button>
      </div>
      <div className="group">
        <button className="desktop-only" onClick={p.onNew} title="New project (Ctrl+N)">New</button>
        <button onClick={p.onOpen} title="Open project (Ctrl+O)">Open</button>
        <button onClick={p.onSave} title="Save (Ctrl+S, Ctrl+Shift+S to save as)">Save</button>
      </div>
      <span className={p.dirty ? 'save-state unsaved' : 'save-state'}>{p.dirty ? '● Unsaved' : '● Saved'}</span>
      <div className="spacer" />
      <span className="muted small">{preset ? preset.label : `Custom ${width}×${height}`}</span>
      <button className={`mobile-only${p.sheet === 'media' ? ' on' : ''}`} onClick={() => p.setSheet(p.sheet === 'media' ? null : 'media')}>Media</button>
      <button className={`mobile-only${p.sheet === 'inspect' ? ' on' : ''}`} onClick={() => p.setSheet(p.sheet === 'inspect' ? null : 'inspect')}>Edit</button>
      <button className="icon desktop-only" title="Shortcuts and tour (?)" onClick={p.onHelp}>?</button>
      <button className="primary" onClick={p.onRender} title="Render to MP4">Render</button>
    </header>
  )
}
