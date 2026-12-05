import { describe, expect, it } from 'vitest'
import { mixColor, settingsAt } from '../src/engine/settings'
import { iconPositions } from '../src/engine/desktop'
import { addSettingChange, updateSetting } from '../src/state/edit'
import { newProject } from '../src/state/project'

describe('setting changes', () => {
  it('blend colours and fade the taskbar in over the change', () => {
    const [p0, id] = addSettingChange(newProject(), 2)
    const p = updateSetting(p0, id, { duration: 1, values: { wallpaperColor: '#ffffff', taskbar: true } })
    expect(settingsAt(p, 1).wallpaperColor).toBe(p.wallpaper.color)
    expect(settingsAt(p, 1).taskbar).toBe(0)
    expect(settingsAt(p, 2.5).taskbar).toBeCloseTo(0.5)
    expect(settingsAt(p, 3.5)).toMatchObject({ wallpaperColor: '#ffffff', taskbar: 1 })
  })

  it('turns effects on when a change raises them from zero', () => {
    const [p0, id] = addSettingChange(newProject(), 0)
    const p = updateSetting(p0, id, { duration: 0, values: { dofBlur: 12 } })
    expect(settingsAt(p, 1).fx.dof).toMatchObject({ enabled: true, blur: 12 })
  })

  it('mixes hex colours', () => {
    expect(mixColor('#000000', '#ffffff', 0.5)).toBe('#808080')
  })
})

describe('desktop icons', () => {
  it('fill a column top to bottom before starting the next', () => {
    const p = newProject()
    const items = Array.from({ length: 12 }, (_, i) => ({ id: `i${i}`, label: 'x', kind: 'folder' as const, color: '#fff' }))
    const pos = iconPositions({ ...p, desktop: { ...p.desktop, icons: { ...p.desktop.icons, items } } })
    expect(pos[0]).toEqual({ x: 24, y: 24 })
    expect(pos[1].x).toBe(24)
    expect(pos[1].y).toBeGreaterThan(pos[0].y)
    expect(pos[11].x).toBeGreaterThan(24)
  })
})
