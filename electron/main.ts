import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron'
import { promises as fs } from 'fs'
import path from 'path'

const FILTERS = [{ name: 'Stagehand project', extensions: ['stagehand'] }]
const autosavePath = () => path.join(app.getPath('userData'), 'autosave.stagehand')

let win: BrowserWindow | null = null

function createWindow() {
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
    },
  })
  Menu.setApplicationMenu(null)

  const devUrl = process.env.VITE_DEV_SERVER_URL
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
      }, 1500)
    })
  }
}

// A .stagehand file passed on the command line (double-clicked in Explorer)
function fileFromArgs(argv: string[]) {
  return argv.find((a) => a.toLowerCase().endsWith('.stagehand')) ?? null
}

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

ipcMain.handle('app:launchFile', () => fileFromArgs(process.argv))

app.whenReady().then(createWindow)
app.on('window-all-closed', () => app.quit())
