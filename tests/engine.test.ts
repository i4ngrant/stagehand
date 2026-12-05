import { describe, expect, it } from 'vitest'
import { animate, cameraAt, cursorAt, DRAG_APPROACH, ease, evaluate, grabOffset } from '../src/engine/evaluate'
import { addCameraKey, addDrag, addMediaWindow, addMove, addNoteWindow, removeSelection, snapTime, updateKey } from '../src/state/edit'
import { MediaItem, newProject, projectDuration } from '../src/state/project'
import { audioInputs } from '../src/engine/export'

const video: MediaItem = { id: 'm1', name: 'clip', kind: 'video', path: 'C:/clip.mp4', width: 1280, height: 720, duration: 8, hasAudio: true }

describe('easing', () => {
  it('starts at 0 and ends at 1 for every curve', () => {
    for (const k of ['linear', 'easeIn', 'easeOut', 'easeInOut', 'spring'] as const) {
      expect(ease(k, 0)).toBeCloseTo(0)
      expect(ease(k, 1)).toBeCloseTo(1)
      expect(ease(k, 2)).toBeCloseTo(1)
    }
  })
})

describe('windows', () => {
  it('adds a video window as long as the clip, with its aspect ratio', () => {
    const [p, id] = addMediaWindow({ ...newProject(), media: [video] }, video, 2)
    const w = p.windows.find((x) => x.id === id)!
    expect(w.start).toBe(2)
    expect(w.end).toBe(10)
    expect(w.aspect).toBeCloseTo(16 / 9)
    expect(projectDuration(p)).toBe(10)
  })

  it('is invisible before its start and after its end', () => {
    const [p] = addNoteWindow(newProject(), 1)
    expect(evaluate(p, 0.5).windows).toHaveLength(0)
    expect(evaluate(p, 3).windows).toHaveLength(1)
    expect(evaluate(p, 6.5).windows).toHaveLength(0)
  })

  it('animates in: transparent at the start, settled after the entrance', () => {
    const [p] = addNoteWindow(newProject(), 0)
    expect(evaluate(p, 0).windows[0].look.opacity).toBeCloseTo(0)
    const settled = evaluate(p, 1).windows[0].look
    expect(settled).toEqual({ opacity: 1, scale: 1, dy: 0 })
  })

  it('every animation ends at rest', () => {
    for (const s of ['pop', 'fade', 'slide', 'zoom', 'none'] as const) {
      const l = animate(s, 1, 100)
      expect(l.opacity).toBeCloseTo(1)
      expect(l.scale).toBeCloseTo(1)
      expect(l.dy).toBeCloseTo(0)
    }
  })

  it('media time follows the timeline from the media offset', () => {
    const [p0, id] = addMediaWindow({ ...newProject(), media: [video] }, video, 2)
    const p = { ...p0, windows: p0.windows.map((w) => (w.id === id ? { ...w, mediaOffset: 1.5 } : w)) }
    expect(evaluate(p, 3).windows[0].mediaTime).toBeCloseTo(2.5)
  })
})

describe('cursor', () => {
  it('moves from its start to the target', () => {
    const [p, id] = addMove(newProject(), 1)
    const a = p.cursor.actions.find((x) => x.id === id)!
    if (a.kind !== 'move') throw new Error()
    expect(cursorAt(p, 0).cursor.x).toBe(p.cursor.startX)
    const end = cursorAt(p, a.time + a.duration + 0.1).cursor
    expect(end.x).toBeCloseTo(a.x)
    expect(end.y).toBeCloseTo(a.y)
  })

  it('drags a window: grabs the title bar, and the window ends where the cursor lets go', () => {
    const [p1, wid] = addNoteWindow(newProject(), 0)
    const [p, aid] = addDrag(p1, wid, 1)
    const a = p.cursor.actions.find((x) => x.id === aid)!
    if (a.kind !== 'drag') throw new Error()
    const w = p.windows[0]
    const g = grabOffset(w)

    // at the grab moment the cursor is on the title bar and the window hasn't moved
    const atGrab = cursorAt(p, a.time + a.duration * DRAG_APPROACH)
    expect(atGrab.cursor.x).toBeCloseTo(w.x + g.dx)
    expect(atGrab.cursor.y).toBeCloseTo(w.y + g.dy)
    expect(atGrab.positions.get(wid)).toEqual({ x: w.x, y: w.y })

    // mid-drag the mouse button is down
    expect(cursorAt(p, a.time + a.duration * 0.7).cursor.pressed).toBe(true)

    // after: window moved so its title bar sits under the cursor's target
    const after = cursorAt(p, a.time + a.duration + 1)
    expect(after.cursor.pressed).toBe(false)
    expect(after.positions.get(wid)!.x).toBeCloseTo(a.x - g.dx)
    expect(after.positions.get(wid)!.y).toBeCloseTo(a.y - g.dy)
  })

  it('deleting a window deletes its drags', () => {
    const [p1, wid] = addNoteWindow(newProject(), 0)
    const [p] = addDrag(p1, wid, 1)
    expect(removeSelection(p, { kind: 'window', id: wid }).cursor.actions).toHaveLength(0)
  })
})

