import React, { useState } from 'react'
import {
  Radio,
  LogIn,
  Server,
  ShieldCheck,
  Wifi,
  Globe,
  Copy,
  AppWindow,
  AlertCircle,
  Loader2,
  Settings,
  RefreshCw
} from 'lucide-react'
import { DEFAULT_WS_PORT, isDirectAddressInput } from '@shared/protocol'
import { AVATAR_COLORS, useServerStore } from '@renderer/store/useServerStore'
import { sessionController } from '@renderer/services/sessionController'
import { useAutoUpdateStatus } from './UpdateBanner'

export const WelcomeScreen: React.FC = () => {
  const {
    nickname,
    avatarColor,
    connectionStatus,
    connectionError,
    setProfile,
    setSettingsOpen
  } = useServerStore()
  const { status: updateStatus, triggerCheck } = useAutoUpdateStatus()

  const isTestPeer = typeof window !== 'undefined' && Boolean(window.echocord?.isTestPeer)
  const [activeTab, setActiveTab] = useState<'host' | 'join'>(isTestPeer ? 'join' : 'host')
  const [localNick, setLocalNick] = useState(nickname)
  const [serverName, setServerName] = useState(`${nickname} Odası`)
  const [portInput, setPortInput] = useState(String(DEFAULT_WS_PORT))
  const [joinTarget, setJoinTarget] = useState('')

  const isConnecting = connectionStatus === 'connecting'
  const detectedDirect = isDirectAddressInput(joinTarget)

  const handleNickChange = (val: string): void => {
    setLocalNick(val)
    setProfile(val)
  }

  const handleStartHost = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (isConnecting) return
    setProfile(localNick)
    const parsedPort = Number(portInput) || DEFAULT_WS_PORT
    await sessionController.startHosting(serverName, parsedPort)
  }

  const handleJoin = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (isConnecting) return
    setProfile(localNick)
    await sessionController.joinServer(joinTarget)
  }

  return (
    <div className="h-full w-full bg-discord-darkest flex items-center justify-center p-6 overflow-y-auto">
      <div className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-12 bg-discord-darker rounded-2xl shadow-2xl border border-white/5 overflow-hidden">
        {/* Sol: Profil ve Mimari Özeti */}
        <div className="md:col-span-5 bg-discord-darkest/70 p-6 flex flex-col justify-between border-b md:border-b-0 md:border-r border-white/5">
          <div>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-discord-blurple flex items-center justify-center shadow-lg shadow-discord-blurple/30">
                  <Radio className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="text-lg font-bold text-white tracking-tight">EchoCord</h1>
                  <p className="text-xs text-discord-muted">Cihaz İçi Sunuculu Ses & Chat</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Ses ve Bas-Konuş Ayarları"
                className="p-2 rounded-lg bg-discord-darker hover:bg-discord-hover text-discord-muted hover:text-white transition"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>

            {/* Kullanıcı Kimliği */}
            <div className="bg-discord-darker/90 rounded-xl p-4 border border-white/5 mb-5">
              <div className="flex items-center gap-3 mb-3">
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg shrink-0 shadow-inner"
                  style={{ backgroundColor: avatarColor }}
                >
                  {(localNick.trim()[0] || 'K').toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <label className="block text-[11px] uppercase font-semibold text-discord-muted mb-1">
                    Görünen Adınız
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={localNick}
                    onChange={(e) => handleNickChange(e.target.value)}
                    placeholder="Takma adınız..."
                    className="w-full bg-discord-input text-white text-sm px-3 py-1.5 rounded-md outline-none focus:ring-2 focus:ring-discord-blurple"
                  />
                </div>
              </div>

              <div>
                <span className="block text-[11px] uppercase font-semibold text-discord-muted mb-2">
                  Avatar Rengi
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {AVATAR_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setProfile(localNick, color)}
                      className={`w-6 h-6 rounded-full transition transform ${
                        avatarColor === color
                          ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-discord-darker'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 text-xs text-discord-muted">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-discord-green shrink-0 mt-0.5" />
                <span>
                  <strong className="text-discord-text">Merkezi Sunucu Yok:</strong> Oda verileri ve
                  sinyal sistemi doğrudan aramayı başlatan kişinin cihazında çalışır.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Globe className="w-4 h-4 text-discord-blurple shrink-0 mt-0.5" />
                <span>
                  <strong className="text-discord-text">Çift Bağlantı Modu:</strong> İster port
                  açmadan <em>Davet Kodu</em> ile internetten, ister doğrudan <em>IP:Port</em> ile
                  bağlanın.
                </span>
              </div>
            </div>
          </div>

          {window.echocord && (
            <button
              type="button"
              onClick={() => void window.echocord.openTestWindow()}
              className="mt-6 w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-discord-dark hover:bg-discord-hover text-xs font-medium text-discord-text border border-white/10 transition"
            >
              <AppWindow className="w-4 h-4 text-discord-blurple" />
              Yeni Test Penceresi Aç (2. Kullanıcı)
            </button>
          )}
        </div>

        {/* Sağ: Sunucu Kur veya Katıl */}
        <div className="md:col-span-7 p-6 flex flex-col justify-between">
          <div>
            {/* Sekmeler */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-discord-darkest rounded-xl mb-6">
              <button
                type="button"
                onClick={() => setActiveTab('host')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition ${
                  activeTab === 'host'
                    ? 'bg-discord-blurple text-white shadow'
                    : 'text-discord-muted hover:text-white'
                }`}
              >
                <Server className="w-4 h-4" />
                Sunucu Kur (Bu Cihaz)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('join')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition ${
                  activeTab === 'join'
                    ? 'bg-discord-blurple text-white shadow'
                    : 'text-discord-muted hover:text-white'
                }`}
              >
                <LogIn className="w-4 h-4" />
                Sunucuya Katıl
              </button>
            </div>

            {connectionError && (
              <div className="mb-4 p-3 rounded-lg bg-discord-red/15 border border-discord-red/40 flex items-start gap-2.5 text-xs text-red-200">
                <AlertCircle className="w-4 h-4 text-discord-red shrink-0 mt-0.5" />
                <span>{connectionError}</span>
              </div>
            )}

            {activeTab === 'host' ? (
              <form onSubmit={(e) => void handleStartHost(e)} className="space-y-4">
                <div>
                  <label className="block text-xs uppercase font-bold text-discord-muted mb-1.5">
                    Sunucu / Oda Adı
                  </label>
                  <input
                    type="text"
                    maxLength={36}
                    value={serverName}
                    onChange={(e) => setServerName(e.target.value)}
                    placeholder="Örn: Ekip Sohbet Odası"
                    className="w-full bg-discord-input text-white px-3.5 py-2.5 rounded-lg text-sm outline-none focus:ring-2 focus:ring-discord-blurple"
                  />
                </div>

                <div>
                  <label className="block text-xs uppercase font-bold text-discord-muted mb-1.5">
                    Yerel Sunucu Portu (Doğrudan IP:Port Bağlantıları İçin)
                  </label>
                  <input
                    type="number"
                    min={1024}
                    max={65535}
                    value={portInput}
                    onChange={(e) => setPortInput(e.target.value)}
                    className="w-40 bg-discord-input text-white px-3.5 py-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-discord-blurple font-mono"
                  />
                  <p className="text-[11px] text-discord-muted mt-1.5">
                    Port doluysa otomatik olarak bir sonraki boş port seçilir. Aynı anda hem P2P
                    Davet Kodu hem de IP:Port bağlantısı aktif olur.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-discord-dark/80 border border-white/5 text-xs text-discord-muted space-y-1">
                  <div className="font-semibold text-discord-text">
                    Sunucuyu başlattığınızda otomatik hazırlanacaklar:
                  </div>
                  <div>• Çoklu metin (#genel-sohbet) ve ses (🔊 Genel Ses, Oyun Odası) kanalları</div>
                  <div>• Port açmadan paylaşabileceğiniz tek tıkla kopyalanabilir Davet Kodu</div>
                  <div>• LAN / Tailscale / Radmin VPN için doğrudan IP:Port adres listesi</div>
                </div>

                <button
                  type="submit"
                  disabled={isConnecting}
                  className="w-full py-3 px-4 rounded-xl bg-discord-blurple hover:bg-discord-blurpleHover disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-discord-blurple/25 transition"
                >
                  {isConnecting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Cihaz İçi Sunucu Başlatılıyor...
                    </>
                  ) : (
                    <>
                      <Server className="w-4 h-4" />
                      Sunucuyu Bu Cihazda Başlat
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleJoin(e)} className="space-y-4">
                <div>
                  <label className="block text-xs uppercase font-bold text-discord-muted mb-1.5">
                    Davet Kodu veya IP:Port Adresi
                  </label>
                  <input
                    type="text"
                    value={joinTarget}
                    onChange={(e) => setJoinTarget(e.target.value)}
                    placeholder="Örn: EC-7K4M-9P2X  veya  192.168.1.35:9753"
                    className="w-full bg-discord-input text-white px-3.5 py-2.5 rounded-lg text-sm font-mono outline-none focus:ring-2 focus:ring-discord-blurple"
                  />

                  {joinTarget.trim() && (
                    <div className="mt-2 flex items-center gap-2 text-xs">
                      {detectedDirect ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          <Wifi className="w-3.5 h-3.5" />
                          Algılanan Mod: Doğrudan IP:Port (WebSocket)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-discord-blurple/20 text-indigo-300 border border-discord-blurple/40">
                          <Globe className="w-3.5 h-3.5" />
                          Algılanan Mod: Port Açmadan P2P Davet Kodu
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-discord-dark/80 border border-white/5 space-y-2">
                  <span className="block text-xs font-semibold text-discord-text">
                    Aynı bilgisayardaki açık bir sunucuyu hızlı test etmek için:
                  </span>
                  <button
                    type="button"
                    onClick={() => setJoinTarget(`127.0.0.1:${DEFAULT_WS_PORT}`)}
                    className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-discord-darker hover:bg-discord-hover text-discord-text border border-white/10 transition font-mono"
                  >
                    <Copy className="w-3.5 h-3.5 text-discord-blurple" />
                    127.0.0.1:{DEFAULT_WS_PORT} adresini doldur
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isConnecting || !joinTarget.trim()}
                  className="w-full py-3 px-4 rounded-xl bg-discord-green hover:brightness-110 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-discord-green/20 transition"
                >
                  {isConnecting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Sunucuya Bağlanılıyor...
                    </>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" />
                      Sunucuya Bağlan
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          <div className="pt-4 mt-6 border-t border-white/5 flex items-center justify-between text-[11px] text-discord-muted">
            <span>WebRTC Opus Ses • Bas-Konuş • %0-%200 Kişi Sesi</span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => void triggerCheck()}
                disabled={updateStatus.stage === 'checking' || updateStatus.stage === 'downloading'}
                className="inline-flex items-center gap-1 text-discord-muted hover:text-white transition"
                title="GitHub üzerinde yeni yama olup olmadığını kontrol et"
              >
                <RefreshCw
                  className={`w-3 h-3 ${updateStatus.stage === 'checking' ? 'animate-spin text-discord-blurple' : ''}`}
                />
                <span>Güncellemeleri Kontrol Et</span>
              </button>
              <span>•</span>
              <span>EchoCord v{updateStatus.currentVersion}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
