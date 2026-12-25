import React, { useState } from 'react'
import {
  Hash,
  Volume2,
  Plus,
  Copy,
  Check,
  Mic,
  MicOff,
  Headphones,
  PhoneOff,
  Settings,
  LogOut,
  Crown,
  Radio,
  ChevronDown,
  ChevronUp,
  AppWindow,
  AlertTriangle
} from 'lucide-react'
import type { ChannelType } from '@shared/protocol'
import { useServerStore } from '@renderer/store/useServerStore'
import { sessionController } from '@renderer/services/sessionController'

export const ChannelSidebar: React.FC = () => {
  const {
    isHost,
    selfId,
    nickname,
    avatarColor,
    serverName,
    inviteCode,
    hostEndpoints,
    p2pStatus,
    channels,
    activeTextChannelId,
    activeVoiceChannelId,
    users,
    isMuted,
    isDeafened,
    voiceMode,
    pttKeyLabel,
    isPttPressed,
    micWarning,
    speakingUserIds,
    setActiveTextChannel,
    setSettingsOpen
  } = useServerStore()

  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [showConnectBox, setShowConnectBox] = useState(true)
  const [creatingType, setCreatingType] = useState<ChannelType | null>(null)
  const [newChannelName, setNewChannelName] = useState('')

  const textChannels = channels.filter((c) => c.type === 'text')
  const voiceChannels = channels.filter((c) => c.type === 'voice')
  const currentVoiceChannel = voiceChannels.find((c) => c.id === activeVoiceChannelId) ?? null
  const isSelfSpeaking = Boolean(selfId && speakingUserIds[selfId])

  const copyText = async (label: string, value: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(label)
      window.setTimeout(() => setCopiedKey(null), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  const submitNewChannel = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!creatingType || !newChannelName.trim()) return
    sessionController.createChannel(newChannelName, creatingType)
    setNewChannelName('')
    setCreatingType(null)
  }

  return (
    <aside className="w-72 bg-discord-darker flex flex-col h-full border-r border-black/30 shrink-0">
      {/* Üst Sunucu Başlığı */}
      <div className="h-12 px-4 flex items-center justify-between border-b border-black/30 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          {isHost && (
            <span title="Sunucu bu cihazda çalışıyor (Host)">
              <Crown className="w-4 h-4 text-discord-yellow shrink-0" />
            </span>
          )}
          <h2 className="font-bold text-white text-sm truncate">{serverName}</h2>
        </div>

        <div className="flex items-center gap-1">
          {window.echocord && (
            <button
              type="button"
              onClick={() => void window.echocord.openTestWindow()}
              title="Yeni Test Penceresi Aç (2. Kullanıcı)"
              className="p-1.5 rounded hover:bg-discord-hover text-discord-muted hover:text-white transition"
            >
              <AppWindow className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void sessionController.disconnect(true)}
            title={isHost ? 'Sunucuyu Kapat ve Çık' : 'Sunucudan Ayrıl'}
            className="p-1.5 rounded hover:bg-discord-red/20 text-discord-muted hover:text-discord-red transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Davet Kodu ve IP:Port Bağlantı Kartı */}
      <div className="p-2.5 border-b border-black/20 bg-discord-darkest/50">
        <button
          type="button"
          onClick={() => setShowConnectBox((v) => !v)}
          className="w-full flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-discord-muted hover:text-white px-1"
        >
          <span>Davet & Bağlantı Bilgileri</span>
          {showConnectBox ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {showConnectBox && (
          <div className="mt-2 space-y-2">
            {/* P2P Davet Kodu */}
            {inviteCode && (
              <div className="bg-discord-darker rounded-lg p-2 border border-white/5">
                <div className="flex items-center justify-between text-[10px] text-discord-muted mb-1">
                  <span>Davet Kodu (İnternet P2P)</span>
                  {isHost && (
                    <span className="inline-flex items-center gap-1">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          p2pStatus === 'ready'
                            ? 'bg-discord-green'
                            : p2pStatus === 'connecting'
                              ? 'bg-discord-yellow animate-pulse'
                              : 'bg-discord-muted'
                        }`}
                      />
                      {p2pStatus === 'ready'
                        ? 'Aktif'
                        : p2pStatus === 'connecting'
                          ? 'Hazırlanıyor'
                          : 'Yerel Mod'}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <code className="text-xs font-bold text-indigo-300 tracking-wider">
                    {inviteCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyText('invite', inviteCode)}
                    className="px-2 py-1 rounded bg-discord-blurple/20 hover:bg-discord-blurple text-indigo-200 hover:text-white text-[11px] flex items-center gap-1 transition"
                  >
                    {copiedKey === 'invite' ? (
                      <>
                        <Check className="w-3 h-3" /> Kopyalandı
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Kopyala
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Doğrudan IP:Port Adresleri */}
            {hostEndpoints.length > 0 && (
              <div className="bg-discord-darker rounded-lg p-2 border border-white/5 space-y-1.5">
                <div className="text-[10px] text-discord-muted">Doğrudan IP:Port (LAN / VPN)</div>
                {hostEndpoints.slice(0, 3).map((ep) => (
                  <div
                    key={ep.address}
                    className="flex items-center justify-between gap-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] text-discord-muted truncate">{ep.label}</div>
                      <code className="text-emerald-300 font-mono text-[11px]">{ep.address}</code>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText(ep.address, ep.address)}
                      className="p-1.5 rounded bg-discord-dark hover:bg-discord-hover text-discord-muted hover:text-white shrink-0 transition"
                      title="Adresi Kopyala"
                    >
                      {copiedKey === ep.address ? (
                        <Check className="w-3 h-3 text-discord-green" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Kanal Listesi */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-5">
        {/* Yeni Kanal Ekleme Formu */}
        {creatingType && (
          <form
            onSubmit={submitNewChannel}
            className="p-2.5 rounded-lg bg-discord-darkest border border-discord-blurple/40 space-y-2"
          >
            <div className="text-xs font-semibold text-white">
              Yeni {creatingType === 'text' ? 'Metin Kanalı (#)' : 'Ses Kanalı (🔊)'}
            </div>
            <input
              type="text"
              autoFocus
              maxLength={24}
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
              placeholder={creatingType === 'text' ? 'örn: sohbet-2' : 'örn: Toplantı Odası'}
              className="w-full bg-discord-input text-white text-xs px-2.5 py-1.5 rounded outline-none focus:ring-1 focus:ring-discord-blurple"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCreatingType(null)
                  setNewChannelName('')
                }}
                className="px-2 py-1 text-[11px] text-discord-muted hover:text-white"
              >
                İptal
              </button>
              <button
                type="submit"
                className="px-2.5 py-1 text-[11px] rounded bg-discord-blurple text-white font-semibold"
              >
                Oluştur
              </button>
            </div>
          </form>
        )}

        {/* Metin Kanalları */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-discord-muted">
              Metin Kanalları
            </span>
            <button
              type="button"
              onClick={() => setCreatingType('text')}
              title="Metin Kanalı Ekle"
              className="text-discord-muted hover:text-white p-0.5"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-0.5">
            {textChannels.map((ch) => {
              const active = ch.id === activeTextChannelId
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveTextChannel(ch.id)}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm transition ${
                    active
                      ? 'bg-discord-active text-white font-medium'
                      : 'text-discord-muted hover:bg-discord-hover hover:text-discord-text'
                  }`}
                >
                  <Hash className="w-4 h-4 shrink-0 opacity-80" />
                  <span className="truncate">{ch.name}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Ses Kanalları */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-discord-muted">
              Ses Kanalları
            </span>
            <button
              type="button"
              onClick={() => setCreatingType('voice')}
              title="Ses Kanalı Ekle"
              className="text-discord-muted hover:text-white p-0.5"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1">
            {voiceChannels.map((ch) => {
              const isJoined = ch.id === activeVoiceChannelId
              const channelUsers = users.filter((u) => u.voiceChannelId === ch.id)

              return (
                <div key={ch.id}>
                  <button
                    type="button"
                    onClick={() => void sessionController.joinVoiceChannel(ch.id)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-sm transition ${
                      isJoined
                        ? 'bg-discord-green/15 text-emerald-300 font-medium'
                        : 'text-discord-muted hover:bg-discord-hover hover:text-discord-text'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Volume2
                        className={`w-4 h-4 shrink-0 ${isJoined ? 'text-discord-green' : 'opacity-80'}`}
                      />
                      <span className="truncate">{ch.name}</span>
                    </div>
                    {channelUsers.length > 0 && (
                      <span className="text-[11px] px-1.5 py-0.2 rounded-full bg-black/30 text-discord-muted">
                        {channelUsers.length}
                      </span>
                    )}
                  </button>

                  {/* Ses Kanalındaki Katılımcılar */}
                  {channelUsers.length > 0 && (
                    <div className="pl-7 pr-2 py-1 space-y-1">
                      {channelUsers.map((u) => {
                        const speaking = Boolean(speakingUserIds[u.id])
                        return (
                          <div
                            key={u.id}
                            className="flex items-center justify-between py-1 px-1.5 rounded hover:bg-discord-hover/60"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0 transition-shadow ${
                                  speaking
                                    ? 'ring-2 ring-discord-green shadow-[0_0_10px_#23a55a]'
                                    : ''
                                }`}
                                style={{ backgroundColor: u.avatarColor }}
                              >
                                {(u.nickname[0] || 'K').toUpperCase()}
                              </div>
                              <span
                                className={`text-xs truncate ${
                                  speaking ? 'text-white font-semibold' : 'text-discord-text'
                                }`}
                              >
                                {u.nickname}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {u.isMuted && <MicOff className="w-3.5 h-3.5 text-discord-red" />}
                              {u.isDeafened && (
                                <Headphones className="w-3.5 h-3.5 text-discord-red line-through" />
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Aktif Ses Bağlantısı Durum Çubuğu */}
      {currentVoiceChannel && (
        <div className="px-3 py-2.5 bg-[#232428] border-t border-black/40 space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-discord-green">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>Ses Bağlantısı Kuruldu</span>
              </div>
              <div className="text-[11px] text-discord-muted truncate">
                🔊 {currentVoiceChannel.name}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void sessionController.joinVoiceChannel(null)}
              title="Ses Kanalından Ayrıl"
              className="p-2 rounded-lg bg-discord-red/15 hover:bg-discord-red text-discord-red hover:text-white transition"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>

          {voiceMode === 'ptt' && (
            <div
              className={`text-[11px] px-2 py-1 rounded flex items-center justify-between transition ${
                isPttPressed
                  ? 'bg-discord-green/25 text-emerald-200 border border-discord-green/50'
                  : 'bg-discord-darkest text-discord-muted'
              }`}
            >
              <span>Bas-Konuş: [{pttKeyLabel}]</span>
              <span className="font-semibold">{isPttPressed ? 'İLETİLİYOR' : 'Beklemede'}</span>
            </div>
          )}

          {micWarning && (
            <div className="text-[10px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded px-2 py-1 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{micWarning}</span>
            </div>
          )}
        </div>
      )}

      {/* Alt Kullanıcı Kontrol Barı */}
      <div className="h-14 px-2.5 bg-[#232428] border-t border-black/30 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs shrink-0 transition-shadow ${
              isSelfSpeaking ? 'ring-2 ring-discord-green shadow-[0_0_10px_#23a55a]' : ''
            }`}
            style={{ backgroundColor: avatarColor }}
          >
            {(nickname[0] || 'K').toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">{nickname}</div>
            <div className="text-[10px] text-discord-muted truncate">
              {voiceMode === 'ptt' ? `PTT: ${pttKeyLabel}` : isHost ? 'Sunucu Kurucusu' : 'Çevrimiçi'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => sessionController.toggleMute()}
            title={isMuted ? 'Mikrofonu Aç' : 'Mikrofonu Kapat'}
            className={`p-2 rounded-md transition ${
              isMuted
                ? 'bg-discord-red/20 text-discord-red hover:bg-discord-red/30'
                : 'text-discord-muted hover:bg-discord-hover hover:text-white'
            }`}
          >
            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => sessionController.toggleDeafen()}
            title={isDeafened ? 'Kulaklık Sesini Aç' : 'Kulaklığı Sağırlaştır'}
            className={`p-2 rounded-md relative transition ${
              isDeafened
                ? 'bg-discord-red/20 text-discord-red hover:bg-discord-red/30'
                : 'text-discord-muted hover:bg-discord-hover hover:text-white'
            }`}
          >
            <Headphones className="w-4 h-4" />
            {isDeafened && (
              <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <span className="w-5 h-0.5 bg-discord-red rotate-45 rounded" />
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="Ses, Cihaz ve Bas-Konuş Ayarları"
            className="p-2 rounded-md text-discord-muted hover:bg-discord-hover hover:text-white transition"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  )
}
