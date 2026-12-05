// Undo/redo over immutable snapshots.

export interface History<T> {
  past: T[]
  present: T
  future: T[]
}

const LIMIT = 200

export const initHistory = <T,>(present: T): History<T> => ({ past: [], present, future: [] })

export function commit<T>(h: History<T>, next: T): History<T> {
  if (next === h.present) return h
  return { past: [...h.past, h.present].slice(-LIMIT), present: next, future: [] }
}

export function undo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] }
}

export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) }
}

// Gestures (dragging a block, moving a window) change the project many times a second
// but should undo as one step: checkpoint once at the start, then replace freely.

export function checkpoint<T>(h: History<T>): History<T> {
  return { past: [...h.past, h.present].slice(-LIMIT), present: h.present, future: [] }
}

export function replace<T>(h: History<T>, next: T): History<T> {
  return next === h.present ? h : { ...h, present: next }
}

/** Drop the checkpoint again if the gesture changed nothing. */
export function settle<T>(h: History<T>): History<T> {
  return h.past.length && h.past[h.past.length - 1] === h.present ? { ...h, past: h.past.slice(0, -1) } : h
}
