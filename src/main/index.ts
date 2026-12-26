import { app, BrowserWindow, ipcMain, session, shell } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import {
  disconnectWsClient,
  sendToWsClient,
  startHostWsForWindow,
  stopHostWsForWindow
} from './hostWsServer'
import { checkUpdatesOnStartup, initAutoUpdater } from './updater'

// Gelen WebRTC ses akışlarının kullanıcı tıklaması beklemeden anında çalmasını sağlar
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

let testWindowCounter = 1

function configureMediaPermissions(targetSession: Electron.Session): void {
  targetSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = ['media', 'audioCapture', 'notifications', 'clipboard-read', 'clipboard-sanitized-write']
    callback(allowed.includes(permission))
  })

  targetSession.setPermissionCheckHandler((_webContents, permission) => {
    const allowed = ['media', 'audioCapture', 'notifications', 'clipboard-read', 'clipboard-sanitized-write']
    return allowed.includes(permission)
  })
}

function createAppWindow(isTestPeer = false): BrowserWindow {
  const partition = isTestPeer ? `inmemory-test-peer-${testWindowCounter++}` : 'persist:echocord-main'
  const winSession = session.fromPartition(partition)
  configureMediaPermissions(winSession)

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 620,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#1e1f22',
    title: isTestPeer ? `EchoCord — Test Kullanıcısı #${testWindowCounter - 1}` : 'EchoCord',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      session: winSession,
      additionalArguments: isTestPeer ? ['--echocord-test-peer=1'] : []
    }
  })

  const wcId = win.webContents.id

  win.on('ready-to-show', () => {
    win.show()
  })

  win.on('close', () => {
    void stopHostWsForWindow(wcId)
  })

  win.on('closed', () => {
    void stopHostWsForWindow(wcId)
  })

  win.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  const query = isTestPeer ? '?testPeer=1' : ''
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}${query}`)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'), {
      search: isTestPeer ? 'testPeer=1' : ''
    })
  }

  return win
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.rdmenterprise.echocord')
  configureMediaPermissions(session.defaultSession)
  initAutoUpdater()

  ipcMain.handle('host-ws:start', async (event, preferredPort?: number) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return { ok: false, error: 'Pencere bulunamadı.' }
    return startHostWsForWindow(win, preferredPort)
  })

  ipcMain.handle('host-ws:stop', async (event) => {
    await stopHostWsForWindow(event.sender.id)
    return { ok: true }
  })

  ipcMain.handle('host-ws:send', (event, connId: string, rawJson: string) => {
    return sendToWsClient(event.sender.id, connId, rawJson)
  })

  ipcMain.handle('host-ws:disconnect-client', (event, connId: string) => {
    disconnectWsClient(event.sender.id, connId)
    return true
  })

  ipcMain.handle('app:open-test-window', () => {
    createAppWindow(true)
    return true
  })

  const mainWindow = createAppWindow(false)
  mainWindow.once('ready-to-show', () => {
    // Uygulama her açıldığında GitHub Releases üzerinden yeni yama olup olmadığını otomatik kontrol et
    setTimeout(() => {
      checkUpdatesOnStartup()
    }, 2000)
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      const mainWindow = createAppWindow(false)
  mainWindow.once('ready-to-show', () => {
    // Uygulama her açıldığında GitHub Releases üzerinden yeni yama olup olmadığını otomatik kontrol et
    setTimeout(() => {
      checkUpdatesOnStartup()
    }, 2000)
  })
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
