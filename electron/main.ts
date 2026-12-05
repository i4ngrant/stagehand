import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from 'electron'
import { promises as fs } from 'fs'
import path from 'path'
import { AUDIO_EXT, convert, Encoder, IMAGE_EXT, probe, RenderSpec, VIDEO_EXT } from './media'
import { listVoices, speakToFile } from './speech'

const mediaDir = async (sub: string) => {
  const dir = path.join(app.getPath('documents'), 'Stagehand', sub)
  await fs.mkdir(dir, { recursive: true })
  return dir
}
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)

const FILTERS = [{ name: 'Stagehand project', extensions: ['stagehand'] }]
const autosavePath = () => path.join(app.getPath('userData'), 'autosave.stagehand')

let win: BrowserWindow | null = null
let encoder: Encoder | null = null
let encoderOut: string | null = null

function createWindow() {
  const devUrl = process.env.VITE_DEV_SERVER_URL
  win = new BrowserWindow({
    width: 1600,
    height: 950,
    minWidth: 1100,
    minHeight: 680,
    backgroundColor: '#121214',
    title: 'Stagehand',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // the dev server is http://, which can't show local file:// media otherwise
      webSecurity: !devUrl,
    },
  })
  Menu.setApplicationMenu(null)

  if (devUrl) win.loadURL(devUrl)
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))

  // Used by tests and docs: STAGEHAND_SCREENSHOT=out.png saves one frame of the UI and quits.
  const shot = process.env.STAGEHAND_SCREENSHOT
  if (shot) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        const img = await win!.webContents.capturePage()
        await fs.writeFile(shot, img.toPNG())
        app.quit()
      }, Number(process.env.STAGEHAND_SCREENSHOT_DELAY ?? 1500))
    })
  }
}

// A .stagehand file passed on the command line (double-clicked in Explorer)
function fileFromArgs(argv: string[]) {
  return argv.find((a) => a.toLowerCase().endsWith('.stagehand')) ?? null
}

// ---------- projects ----------

ipcMain.handle('project:open', async (_e, givenPath?: string) => {
  let file = givenPath
  if (!file) {
    const res = await dialog.showOpenDialog(win!, { filters: FILTERS, properties: ['openFile'] })
    if (res.canceled || !res.filePaths[0]) return null
    file = res.filePaths[0]
  }
  return { path: file, text: await fs.readFile(file, 'utf8') }
})

ipcMain.handle('project:save', async (_e, text: string, currentPath: string | null, saveAs: boolean) => {
  let file = currentPath
  if (!file || saveAs) {
    const res = await dialog.showSaveDialog(win!, { filters: FILTERS, defaultPath: 'Untitled.stagehand' })
    if (res.canceled || !res.filePath) return null
    file = res.filePath
  }
  await fs.writeFile(file, text, 'utf8')
  return file
})

ipcMain.handle('autosave:write', async (_e, text: string) => {
  await fs.writeFile(autosavePath(), text, 'utf8')
})

ipcMain.handle('autosave:read', async () => {
  try {
    return await fs.readFile(autosavePath(), 'utf8')
  } catch {
    return null
  }
})

ipcMain.handle('app:launchFile', () => (process.env.STAGEHAND_OPEN ?? fileFromArgs(process.argv)))

// Smoke tests: STAGEHAND_OPEN=project STAGEHAND_RENDER=out.mp4 renders the project and quits.
ipcMain.handle('app:autoRender', () => process.env.STAGEHAND_RENDER ?? null)
ipcMain.handle('app:startTime', () => Number(process.env.STAGEHAND_TIME ?? 0))
ipcMain.handle('app:quit', (_e, code: number) => app.exit(code))

// ---------- media ----------

ipcMain.handle('media:pick', async () => {
  const res = await dialog.showOpenDialog(win!, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Media', extensions: [...VIDEO_EXT, ...IMAGE_EXT, ...AUDIO_EXT] },
      { name: 'All files', extensions: ['*'] },
    ],
  })
  return res.canceled ? [] : res.filePaths
})

ipcMain.handle('media:probe', async (_e, file: string) => {
  try {
    return { ok: true, ...(await probe(file)) }
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
})

// ---------- render ----------

ipcMain.handle('render:start', async (_e, spec: Omit<RenderSpec, 'out'> & { name: string; out?: string }) => {
  let out = spec.out
  if (!out) {
    const res = await dialog.showSaveDialog(win!, {
      defaultPath: `${spec.name}.mp4`,
      filters: [{ name: 'MP4 video', extensions: ['mp4'] }],
    })
    if (res.canceled || !res.filePath) return null
    out = res.filePath
  }
  encoder?.cancel()
  encoder = new Encoder({ ...spec, out })
  encoderOut = out
  return out
})

ipcMain.handle('render:frame', async (_e, frame: Uint8Array) => {
  if (!encoder) throw new Error('No render in progress')
  await encoder.write(frame)
})

ipcMain.handle('render:finish', async () => {
  const enc = encoder
  encoder = null
  if (!enc) return { ok: false, error: 'No render in progress' }
  try {
    await enc.finish()
    return { ok: true, path: encoderOut }
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
})

ipcMain.handle('render:cancel', async () => {
  encoder?.cancel()
  encoder = null
  if (encoderOut) await fs.rm(encoderOut, { force: true }).catch(() => {})
})

ipcMain.handle('shell:showItem', (_e, file: string) => shell.showItemInFolder(file))

// ---------- voice over and speech ----------

ipcMain.handle('vo:save', async (_e, data: Uint8Array, ext: string) => {
  // browser recordings have no length in their header, so convert to WAV, which does
  const base = path.join(await mediaDir('Recordings'), `Voice over ${stamp()}`)
  const raw = `${base}.${ext.replace(/[^a-z0-9]/gi, '') || 'webm'}`
  await fs.writeFile(raw, data)
  try {
    await convert(raw, `${base}.wav`)
    await fs.rm(raw, { force: true })
    return `${base}.wav`
  } catch {
    return raw
  }
})

ipcMain.handle('speech:voices', async () => {
  try {
    return await listVoices()
  } catch {
    return []
  }
})

ipcMain.handle('speech:speak', async (_e, text: string, voice: string, rate: number) => {
  const file = path.join(await mediaDir('Speech'), `Speech ${stamp()}.wav`)
  try {
    await speakToFile(text, voice, rate, file)
    return { ok: true, path: file }
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
})

// ---------- subtitles files ----------

ipcMain.handle('srt:open', async () => {
  const res = await dialog.showOpenDialog(win!, { filters: [{ name: 'Subtitles', extensions: ['srt'] }], properties: ['openFile'] })
  if (res.canceled || !res.filePaths[0]) return null
  return fs.readFile(res.filePaths[0], 'utf8')
})

ipcMain.handle('srt:save', async (_e, text: string, name: string) => {
  const res = await dialog.showSaveDialog(win!, { defaultPath: `${name}.srt`, filters: [{ name: 'Subtitles', extensions: ['srt'] }] })
  if (res.canceled || !res.filePath) return null
  await fs.writeFile(res.filePath, text, 'utf8')
  return res.filePath
})

app.whenReady().then(() => {
  // the microphone is only used for voice over, when you press record
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'media'))
  createWindow()
})
app.on('window-all-closed', () => app.quit())