describe('camera', () => {
  it('holds the static camera with no keys and eases between keys', () => {
    const p0 = newProject()
    expect(cameraAt(p0, 5)).toEqual(p0.camera)
    const [p1, k1] = addCameraKey(p0, 0)
    const [p2, k2] = addCameraKey(p1, 2)
    const p = updateKey(p2, k2, { zoom: 4, centerX: 0.2 })
    expect(cameraAt(p, 0).zoom).toBeCloseTo(1)
    expect(cameraAt(p, 1).zoom).toBeCloseTo(2) // log-space midpoint of 1× and 4×
    expect(cameraAt(p, 1).centerX).toBeCloseTo(0.35)
    expect(cameraAt(p, 9).zoom).toBeCloseTo(4)
    expect(k1).not.toBe(k2)
  })
})

describe('snapping', () => {
  it('snaps within tolerance only', () => {
    expect(snapTime(2.04, [0, 2, 5], 0.1)).toBe(2)
    expect(snapTime(2.3, [0, 2, 5], 0.1)).toBe(2.3)
  })
})

describe('render audio', () => {
  it('takes video sound from the window timing, trimmed to the clip', () => {
    const [p0, id] = addMediaWindow({ ...newProject(), media: [video] }, video, 1)
    const p = { ...p0, windows: p0.windows.map((w) => (w.id === id ? { ...w, mediaOffset: 3, end: 20 } : w)) }
    expect(audioInputs(p)).toEqual([{ path: 'C:/clip.mp4', start: 1, offset: 3, duration: 5, volume: 1 }])
  })
})

describe('camera shake', () => {
  it('does nothing when off and stays within its amount when on', async () => {
    const { shaken } = await import('../src/engine/evaluate')
    const p = newProject()
    expect(shaken(p, p.camera, 3)).toEqual({ ...p.camera, rotation: 0 })
    const on = { ...p, effects: { ...p.effects, shake: { enabled: true, amount: 10, speed: 1, rotation: 1 } } }
    for (let t = 0; t < 20; t += 0.37) {
      const c = shaken(on, p.camera, t)
      expect(Math.abs(c.centerX - 0.5) * p.canvas.width).toBeLessThanOrEqual(10.0001)
      expect(Math.abs(c.rotation)).toBeLessThanOrEqual(1.0001)
    }
    // repeatable: the same time gives the same wobble, so renders match previews
    expect(shaken(on, p.camera, 4.2)).toEqual(shaken(on, p.camera, 4.2))
  })
})

describe('blade', () => {
  it('cuts a video window into two halves that play on seamlessly', async () => {
    const { blade } = await import('../src/state/edit')
    const [p0, id] = addMediaWindow({ ...newProject(), media: [video] }, video, 0)
    const [p, id2] = blade(p0, { kind: 'window', id }, 3)
    expect(p.windows).toHaveLength(2)
    const [a, b] = p.windows
    expect(a.end).toBe(3)
    expect(b.id).toBe(id2)
    expect(b.start).toBe(3)
    expect(b.mediaOffset).toBeCloseTo(3)
    expect(b.entrance.style).toBe('none')
    expect(a.exit.style).toBe('none')
    // just before and after the cut, the same frame and place
    const before = evaluate(p, 2.999).windows[0], after = evaluate(p, 3).windows[0]
    expect(after.mediaTime).toBeCloseTo(before.mediaTime, 2)
    expect(after.x).toBe(before.x)
  })

  it('moves later drags onto the second half and leaves the window where the earlier drag put it', async () => {
    const { blade } = await import('../src/state/edit')
    const [p1, wid] = addNoteWindow(newProject(), 0)
    const [p2] = addDrag(p1, wid, 0.5) // finishes at 1.9
    const [p3, late] = addDrag(p2, wid, 3)
    const [p, second] = blade(p3, { kind: 'window', id: wid }, 2.5)
    expect(p.cursor.actions.find((a) => a.id === late)).toMatchObject({ windowId: second })
    const pos1 = cursorAt(p3, 2.5).positions.get(wid)!
    const w2 = p.windows.find((w) => w.id === second)!
    expect({ x: w2.x, y: w2.y }).toEqual({ x: Math.round(pos1.x), y: Math.round(pos1.y) })
    // the late drag still lands in the same place
    const endOld = cursorAt(p3, 9).positions.get(wid)!, endNew = cursorAt(p, 9).positions.get(second!)!
    expect(endNew.x).toBeCloseTo(endOld.x, 0)
  })
})

describe('retime and range', () => {
  it('speed changes how fast the video advances', () => {
    const [p0, id] = addMediaWindow({ ...newProject(), media: [video] }, video, 0)
    const p = { ...p0, windows: p0.windows.map((w) => (w.id === id ? { ...w, speed: 2 } : w)) }
    expect(evaluate(p, 1.5).windows[0].mediaTime).toBeCloseTo(3)
    // its sound covers half the timeline time at double speed
    expect(audioInputs(p)[0]).toMatchObject({ duration: 4, speed: 2 })
  })

  it('in/out flags cut the audio to the range and time it from "in"', () => {
    const [p0] = addMediaWindow({ ...newProject(), media: [video] }, video, 1)
    const a = audioInputs(p0, { start: 3, end: 5 })
    expect(a).toEqual([{ path: 'C:/clip.mp4', start: 0, offset: 2, duration: 2, volume: 1 }])
  })
})
