import { Project } from '../state/project'

const TRACKS = [
  { id: 'camera', label: 'Camera', icon: '◎' },
  { id: 'cursor', label: 'Cursor', icon: '➤' },
  { id: 'windows', label: 'Windows', icon: '▭' },
  { id: 'audio', label: 'Audio', icon: '♪' },
]

export const formatTime = (sec: number) => {
  const m = Math.floor(sec / 60)
  const s = sec - m * 60
  return `${m}:${s.toFixed(2).padStart(5, '0')}`
}

export default function Timeline({ project }: { project: Project }) {
  const ticks = Array.from({ length: Math.floor(project.durationSec) + 1 }, (_, i) => i)
  return (
    <footer className="timeline">
      <div className="timeline-tools">
        <span className="panel-title">Timeline</span>
        <div className="group">
          <button className="icon on" title="Select (V)">↖</button>
          <button className="icon" title="Blade (B), Phase 4" disabled>✂</button>
        </div>
        <span className="mono small muted">{formatTime(0)} / {formatTime(project.durationSec)}</span>
      </div>
      <div className="timeline-body">
        <div className="track-heads">
          <div className="ruler-head" />
          {TRACKS.map((t) => (
            <div key={t.id} className="track-head"><span>{t.icon}</span> {t.label}</div>
          ))}
        </div>
        <div className="track-lanes">
          <div className="ruler">
            {ticks.map((t) => (
              <span key={t} className="tick" style={{ left: `${(t / project.durationSec) * 100}%` }}>{t}s</span>
            ))}
          </div>
          {TRACKS.map((t) => <div key={t.id} className="lane" />)}
          <div className="playhead" style={{ left: 0 }} />
        </div>
      </div>
    </footer>
  )
}
