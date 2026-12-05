import { useEffect, useRef, useState } from 'react'
import { fitRect, Project } from '../state/project'

const MARGIN = 48

/** The preview: the canvas fitted into the centre area, with the camera applied. */
export default function Stage({ project }: { project: Project }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [box, setBox] = useState({ w: 800, h: 450 })
  const [viewZoom, setViewZoom] = useState(1)

  useEffect(() => {
    const el = boxRef.current!
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const { width, height } = project.canvas
  const fit = fitRect(width, height, Math.max(box.w - MARGIN * 2, 50), Math.max(box.h - MARGIN * 2, 50))
  const cssW = fit.width * viewZoom
  const cssH = fit.height * viewZoom

  useEffect(() => {
    const c = canvasRef.current!
    const dpr = window.devicePixelRatio || 1
    c.width = Math.round(cssW * dpr)
    c.height = Math.round(cssH * dpr)
    const ctx = c.getContext('2d')!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = project.wallpaper.color
    ctx.fillRect(0, 0, c.width, c.height)

    // Camera: scale around the chosen centre. A faint grid shows the zoom until windows exist.
    const s = c.width / width
    const { zoom, centerX, centerY } = project.camera
    ctx.setTransform(s * zoom, 0, 0, s * zoom, c.width / 2 - centerX * width * s * zoom, c.height / 2 - centerY * height * s * zoom)
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'
    ctx.lineWidth = 1 / (s * zoom)
    const step = Math.max(width, height) / 20
    for (let x = 0; x <= width; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke() }
    for (let y = 0; y <= height; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke() }
  }, [project, cssW, cssH, width, height])

  return (
    <main className="stage-area">
      <div className="stage-box" ref={boxRef}>
        <canvas ref={canvasRef} className="stage-canvas" style={{ width: cssW, height: cssH }} />
      </div>
      <div className="stage-controls">
        <div className="group">
          <button className="icon" title="Play (Space)" disabled>▶</button>
          <button className="icon" title="Loop" disabled>⟳</button>
        </div>
        <div className="spacer" />
        <div className="group">
          <button className="icon" onClick={() => setViewZoom((z) => Math.max(0.25, z / 1.25))}>−</button>
          <span className="small mono">{Math.round(viewZoom * 100)}%</span>
          <button className="icon" onClick={() => setViewZoom((z) => Math.min(4, z * 1.25))}>+</button>
          <button onClick={() => setViewZoom(1)}>Fit</button>
        </div>
      </div>
    </main>
  )
}
