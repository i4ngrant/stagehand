import { contextBridge, ipcRenderer, webUtils } from 'electron'

contextBridge.exposeInMainWorld('stagehand', {
  platform: 'desktop',
  openProject: (path?: string) => ipcRenderer.invoke('project:open', path),
  saveProject: (text: string, currentPath: string | null, saveAs: boolean) =>
    ipcRenderer.invoke('project:save', text, currentPath, saveAs),
  writeAutosave: (text: string) => ipcRenderer.invoke('autosave:write', text),
  readAutosave: () => ipcRenderer.invoke('autosave:read'),
  launchFile: () => ipcRenderer.invoke('app:launchFile'),
  autoRender: () => ipcRenderer.invoke('app:autoRender'),
  startTime: () => ipcRenderer.invoke('app:startTime'),
  quit: (code: number) => ipcRenderer.invoke('app:quit', code),
  pickMedia: () => ipcRenderer.invoke('media:pick'),
  probeMedia: (path: string) => ipcRenderer.invoke('media:probe', path),
  pathForFile: (file: File) => webUtils.getPathForFile(file),
  renderStart: (spec: unknown) => ipcRenderer.invoke('render:start', spec),
  renderFrame: (frame: Uint8Array) => ipcRenderer.invoke('render:frame', frame),
  renderFinish: () => ipcRenderer.invoke('render:finish'),
  renderCancel: () => ipcRenderer.invoke('render:cancel'),
  showItem: (path: string) => ipcRenderer.invoke('shell:showItem', path),
  saveVoiceOver: (data: Uint8Array, ext: string) => ipcRenderer.invoke('vo:save', data, ext),
  voices: () => ipcRenderer.invoke('speech:voices'),
  speak: (text: string, voice: string, rate: number) => ipcRenderer.invoke('speech:speak', text, voice, rate),
  openSrt: () => ipcRenderer.invoke('srt:open'),
  saveSrt: (text: string, name: string) => ipcRenderer.invoke('srt:save', text, name),
})
