import { app, BrowserWindow, ipcMain } from 'electron'
import { autoUpdater, NsisUpdater } from 'electron-updater'
import type { UpdateStatusPayload } from '@shared/protocol'

let currentStatus: UpdateStatusPayload = {
  stage: 'idle',
  currentVersion: app.getVersion()
}

let isManualCheck = false
let initialized = false

function broadcastUpdateStatus(next: UpdateStatusPayload): void {
  currentStatus = next
  for (const win of BrowserWindow.getAllWindows()) {
    try {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        win.webContents.send('updater:status', currentStatus)
      }
    } catch {
      // Kapanmakta olan pencereleri yoksay
    }
  }
}

export function initAutoUpdater(): void {
  if (initialized) return
  initialized = true

  const currentVersion = app.getVersion()
  currentStatus = {
    stage: app.isPackaged ? 'idle' : 'dev-mode',
    currentVersion
  }

  // İmzasız (unsigned) GitHub Release paketlerinin Windows üzerinde reddedilmemesi için
  // yalnızca Authenticode sertifika kontrolünü devre dışı bırakır (SHA-512 bütünlük doğrulaması aktif kalır).
  if ('verifyUpdateCodeSignature' in autoUpdater) {
    ;(autoUpdater as NsisUpdater).verifyUpdateCodeSignature = async () => null
  }

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.autoRunAppAfterInstall = true
  autoUpdater.allowPrerelease = false

  autoUpdater.setFeedURL({
    provider: 'github',
    owner: 'RDM-Enterprise',
    repo: 'echocord',
    releaseType: 'release'
  })

  autoUpdater.on('checking-for-update', () => {
    broadcastUpdateStatus({
      stage: 'checking',
      currentVersion,
      manual: isManualCheck,
      message: 'GitHub üzerinde yeni güncellemeler kontrol ediliyor...'
    })
  })

  autoUpdater.on('update-available', (info) => {
    broadcastUpdateStatus({
      stage: 'available',
      currentVersion,
      latestVersion: info.version,
      percent: 0,
      manual: isManualCheck,
      message: `Yeni güncelleme bulundu (v${info.version}), internetten indiriliyor...`
    })
  })

  autoUpdater.on('download-progress', (prog) => {
    broadcastUpdateStatus({
      stage: 'downloading',
      currentVersion,
      latestVersion: currentStatus.latestVersion,
      percent: Math.min(100, Math.max(0, Math.round(prog.percent))),
      transferredMB: Number((prog.transferred / (1024 * 1024)).toFixed(1)),
      totalMB: Number((prog.total / (1024 * 1024)).toFixed(1)),
      manual: isManualCheck,
      message: `Yeni yama indiriliyor... %${Math.round(prog.percent)}`
    })
  })

  autoUpdater.on('update-downloaded', (ev) => {
    isManualCheck = false
    broadcastUpdateStatus({
      stage: 'downloaded',
      currentVersion,
      latestVersion: ev.version,
      percent: 100,
      message: `EchoCord v${ev.version} indirildi! Kurup yeniden başlatmaya hazır.`
    })
  })

  autoUpdater.on('update-not-available', (info) => {
    const manual = isManualCheck
    isManualCheck = false
    broadcastUpdateStatus({
      stage: 'up-to-date',
      currentVersion,
      latestVersion: info.version,
      manual,
      message: `Uygulamanız en güncel sürümde (v${currentVersion}).`
    })
  })

  autoUpdater.on('error', (err) => {
    const manual = isManualCheck
    const wasDownloading =
      currentStatus.stage === 'available' || currentStatus.stage === 'downloading'
    isManualCheck = false

    // Başlangıçtaki sessiz kontrolde internet yoksa kullanıcıyı hata kutusuyla rahatsız etme
    if (!manual && !wasDownloading) {
      broadcastUpdateStatus({
        stage: 'idle',
        currentVersion
      })
      return
    }

    broadcastUpdateStatus({
      stage: 'error',
      currentVersion,
      manual: true,
      message: `Güncelleme kontrolü başarısız oldu: ${err.message}`
    })
  })

  ipcMain.handle('updater:get-status', () => currentStatus)

  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) {
      const devStatus: UpdateStatusPayload = {
        stage: 'dev-mode',
        currentVersion,
        manual: true,
        message: 'Geliştirici modunda çalışıyorsunuz. Otomatik güncelleme kurulu .exe sürümünde aktiftir.'
      }
      broadcastUpdateStatus(devStatus)
      return devStatus
    }

    try {
      isManualCheck = true
      await autoUpdater.checkForUpdates()
    } catch {
      // Hata olayı autoUpdater.on('error') tarafından işlenir
    }
    return currentStatus
  })

  ipcMain.handle('updater:install', () => {
    if (currentStatus.stage === 'downloaded') {
      setImmediate(() => {
        autoUpdater.quitAndInstall(false, true)
      })
      return true
    }
    return false
  })
}

export function checkUpdatesOnStartup(): void {
  if (!app.isPackaged) return
  isManualCheck = false
  void autoUpdater.checkForUpdates().catch(() => undefined)
}
