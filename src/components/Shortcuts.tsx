const KEYS: [string, string][] = [
  ['Space', 'Play / pause'],
  ['← →', 'Step one frame (Shift: one second)'],
  ['Home / End', 'Jump to start / end'],
  ['V', 'Select tool: move and trim blocks'],
  ['B', 'Blade tool: click a block to cut it'],
  ['Y', 'Slip tool: change which part of a clip plays'],
  ['R', 'Retime tool: stretch a clip to change its speed'],
  ['I / O', 'Set the in / out flag at the playhead'],
  ['Alt+X', 'Clear the flags'],
  ['Alt (while dragging)', "Don't snap"],
  ['Ctrl+scroll', 'Zoom the timeline'],
  ['Delete', 'Delete the selection'],
  ['Esc', 'Deselect'],
  ['Ctrl+Z / Ctrl+Y', 'Undo / redo'],
  ['Ctrl+N / Ctrl+O', 'New / open project'],
  ['Ctrl+S / Ctrl+Shift+S', 'Save / save as'],
  ['Ctrl+I', 'Import media'],
  ['?', 'This list'],
]

export default function Shortcuts({ onClose, onTour }: { onClose(): void; onTour(): void }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wide-modal">
        <h3>Keyboard shortcuts</h3>
        <table className="keys">
          <tbody>
            {KEYS.map(([k, v]) => (
              <tr key={k}><td><kbd>{k}</kbd></td><td>{v}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="modal-actions">
          <button onClick={onTour}>Take the tour again</button>
          <button className="primary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}
