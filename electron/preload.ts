import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('stagehand', {
  openProject: (path?: string) => ipcRenderer.invoke('project:open', path),
  saveProject: (text: string, currentPath: string | null, saveAs: boolean) =>
    ipcRenderer.invoke('project:save', text, currentPath, saveAs),
  writeAutosave: (text: string) => ipcRenderer.invoke('autosave:write', text),
  readAutosave: () => ipcRenderer.invoke('autosave:read'),
  launchFile: () => ipcRenderer.invoke('app:launchFile'),
})
