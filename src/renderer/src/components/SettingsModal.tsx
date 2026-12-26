import React, { useEffect, useState } from 'react'
import { X, Mic, Volume2, Keyboard, Radio, RefreshCw, Sparkles } from 'lucide-react'
import { useServerStore } from '@renderer/store/useServerStore'
import { voiceEngine } from '@renderer/services/voiceEngine'
import { useAutoUpdateStatus } from './UpdateBanner'

function formatKeyCodeLabel(e: KeyboardEvent): string {
  const map: Record<string, string> = {
    ControlLeft: 'Sol Ctrl',
    ControlRight: 'Sağ Ctrl',
    ShiftLeft: 'Sol Shift',
    ShiftRight: 'Sağ Shift',
    AltLeft: 'Sol Alt',
    AltRight: 'Sağ Alt',
    Space: 'Boşluk (Space)',
    CapsLock: 'Caps Lock',
    Tab: 'Tab',
    Backquote: 'É / ~'
  }
  if (map[e.code]) return map[e.code]
  if (e.code.startsWith('Key')) return e.code.slice(3)
  if (e.code.startsWith('Digit')) return e.code.slice(5)
  return e.key.length === 1 ? e.key.toUpperCase() : e.code
}

export const SettingsModal: React.FC = () => {
  const {
    settingsOpen,
    voiceMode,
    pttKeyLabel,
    selectedMicId,
    selectedSpeakerId,
    setSettingsOpen,
    setVoiceMode,
    setPttKey
  } = useServerStore()

  const [mics, setMics] = useState<MediaDeviceInfo[]>([])
  const [speakers, setSpeakers] = useState<MediaDeviceInfo[]>([])
  const [recordingKey, setRecordingKey] = useState(false)
  const { status: updateStatus, triggerCheck, triggerInstall } = useAutoUpdateStatus()

  useEffect(() => {
    if (!settingsOpen) return
    let active = true

    const loadDevices = async (): Promise<void> => {
      try {
        const list = await navigator.mediaDevices.enumerateDevices()
        if (!active) return
        setMics(list.filter((d) => d.kind === 'audioinput'))
        setSpeakers(list.filter((d) => d.kind === 'audiooutput'))
      } catch {
        // ignore if enumerateDevices unavailable
      }
    }

    void loadDevices()
    return () => {
      active = false
    }
  }, [settingsOpen])

  useEffect(() => {
    if (!recordingKey) return

    const onKeyDown = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      if (e.code === 'Escape') {
        setRecordingKey(false)
        return
      }
      setPttKey(e.code, formatKeyCodeLabel(e))
      setRecordingKey(false)
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [recordingKey, setPttKey])

  if (!settingsOpen) return null

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-discord-darker w-full max-w-lg rounded-2xl border border-white/10 shadow-2xl overflow-hidden">
        {/* Başlık */}
        <div className="px-5 py-4 border-b border-black/30 flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Ses ve Giriş Ayarları</h3>
          <button
            type="button"
            onClick={() => {
              setRecordingKey(false)
              setSettingsOpen(false)
            }}
            className="p-1.5 rounded-lg hover:bg-discord-hover text-discord-muted hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Mikrofon & Hoparlör Seçimi */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="flex items-center gap-1.5 text-xs uppercase font-bold text-discord-muted mb-1.5">
                <Mic className="w-3.5 h-3.5" /> Giriş Cihazı (Mikrofon)
              </label>
              <select
                value={selectedMicId}
                onChange={(e) => void voiceEngine.switchMicrophone(e.target.value)}
                className="w-full bg-discord-input text-white text-xs px-3 py-2.5 rounded-lg outline-none focus:ring-2 focus:ring-discord-blurple"
              >
                <option value="default">Varsayılan Mikrofon</option>
                {mics.map((m, idx) => (
                  <option key={m.deviceId || idx} value={m.deviceId}>
                    {m.label || `Mikrofon #${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs uppercase font-bold text-discord-muted mb-1.5">
                <Volume2 className="w-3.5 h-3.5" /> Çıkış Cihazı (Hoparlör)
              </label>
              <select
                value={selectedSpeakerId}
                onChange={(e) => void voiceEngine.switchSpeaker(e.target.value)}
                className="w-full bg-discord-input text-white text-xs px-3 py-2.5 rounded-lg outline-none focus:ring-2 focus:ring-discord-blurple"
              >
                <option value="default">Varsayılan Çıkış Cihazı</option>
                {speakers.map((s, idx) => (
                  <option key={s.deviceId || idx} value={s.deviceId}>
                    {s.label || `Hoparlör #${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Giriş Modu */}
          <div>
            <label className="block text-xs uppercase font-bold text-discord-muted mb-2">
              Mikrofon Giriş Modu
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setVoiceMode('open')
                  voiceEngine.applyTrackGate()
                }}
                className={`p-3.5 rounded-xl border text-left transition ${
                  voiceMode === 'open'
                    ? 'bg-discord-blurple/20 border-discord-blurple text-white'
                    : 'bg-discord-darkest/60 border-white/5 text-discord-muted hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm mb-1">
                  <Radio className="w-4 h-4 text-discord-green" />
                  Ses Algılama
                </div>
                <p className="text-[11px] opacity-80">
                  Mikrofonunuz açıkken konuştuğunuzda sesiniz otomatik iletilir.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setVoiceMode('ptt')
                  voiceEngine.applyTrackGate()
                }}
                className={`p-3.5 rounded-xl border text-left transition ${
                  voiceMode === 'ptt'
                    ? 'bg-discord-blurple/20 border-discord-blurple text-white'
                    : 'bg-discord-darkest/60 border-white/5 text-discord-muted hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm mb-1">
                  <Keyboard className="w-4 h-4 text-discord-blurple" />
                  Bas-Konuş (PTT)
                </div>
                <p className="text-[11px] opacity-80">
                  Yalnızca belirlediğiniz kısayol tuşuna basılı tutarken ses iletilir.
                </p>
              </button>
            </div>
          </div>

          {/* Bas-Konuş Kısayolu */}
          {voiceMode === 'ptt' && (
            <div className="p-4 rounded-xl bg-discord-darkest border border-white/5 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-white">Bas-Konuş Kısayol Tuşu</div>
                <div className="text-[11px] text-discord-muted mt-0.5">
                  Sohbet yazarken de sorunsuz çalışması için Sol Ctrl veya Alt önerilir.
                </div>
              </div>

              <button
                type="button"
                onClick={() => setRecordingKey(true)}
                className={`px-4 py-2 rounded-lg text-xs font-mono font-bold border transition shrink-0 ${
                  recordingKey
                    ? 'bg-discord-red/20 border-discord-red text-red-200 animate-pulse'
                    : 'bg-discord-input border-white/10 text-white hover:border-discord-blurple'
                }`}
              >
                {recordingKey ? 'Bir tuşa basın...' : pttKeyLabel}
              </button>
            </div>
          )}

          {/* GitHub Otomatik Güncelleme Bölümü */}
          <div className="p-4 rounded-xl bg-discord-darkest border border-white/5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white">
                Otomatik Güncelleme (v{updateStatus.currentVersion})
              </div>
              <div className="text-[11px] text-discord-muted mt-0.5 truncate">
                {updateStatus.message ??
                  'Uygulama her açılışta GitHub Releases üzerinden yeni yamaları otomatik indirir.'}
              </div>
            </div>

            {updateStatus.stage === 'downloaded' ? (
              <button
                type="button"
                onClick={() => void triggerInstall()}
                className="px-3.5 py-2 rounded-lg bg-discord-green hover:brightness-110 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Şimdi Güncelle
              </button>
            ) : (
              <button
                type="button"
                disabled={
                  updateStatus.stage === 'checking' || updateStatus.stage === 'downloading'
                }
                onClick={() => void triggerCheck()}
                className="px-3.5 py-2 rounded-lg bg-discord-input hover:bg-discord-hover disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 border border-white/10 shrink-0 transition"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${updateStatus.stage === 'checking' ? 'animate-spin text-discord-blurple' : ''}`}
                />
                {updateStatus.stage === 'downloading'
                  ? `İndiriliyor %${updateStatus.percent ?? 0}`
                  : 'Kontrol Et'}
              </button>
            )}
          </div>
        </div>

        <div className="px-5 py-3 bg-discord-darkest/70 border-t border-black/30 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setRecordingKey(false)
              setSettingsOpen(false)
            }}
            className="px-4 py-2 rounded-lg bg-discord-blurple hover:bg-discord-blurpleHover text-white text-xs font-semibold transition"
          >
            Tamam
          </button>
        </div>
      </div>
    </div>
  )
}
