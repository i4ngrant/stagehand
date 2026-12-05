import { useEffect, useLayoutEffect, useState } from 'react'

const PHONE_STEPS = [
  { sel: '.topbar', title: 'Bring in your footage', body: 'Tap Media, then + Import to add videos, photos or audio. Tap + on a clip to put it in a window at the playhead.' },
  { sel: '.stage-tools', title: 'Add things at the playhead', body: 'Notes, cursor moves and clicks, and camera keyframes all start where the playhead is.' },
  { sel: '.stage-box', title: 'Arrange the desktop', body: 'Tap a window to select it and drag it into place. Tap Edit to change its look, entrance and exit, or have the cursor drag it.' },
  { sel: '.timeline', title: 'Time it on the timeline', body: 'Drag blocks to move them and their edges to trim. The ✂ ⇆ ⏱ tools cut, slip and retime. Drag the line above the timeline to resize it.' },
  { sel: '.topbar .primary', title: 'Render', body: 'Render makes an MP4 right on your phone. When it finishes, tap Save video to keep it in Photos.' },
]

const DESKTOP_STEPS = [
  { sel: '.panel.left', title: 'Bring in your footage', body: 'Drop videos, images or audio here, or click + Import. Double-click a clip, or drag it onto the stage, to put it in a window.' },
  { sel: '.stage-tools', title: 'Add things at the playhead', body: 'Sticky notes, cursor moves and clicks, and camera keyframes all start where the playhead is.' },
  { sel: '.stage-box', title: 'Arrange the desktop', body: 'Click a window to select it and drag it into place. When a cursor move or drag is selected, drag the orange ring to set where it goes.' },
  { sel: '.panel.right', title: 'Fine-tune in the inspector', body: 'With nothing selected you get the desktop, camera and effects. Select a window to set its look, entrance and exit, or have the cursor drag it.' },
  { sel: '.timeline', title: 'Time it on the timeline', body: 'Drag blocks to move them and their edges to trim. B cuts, Y slips, R retimes, I and O set the render range. Space plays.' },
  { sel: '.topbar .primary', title: 'Render', body: 'When it looks right, Render makes an MP4. Your work saves itself as you go; Ctrl+S saves a project file.' },
]

const KEY = 'stagehand.tourDone'

export function tourDone() {
  return localStorage.getItem(KEY) === '1'
}

export default function Tour({ onClose }: { onClose(): void }) {
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const STEPS = window.matchMedia('(max-width: 820px)').matches ? PHONE_STEPS : DESKTOP_STEPS
  const step = STEPS[i]

  useLayoutEffect(() => {
    const measure = () => setRect(document.querySelector(step.sel)?.getBoundingClientRect() ?? null)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [step.sel])

  const close = () => { localStorage.setItem(KEY, '1'); onClose() }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation()
      if (e.key === 'Escape') close()
      if (e.key === 'ArrowRight' || e.key === 'Enter') i < STEPS.length - 1 ? setI(i + 1) : close()
      if (e.key === 'ArrowLeft' && i > 0) setI(i - 1)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  // put the card beside the highlighted area, inside the window
  const W = window.innerWidth, H = window.innerHeight
  const card = { w: 320, h: 170 }
  let left = W / 2 - card.w / 2, top = H / 2 - card.h / 2
  if (rect) {
    if (rect.right + card.w + 16 < W) { left = rect.right + 12; top = rect.top + 12 }
    else if (rect.left - card.w - 16 > 0) { left = rect.left - card.w - 12; top = rect.top + 12 }
    else { left = Math.min(W - card.w - 12, Math.max(12, rect.left + 12)); top = rect.top - card.h - 12 }
    top = Math.min(H - card.h - 12, Math.max(12, top))
  }

  return (
    <div className="tour">
      {rect && <div className="tour-hole" style={{ left: rect.left - 4, top: rect.top - 4, width: rect.width + 8, height: rect.height + 8 }} />}
      <div className="tour-card" style={{ left, top, width: card.w }}>
        <div className="muted small">Step {i + 1} of {STEPS.length}</div>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        <div className="tour-actions">
          <button onClick={close}>Skip tour</button>
          <div className="spacer" />
          {i > 0 && <button onClick={() => setI(i - 1)}>Back</button>}
          <button className="primary" onClick={() => (i < STEPS.length - 1 ? setI(i + 1) : close())}>{i < STEPS.length - 1 ? 'Next' : 'Done'}</button>
        </div>
      </div>
    </div>
  )
}
