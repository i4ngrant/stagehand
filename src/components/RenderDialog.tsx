export interface RenderState {
  phase: 'running' | 'done' | 'error'
  frame: number
  total: number
  path?: string
  error?: string
  blob?: Blob // web: the finished video, saved when you tap Save
  name?: string
}

export default function RenderDialog({ state, onCancel, onClose }: { state: RenderState; onCancel(): void; onClose(): void }) {
  const pct = Math.round((state.frame / state.total) * 100)
  return (
    <div className="modal-backdrop">
      <div className="modal">
        {state.phase === 'running' && (
          <>
            <h3>Rendering MP4…</h3>
            <div className="progress"><div style={{ width: `${pct}%` }} /></div>
            <div className="muted small">Frame {state.frame} of {state.total} ({pct}%)</div>
            <div className="modal-actions"><button onClick={onCancel}>Cancel</button></div>
          </>
        )}
        {state.phase === 'done' && (
          <>
            <h3>Render finished</h3>
            {state.blob ? (
              <>
                <div className="muted small">{(state.blob.size / 1e6).toFixed(1)} MB. Tap Save to keep it in Photos or Files.</div>
                <div className="modal-actions">
                  <button onClick={onClose}>Close</button>
                  <button className="primary" onClick={async () => {
                    const { deliverVideo } = await import('../engine/webExport')
                    deliverVideo(state.blob!, state.name ?? 'Stagehand')
                  }}>Save video</button>
                </div>
              </>
            ) : (
              <>
                <div className="muted small path">{state.path}</div>
                <div className="modal-actions">
                  <button onClick={() => state.path && window.stagehand?.showItem(state.path)}>Show in folder</button>
                  <button className="primary" onClick={onClose}>Done</button>
                </div>
              </>
            )}
          </>
        )}
        {state.phase === 'error' && (
          <>
            <h3>Render failed</h3>
            <pre className="error-log">{state.error}</pre>
            <div className="modal-actions"><button onClick={onClose}>Close</button></div>
          </>
        )}
      </div>
    </div>
  )
}
