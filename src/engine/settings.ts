// Setting changes: timeline blocks that blend desktop and effect settings to new values.

import { Effects, Project, SettingValues } from '../state/project'
import { ease } from './evaluate'

export interface LiveSettings {
  wallpaperColor: string
  taskbar: number // opacity 0..1
  icons: number
  cursor: number
  fx: Effects
}

const hex = (c: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim())
  const n = m ? parseInt(m[1], 16) : 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const toHex = (rgb: number[]) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
export const mixColor = (a: string, b: string, e: number) => {
  const x = hex(a), y = hex(b)
  return toHex(x.map((v, i) => v + (y[i] - v) * e))
}

export function settingsAt(p: Project, t: number): LiveSettings {
  const fx = p.effects
  let wallpaperColor = p.wallpaper.color
  let taskbar = p.desktop.taskbar.visible ? 1 : 0
  let icons = p.desktop.icons.visible ? 1 : 0
  let cursor = p.cursor.visible ? 1 : 0
  let dofBlur = fx.dof.enabled ? fx.dof.blur : 0
  let shake = fx.shake.enabled ? fx.shake.amount : 0
  let vignette = fx.lens.enabled ? fx.lens.vignette : 0

  const changes = [...p.settingChanges].sort((a, b) => a.time - b.time)
  for (const c of changes) {
    if (c.time > t) break
    const e = c.duration > 0 ? ease('easeInOut', (t - c.time) / c.duration) : 1
    const v: SettingValues = c.values
    const mix = (from: number, to: number | boolean | undefined) =>
      to === undefined ? from : from + ((typeof to === 'boolean' ? (to ? 1 : 0) : to) - from) * e
    if (v.wallpaperColor) wallpaperColor = mixColor(wallpaperColor, v.wallpaperColor, e)
    taskbar = mix(taskbar, v.taskbar)
    icons = mix(icons, v.icons)
    cursor = mix(cursor, v.cursor)
    dofBlur = mix(dofBlur, v.dofBlur)
    shake = mix(shake, v.shake)
    vignette = mix(vignette, v.vignette)
  }

  return {
    wallpaperColor,
    taskbar,
    icons,
    cursor,
    fx: {
      ...fx,
      dof: { ...fx.dof, enabled: dofBlur > 0.05, blur: dofBlur },
      shake: { ...fx.shake, enabled: shake > 0.05, amount: shake },
      lens: { ...fx.lens, enabled: vignette > 0.005 || (fx.lens.enabled && fx.lens.edgeBlur > 0), vignette },
    },
  }
}
