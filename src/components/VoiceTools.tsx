import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../editor'
import { addAudioClip, addSubtitle } from '../state/edit'
import { splitIntoSubtitles } from '../engine/subtitles'
import { formatTime } from './Timeline'

/** Voice over (record from the mic), Speak (text-to-speech) and Subtitle buttons. */
export default function VoiceTools() {
  const ed = useEditor()
  const [rec, setRec] = useState<{ started: number; at: number } | null>(null)
  const [now, setNow] = useState(0)
  const [speakOpen, setSpeakOpen] = useState(false)
  const recorder = useRef<MediaRecorder | null>(null)
  const latest = useRef(ed)
  latest.current = ed

  useEffect(() => {
    if (!rec) return
    const id = setInterval(() => setNow(performance.now()), 200)
    return () => clearInterval(id)
  }, [rec])

  const placeAudio = async (path: string, at: number) => {
    const [m] = await latest.current.importFiles([path])
    if (!m) return null
    const [q, id] = addAudioClip(latest.current.project, m, at)
    latest.current.update(() => q)
    latest.current.select({ kind: 'audio', id })
    return m
  }

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      // Chrome/Electron record WebM; iPhone Safari records MP4
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/aac'].find((t) => MediaRecorder.isTypeSupported(t))
      const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
      const ext = (mr.mimeType || type || '').includes('mp4') ? 'mp4' : 'webm'
      const chunks: Blob[] = []
      const at = ed.time
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        latest.current.setPlaying(false)
        const buf = new Uint8Array(await new Blob(chunks).arrayBuffer())
        const path = await window.stagehand?.saveVoiceOver(buf, ext)
        if (path) await placeAudio(path, at)
      }
      recorder.current = mr
      // play along so you can talk over the picture; the preview is muted to keep it out of the mic
      ed.library.muted = true
      mr.start()
      setRec({ started: performance.now(), at })
      setNow(performance.now())
      ed.setPlaying(true)
    } catch (e) {
      ed.notify(`Couldn't use the microphone: ${(e as Error).message}`)
    }
  }

  const stopRecording = () => {
    recorder.current?.stop()
    recorder.current = null
    ed.library.muted = false
    setRec(null)
  }

  return (
    <div className="group">
      {rec ? (
        <button className="rec on" onClick={stopRecording} title="Stop recording">
          ■ Stop {formatTime((now - rec.started) / 1000)}
        </button>
      ) : (
        <button className="rec" onClick={startRecording} title="Record a voice over from the playhead">● Voice over</button>
      )}
      {window.stagehand?.platform !== 'web' && (
        <button onClick={() => setSpeakOpen(true)} title="Turn text into speech with your computer's voices">🗣 Speak</button>
      )}
      <button onClick={() => {
        const [q, id] = addSubtitle(ed.project, ed.time)
        ed.update(() => q)
        ed.select({ kind: 'subtitle', id })
      }} title="Add a subtitle at the playhead">❝ Subtitle</button>
      {speakOpen && <SpeakDialog onClose={() => setSpeakOpen(false)} place={placeAudio} />}
    </div>
  )
}

function SpeakDialog({ onClose, place }: { onClose(): void; place(path: string, at: number): Promise<{ duration: number } | null> }) {
  const ed = useEditor()
  const [voices, setVoices] = useState<string[] | null>(null)
  const [voice, setVoice] = useState('')
  const [rate, setRate] = useState(0)
  const [text, setText] = useState('')
  const [subs, setSubs] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    window.stagehand?.voices().then((v) => { setVoices(v); setVoice(v[0] ?? '') })
  }, [])

  const go = async () => {
    setBusy(true)
    setError(null)
    const at = ed.time
    const r = await window.stagehand!.speak(text, voice, rate)
    if (!r.ok || !r.path) { setBusy(false); setError(r.error ?? 'Speech failed'); return }
    const m = await place(r.path, at)
    if (m && subs) {
      const pieces = splitIntoSubtitles(text, at, m.duration)
      ed.update((p) => ({ ...p, subtitles: [...p.subtitles, ...pieces] }))
    }
    setBusy(false)
    onClose()
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal">
        <h3>Speak</h3>
        <div className="muted small">Uses the voices built into Windows, offline. The speech lands on the timeline at {formatTime(ed.time)}.</div>
        <textarea rows={5} autoFocus placeholder="Type what to say…" value={text} onChange={(e) => setText(e.target.value)} />
        {voices && voices.length === 0 && <div className="small warn">No voices found on this computer.</div>}
        {voices && voices.length > 0 && (
          <label className="field">
            <span className="field-label">Voice</span>
            <select className="bare" value={voice} onChange={(e) => setVoice(e.target.value)}>
              {voices.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
        )}
        <label className="field">
          <span className="field-label">Speed</span>
          <input type="range" min={-5} max={5} value={rate} onChange={(e) => setRate(Number(e.target.value))} />
          <span className="mono small">{rate > 0 ? `+${rate}` : rate}</span>
        </label>
        <label className="check"><input type="checkbox" checked={subs} onChange={(e) => setSubs(e.target.checked)} /> Add matching subtitles</label>
        {error && <pre className="error-log">{error}</pre>}
        <div className="modal-actions">
          <button onClick={onClose} disabled={busy}>Cancel</button>
          <button className="primary" disabled={busy || !text.trim() || !voices?.length} onClick={go}>{busy ? 'Speaking…' : 'Add speech'}</button>
        </div>
      </div>
    </div>
  )
}
