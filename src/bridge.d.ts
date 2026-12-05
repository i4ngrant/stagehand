export {}

export interface ProbeReply {
  ok: boolean
  error?: string
  kind: 'video' | 'image' | 'audio'
  width: number
  height: number
  duration: number
  hasAudio: boolean
}

export interface RenderStartSpec {
  name: string
  out?: string
  width: number
  height: number
  fps: number
  duration: number
  audio: { path: string; start: number; offset: number; duration: number; volume: number; speed?: number }[]
}

declare global {
  interface Window {
    stagehand?: {
      platform?: 'desktop' | 'web'
      openProject(path?: string): Promise<{ path: string; text: string } | null>
      saveProject(text: string, currentPath: string | null, saveAs: boolean): Promise<string | null>
      writeAutosave(text: string): Promise<void>
      readAutosave(): Promise<string | null>
      launchFile(): Promise<string | null>
      autoRender(): Promise<string | null>
      startTime(): Promise<number>
      quit(code: number): Promise<void>
      pickMedia(): Promise<string[]>
      probeMedia(path: string): Promise<ProbeReply>
      pathForFile(file: File): string
      renderStart(spec: RenderStartSpec): Promise<string | null>
      renderFrame(frame: Uint8Array): Promise<void>
      renderFinish(): Promise<{ ok: boolean; path?: string; error?: string }>
      renderCancel(): Promise<void>
      showItem(path: string): Promise<void>
      saveVoiceOver(data: Uint8Array, ext: string): Promise<string>
      voices(): Promise<string[]>
      speak(text: string, voice: string, rate: number): Promise<{ ok: boolean; path?: string; error?: string }>
      openSrt(): Promise<string | null>
      saveSrt(text: string, name: string): Promise<string | null>
    }
  }
}
