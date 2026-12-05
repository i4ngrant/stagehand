import { useEditor } from '../editor'
import { DesktopIcon, IconKind, Project, uid, WALLPAPER_SWATCHES } from '../state/project'
import { NumberField, Segmented } from './Field'

const ICON_PRESETS: { kind: IconKind; label: string; color: string }[] = [
  { kind: 'folder', label: 'Folder', color: '#f5b83a' },
  { kind: 'file', label: 'Document', color: '#e9eef5' },
  { kind: 'app', label: 'App', color: '#5b8cff' },
  { kind: 'trash', label: 'Trash', color: '#9aa3b2' },
]

export default function DesktopPanel() {
  const { project, update, importFiles } = useEditor()
  const tb = project.desktop.taskbar
  const ic = project.desktop.icons
  const setTb = (patch: Partial<Project['desktop']['taskbar']>) =>
    update((p) => ({ ...p, desktop: { ...p.desktop, taskbar: { ...p.desktop.taskbar, ...patch } } }))
  const setIc = (patch: Partial<Project['desktop']['icons']>) =>
    update((p) => ({ ...p, desktop: { ...p.desktop, icons: { ...p.desktop.icons, ...patch } } }))
  const setIcon = (id: string, patch: Partial<DesktopIcon>) =>
    setIc({ items: ic.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) })

  const pickImages = async () => {
    const paths = await window.stagehand?.pickMedia()
    if (!paths?.length) return []
    return (await importFiles(paths)).filter((m) => m.kind !== 'audio')
  }

  const wallpaperMedia = project.media.find((m) => m.id === project.wallpaper.mediaId)

  return (
    <>
      <section>
        <h3>Wallpaper</h3>
        <div className="swatches">
          {WALLPAPER_SWATCHES.map((c) => (
            <button key={c} className={c === project.wallpaper.color && !wallpaperMedia ? 'swatch on' : 'swatch'} style={{ background: c }} title={c}
              onClick={() => update((s) => ({ ...s, wallpaper: { color: c } }))} />
          ))}
        </div>
        <label className="field">
          <span className="field-label">Colour</span>
          <input type="color" value={project.wallpaper.color}
            onChange={(e) => update((s) => ({ ...s, wallpaper: { ...s.wallpaper, color: e.target.value } }))} />
          <span className="mono small">{project.wallpaper.color}</span>
        </label>
        {wallpaperMedia ? (
          <div className="row center">
            <span className="small ellipsis grow">{wallpaperMedia.kind === 'video' ? '🎞' : '🖼'} {wallpaperMedia.name}</span>
            <button onClick={() => update((s) => ({ ...s, wallpaper: { color: s.wallpaper.color } }))}>Remove</button>
          </div>
        ) : (
          <button className="wide" onClick={async () => {
            const [m] = await pickImages()
            if (m) update((s) => ({ ...s, wallpaper: { ...s.wallpaper, mediaId: m.id } }))
          }}>Use an image or video…</button>
        )}
      </section>

      <section>
        <label className="effect-head">
          <input type="checkbox" checked={tb.visible} onChange={(e) => setTb({ visible: e.target.checked })} />
          <h3>Taskbar</h3>
        </label>
        {tb.visible && (
          <>
            <div className="row">
              <Segmented options={[{ value: 'bottom', label: 'Bottom' }, { value: 'top', label: 'Top' }]} value={tb.position}
                onChange={(v) => setTb({ position: v })} />
              <Segmented options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]} value={tb.style}
                onChange={(v) => setTb({ style: v })} />
            </div>
            <div className="row">
              <NumberField label="Height" value={tb.height} min={24} max={200} suffix="px" onChange={(v) => setTb({ height: Math.round(v) })} />
              <label className="field">
                <span className="field-label">Clock</span>
                <input className="bare-text" value={tb.clock} onChange={(e) => setTb({ clock: e.target.value })} />
              </label>
            </div>
            <label className="check">
              <input type="checkbox" checked={tb.showWindows} onChange={(e) => setTb({ showWindows: e.target.checked })} />
              Show open windows
            </label>
          </>
        )}
      </section>

      <section>
        <label className="effect-head">
          <input type="checkbox" checked={ic.visible} onChange={(e) => setIc({ visible: e.target.checked })} />
          <h3>Desktop icons</h3>
        </label>
        {ic.visible && (
          <>
            <NumberField label="Icon scale" value={ic.scale} min={0.3} max={4} step={0.1} suffix="×" format={(v) => v.toFixed(2)}
              onChange={(v) => setIc({ scale: v })} />
            <div className="row">
              <NumberField label="Edge" value={ic.margin} min={0} max={400} suffix="px" onChange={(v) => setIc({ margin: v })} />
              <NumberField label="Name gap" value={ic.gap} min={0} max={60} suffix="px" onChange={(v) => setIc({ gap: v })} />
            </div>
            {ic.items.map((it) => (
              <div className="row center" key={it.id}>
                <input type="color" className="mini-color" value={it.color} disabled={it.kind === 'image'}
                  onChange={(e) => setIcon(it.id, { color: e.target.value })} />
                <input className="grow" value={it.label} onChange={(e) => setIcon(it.id, { label: e.target.value })} />
                <button className="icon" title="Remove" onClick={() => setIc({ items: ic.items.filter((x) => x.id !== it.id) })}>×</button>
              </div>
            ))}
            <div className="row wrap">
              {ICON_PRESETS.map((pr) => (
                <button key={pr.kind} className="grow" onClick={() => setIc({ items: [...ic.items, { id: uid('ico'), ...pr }] })}>+ {pr.label}</button>
              ))}
            </div>
            <button className="wide" onClick={async () => {
              const ms = await pickImages()
              if (!ms.length) return
              update((p) => ({
                ...p,
                desktop: {
                  ...p.desktop,
                  icons: {
                    ...p.desktop.icons,
                    items: [...p.desktop.icons.items, ...ms.map((m) => ({ id: uid('ico'), kind: 'image' as const, label: m.name, color: '#888888', mediaId: m.id }))],
                  },
                },
              }))
            }}>Icons from images…</button>
          </>
        )}
      </section>
    </>
  )
}
