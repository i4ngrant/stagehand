import { useState } from 'react'
import { useEditor } from '../editor'
import { mediaUrl } from '../engine/media'
import { addAudioClip, addMediaWindow } from '../state/edit'
import { MediaItem } from '../state/project'
import { formatTime } from './Timeline'

export const MEDIA_DRAG_TYPE = 'application/x-stagehand-media'

export default function MediaPool() {
  const ed = useEditor()
  const [over, setOver] = useState(false)

  const pick = async () => {
    const paths = await window.stagehand?.pickMedia()
    if (paths?.length) ed.importFiles(paths)
  }

  const place = (m: MediaItem) => {
    const [q, id] = m.kind === 'audio' ? addAudioClip(ed.project, m, ed.time) : addMediaWindow(ed.project, m, ed.time)
    ed.update(() => q)
    ed.select({ kind: m.kind === 'audio' ? 'audio' : 'window', id })
  }

  const remove = (m: MediaItem) => {
    const used = ed.project.windows.some((w) => w.content.type === 'media' && w.content.mediaId === m.id) ||
      ed.project.audio.some((c) => c.mediaId === m.id)
    if (used) return ed.notify(`"${m.name}" is still used on the timeline. Delete those blocks first.`)
    ed.update((p) => ({ ...p, media: p.media.filter((x) => x.id !== m.id) }))
  }

  return (
    <aside className="panel left">
      <div className="panel-title row-title">
        Media
        <button className="small-btn" onClick={pick} title="Import media (Ctrl+I)">+ Import</button>
      </div>
      <div
        className={over ? 'dropzone over' : 'dropzone'}
        onClick={pick}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          const paths = [...e.dataTransfer.files].map((f) => window.stagehand?.pathForFile(f) ?? '').filter(Boolean)
          ed.importFiles(paths)
        }}
      >
        <div className="dropzone-icon">⇪</div>
        Drop videos, images or audio here
      </div>
      <div className="media-list">
        {ed.project.media.map((m) => (
          <div
            key={m.id}
            className="media-tile"
            draggable
            onDragStart={(e) => e.dataTransfer.setData(MEDIA_DRAG_TYPE, m.id)}
            onDoubleClick={() => place(m)}
            title={`${m.path}\nDouble-click or drag onto the stage to use it`}
          >
            <div className="thumb">
              {m.kind === 'image' && <img src={mediaUrl(m.path)} alt="" />}
              {m.kind === 'video' && <video src={`${mediaUrl(m.path)}#t=0.5`} muted preload="metadata" />}
              {m.kind === 'audio' && <span className="audio-glyph">♪</span>}
            </div>
            <div className="media-meta">
              <div className="media-name">{m.name}</div>
              <div className="muted small">
                {m.kind === 'image' ? `${m.width}×${m.height}` : formatTime(m.duration)}
              </div>
            </div>
            <div className="tile-actions">
              <button className="icon tiny" title="Add at playhead" onClick={() => place(m)}>+</button>
              <button className="icon tiny" title="Remove from project" onClick={() => remove(m)}>×</button>
            </div>
          </div>
        ))}
      </div>
    </aside>
  )
}
