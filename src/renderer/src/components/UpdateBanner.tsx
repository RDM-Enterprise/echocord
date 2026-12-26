import React, { useEffect, useState } from 'react'
import { DownloadCloud, RefreshCw, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react'
import type { UpdateStatusPayload } from '@shared/protocol'

export function useAutoUpdateStatus(): {
  status: UpdateStatusPayload
  triggerCheck: () => Promise<void>
  triggerInstall: () => Promise<void>
} {
  const [status, setStatus] = useState<UpdateStatusPayload>({
    stage: 'idle',
    currentVersion: '1.0.3'
  })

  useEffect(() => {
    if (!window.echocord?.getUpdateStatus) return
    let active = true

    void window.echocord.getUpdateStatus().then((initial) => {
      if (active && initial) setStatus(initial)
    })

    const unsub = window.echocord.onUpdateStatus((next) => {
      if (active) setStatus(next)
    })

    return () => {
      active = false
      unsub()
    }
  }, [])

  const triggerCheck = async (): Promise<void> => {
    if (!window.echocord?.checkForUpdates) return
    const next = await window.echocord.checkForUpdates()
    if (next) setStatus(next)
  }

  const triggerInstall = async (): Promise<void> => {
    if (!window.echocord?.installDownloadedUpdate) return
    await window.echocord.installDownloadedUpdate()
  }

  return { status, triggerCheck, triggerInstall }
}

export const UpdateBanner: React.FC = () => {
  const { status, triggerInstall } = useAutoUpdateStatus()
  const [dismissedStage, setDismissedStage] = useState<string | null>(null)

  // Yeni bir indirme veya kurulum aşamasına geçildiğinde gizlemeyi sıfırla
  useEffect(() => {
    if (
      status.stage === 'available' ||
      status.stage === 'downloading' ||
      status.stage === 'downloaded'
    ) {
      setDismissedStage(null)
    }
  }, [status.stage])

  if (status.stage === 'available' || status.stage === 'downloading') {
    const pct = status.percent ?? 0
    return (
      <div className="bg-discord-blurple text-white text-xs px-4 py-2 flex items-center justify-between gap-4 shrink-0 shadow-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <DownloadCloud className="w-4 h-4 animate-bounce shrink-0" />
          <span className="font-medium truncate">
            Yeni güncelleme bulundu {status.latestVersion ? `(v${status.latestVersion})` : ''} —
            GitHub üzerinden indiriliyor... %{pct}
            {status.transferredMB !== undefined && status.totalMB !== undefined
              ? ` (${status.transferredMB} / ${status.totalMB} MB)`
              : ''}
          </span>
        </div>

        <div className="w-36 h-2 bg-black/30 rounded-full overflow-hidden shrink-0">
          <div
            className="h-full bg-white transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    )
  }

  if (status.stage === 'downloaded') {
    return (
      <div className="bg-discord-green text-white text-xs px-4 py-2 flex items-center justify-between gap-4 shrink-0 shadow-md">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span className="font-semibold truncate">
            Yeni yama (v{status.latestVersion}) indirildi! Uygulamayı kapatırken otomatik kurulur
            veya hemen geçiş yapabilirsiniz.
          </span>
        </div>

        <button
          type="button"
          onClick={() => void triggerInstall()}
          className="px-3 py-1 rounded-md bg-white text-emerald-800 hover:bg-emerald-50 font-bold text-xs shrink-0 shadow transition"
        >
          Şimdi Kur ve Yeniden Başlat
        </button>
      </div>
    )
  }

  // Yalnızca kullanıcı elle kontrol ettiğinde bilgi / hata şeridini göster
  if (status.manual && dismissedStage !== `${status.stage}:${status.message}`) {
    if (status.stage === 'checking') {
      return (
        <div className="bg-discord-darker border-b border-white/10 text-discord-text text-xs px-4 py-1.5 flex items-center gap-2 shrink-0">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-discord-blurple" />
          <span>{status.message ?? 'GitHub güncellemeleri kontrol ediliyor...'}</span>
        </div>
      )
    }

    if (status.stage === 'up-to-date' || status.stage === 'dev-mode') {
      return (
        <div className="bg-emerald-500/15 border-b border-emerald-500/30 text-emerald-200 text-xs px-4 py-1.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-discord-green" />
            <span>{status.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setDismissedStage(`${status.stage}:${status.message}`)}
            className="text-[11px] underline opacity-80 hover:opacity-100"
          >
            Gizle
          </button>
        </div>
      )
    }

    if (status.stage === 'error') {
      return (
        <div className="bg-discord-red/20 border-b border-discord-red/40 text-red-200 text-xs px-4 py-1.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-discord-red" />
            <span>{status.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setDismissedStage(`${status.stage}:${status.message}`)}
            className="text-[11px] underline opacity-80 hover:opacity-100"
          >
            Gizle
          </button>
        </div>
      )
    }
  }

  return null
}
