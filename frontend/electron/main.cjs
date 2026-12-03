const { app, BrowserWindow, ipcMain, shell, screen } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const http = require('node:http')
const { spawn } = require('node:child_process')

// Keep logging from crashing the app when the parent console/pipe goes away.
process.stdout.on('error', () => {})
process.stderr.on('error', () => {})

const BACKEND_PORT = Number(process.env.SOUL_BACKEND_PORT || 8756)
const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`
const DEV_URL = process.env.VITE_DEV_SERVER_URL || ''

const LOGIN_WIDTH = 380
const LOGIN_HEIGHT = 580
const MAIN_MIN_WIDTH = 720
const MAIN_MIN_HEIGHT = 520
const MAIN_WIDTH = 1200
const MAIN_HEIGHT = 760

let mainWindow = null
let backendProcess = null

function backendDir() {
  const packaged = path.join(process.resourcesPath || '', 'backend')
  if (app.isPackaged && fs.existsSync(packaged)) return packaged
  return path.resolve(__dirname, '..', '..', 'backend')
}

function healthCheck() {
  return new Promise((resolve) => {
    const req = http.get(`${BACKEND_URL}/api/health`, { timeout: 1200 }, (res) => {
      res.resume()
      resolve(res.statusCode === 200)
    })
    req.on('error', () => resolve(false))
    req.on('timeout', () => {
      req.destroy()
      resolve(false)
    })
  })
}

async function waitForBackend(timeoutMs = 25000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (await healthCheck()) return true
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  return false
}

function spawnBackend() {
  if (backendProcess) return
  const cwd = backendDir()
  const python = process.env.SOUL_PYTHON || 'python'
  const env = {
    ...process.env,
    SOUL_BACKEND_PORT: String(BACKEND_PORT),
    SOUL_CLONE_SECRET: process.env.SOUL_CLONE_SECRET || 'soul3-clone-local',
    PYTHONUNBUFFERED: '1',
  }
  try {
    backendProcess = spawn(python, ['-m', 'uvicorn', 'soul_backend.main:app', '--host', '127.0.0.1', '--port', String(BACKEND_PORT), '--log-level', 'warning'], {
      cwd,
      env,
      windowsHide: true,
      stdio: 'ignore',
    })
  } catch (error) {
    backendProcess = null
    console.error('Unable to start backend:', error)
  }
}

async function ensureBackend() {
  if (await healthCheck()) return true
  spawnBackend()
  return waitForBackend()
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: LOGIN_WIDTH,
    height: LOGIN_HEIGHT,
    minWidth: LOGIN_WIDTH,
    minHeight: LOGIN_HEIGHT,
    maxWidth: LOGIN_WIDTH,
    maxHeight: LOGIN_HEIGHT,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    center: true,
    frame: false,
    title: 'SOUL 3.0',
    backgroundColor: '#111725',
    icon: path.resolve(__dirname, '..', 'public', 'assets', 'application.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })
  mainWindow.setMenuBarVisibility(false)

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('soul:maximized-changed', true)
  })
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('soul:maximized-changed', false)
  })

  mainWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    console.log(`[renderer:${level}] ${message} (${sourceId}:${line})`)
  })
  mainWindow.webContents.on('did-fail-load', (_event, code, description, url) => {
    console.error(`[renderer] failed to load ${url}: ${code} ${description}`)
  })
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[renderer] process gone:', details)
  })

  if (DEV_URL) {
    mainWindow.loadURL(DEV_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })
}

ipcMain.handle('soul:main-mode', () => {
  if (!mainWindow) return
  const { width: workWidth, height: workHeight } = screen.getPrimaryDisplay().workAreaSize
  mainWindow.setResizable(true)
  mainWindow.setMaximizable(true)
  mainWindow.setFullScreenable(true)
  mainWindow.setMaximumSize(0, 0)
  mainWindow.setMinimumSize(MAIN_MIN_WIDTH, MAIN_MIN_HEIGHT)
  mainWindow.setSize(Math.min(MAIN_WIDTH, workWidth), Math.min(MAIN_HEIGHT, workHeight))
  mainWindow.center()
  mainWindow.setTitle('SOUL 3.0')
  mainWindow.maximize()
})

ipcMain.handle('soul:login-mode', () => {
  if (!mainWindow) return
  mainWindow.unmaximize()
  mainWindow.setResizable(false)
  mainWindow.setMaximizable(false)
  mainWindow.setFullScreenable(false)
  mainWindow.setMinimumSize(LOGIN_WIDTH, LOGIN_HEIGHT)
  mainWindow.setMaximumSize(LOGIN_WIDTH, LOGIN_HEIGHT)
  mainWindow.setSize(LOGIN_WIDTH, LOGIN_HEIGHT)
  mainWindow.center()
  mainWindow.setTitle('Login Form')
})

ipcMain.handle('soul:quit', () => app.quit())
ipcMain.handle('soul:api-base', () => BACKEND_URL)

ipcMain.handle('soul:window-minimize', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.minimize()
  }
})

ipcMain.handle('soul:window-maximize', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow.maximize()
    }
  }
})

ipcMain.handle('soul:window-close', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.close()
  }
})

ipcMain.handle('soul:window-is-maximized', () => {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow.isMaximized() : false
})

app.whenReady().then(() => {
  // Show the window immediately; the renderer waits for /api/health before its
  // first request, so a cold Python start never delays the first paint.
  createWindow()
  ensureBackend().catch((error) => {
    console.error('Unable to start backend:', error)
  })
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  app.quit()
})

app.on('before-quit', () => {
  if (backendProcess && !backendProcess.killed) {
    try {
      backendProcess.kill()
    } catch (error) {
      // ignore
    }
  }
})
