export {}

declare global {
  interface Window {
    stagehand?: {
      openProject(path?: string): Promise<{ path: string; text: string } | null>
      saveProject(text: string, currentPath: string | null, saveAs: boolean): Promise<string | null>
      writeAutosave(text: string): Promise<void>
      readAutosave(): Promise<string | null>
      launchFile(): Promise<string | null>
    }
  }
}
