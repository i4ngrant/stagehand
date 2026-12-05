import { describe, expect, it } from 'vitest'
import { deserialize, fitRect, newProject, serialize, FORMAT_VERSION } from '../src/state/project'
import { commit, initHistory, redo, undo } from '../src/state/history'

describe('project file', () => {
  it('round-trips through save and open', () => {
    const p = { ...newProject(), wallpaper: { color: '#123456' }, camera: { zoom: 2, centerX: 0.3, centerY: 0.7 } }
    expect(deserialize(serialize(p))).toEqual(p)
  })

  it('fills in fields missing from older files', () => {
    const p = deserialize(JSON.stringify({ version: 1, canvas: { width: 800 } }))
    expect(p.canvas).toEqual({ width: 800, height: 1080, fps: 60 })
    expect(p.camera.zoom).toBe(1)
  })

  it('refuses files from a newer version', () => {
    expect(() => deserialize(JSON.stringify({ version: FORMAT_VERSION + 1 }))).toThrow(/newer/)
  })

  it('refuses non-projects', () => {
    expect(() => deserialize('null')).toThrow()
    expect(() => deserialize('not json')).toThrow()
  })
})

describe('fitRect', () => {
  it('keeps the aspect ratio inside the box', () => {
    expect(fitRect(1920, 1080, 960, 1000)).toEqual({ width: 960, height: 540, scale: 0.5 })
    expect(fitRect(1080, 1920, 1000, 960)).toEqual({ width: 540, height: 960, scale: 0.5 })
  })
})

describe('undo history', () => {
  it('undoes and redoes, and a new edit clears redo', () => {
    let h = initHistory(1)
    h = commit(h, 2)
    h = commit(h, 3)
    h = undo(h)
    expect(h.present).toBe(2)
    h = redo(h)
    expect(h.present).toBe(3)
    h = undo(undo(h))
    h = commit(h, 9)
    expect(h.present).toBe(9)
    expect(h.future).toEqual([])
    expect(undo(undo(undo(h))).present).toBe(1)
  })
})

describe('effects in older files', () => {
  it('fill in with everything off', () => {
    const p = deserialize(JSON.stringify({ version: 1 }))
    expect(p.effects.dof.enabled).toBe(false)
    expect(p.effects.motionBlur.samples).toBe(8)
  })
})
