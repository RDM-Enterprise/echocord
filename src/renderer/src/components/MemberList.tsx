import React, { useState } from 'react'
import {
  Crown,
  ShieldCheck,
  Volume2,
  VolumeX,
  RotateCcw,
  MicOff,
  Mic,
  Headphones,
  UserMinus,
  ArrowRightLeft,
  UserPlus,
  PhoneOff,
  ShieldAlert
} from 'lucide-react'
import type { PeerUser } from '@shared/protocol'
import { useServerStore } from '@renderer/store/useServerStore'
import { voiceEngine } from '@renderer/services/voiceEngine'
import { sessionController } from '@renderer/services/sessionController'

export const MemberList: React.FC = () => {
  const {
    users,
    selfId,
    channels,
    activeVoiceChannelId,
    speakingUserIds,
    userVolumes,
    setUserVolume
  } = useServerStore()

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)

  const selfUser = users.find((u) => u.id === selfId) ?? null
  const isSelfAdmin = selfUser?.role === 'admin'
  const isSelfHost = Boolean(selfUser?.isHost)
  const voiceChannels = channels.filter((c) => c.type === 'voice')

  const admins = users.filter((u) => u.role === 'admin')
  const regularUsers = users.filter((u) => u.role !== 'admin')

  const handleVolumeChange = (userId: string, volume: number): void => {
    setUserVolume(userId, volume)
    voiceEngine.refreshAllRemoteVolumes()
  }

  const renderUserCard = (u: PeerUser): React.ReactNode => {
    const isSelf = u.id === selfId
    const speaking = Boolean(speakingUserIds[u.id])
    const voiceCh = u.voiceChannelId ? channels.find((c) => c.id === u.voiceChannelId) : null
    const currentVol = userVolumes[u.id] ?? 100
    const isExpanded = selectedUserId === u.id && !isSelf

    const canModerateTarget =
      isSelfAdmin && !isSelf && !u.isHost && (isSelfHost || u.role !== 'admin')
    const canMoveVoiceTarget = isSelfAdmin && !isSelf
    const canPullToMe =
      canMoveVoiceTarget &&
      Boolean(activeVoiceChannelId) &&
      u.voiceChannelId !== activeVoiceChannelId

    return (
      <div key={u.id} className="rounded-lg bg-discord-darkest/40 border border-white/5">
        <button
          type="button"
          onClick={() => {
            if (!isSelf) {
              setSelectedUserId(isExpanded ? null : u.id)
            }
          }}
          onContextMenu={(e) => {
            if (!isSelf) {
              e.preventDefault()
              setSelectedUserId(isExpanded ? null : u.id)
            }
          }}
          className={`w-full flex items-center justify-between p-2 rounded-lg text-left transition ${
            isSelf ? 'cursor-default' : 'hover:bg-discord-hover cursor-pointer'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs shrink-0 transition-shadow ${
                speaking ? 'ring-2 ring-discord-green shadow-[0_0_10px_#23a55a]' : ''
              }`}
              style={{ backgroundColor: u.avatarColor }}
            >
              {(u.nickname[0] || 'K').toUpperCase()}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-white truncate">{u.nickname}</span>
                {isSelf && <span className="text-[10px] text-discord-muted">(Sen)</span>}
                {u.isHost ? (
                  <span title="Sunucu Kurucusu (Host Admin)">
                    <Crown className="w-3.5 h-3.5 text-discord-yellow shrink-0" />
                  </span>
                ) : u.role === 'admin' ? (
                  <span title="Sunucu Admini">
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5 text-[10px] text-discord-muted">
                <span>{u.role === 'admin' ? 'Admin' : 'Kullanıcı'}</span>
                {voiceCh && (
                  <span className="text-emerald-300 truncate">• 🔊 {voiceCh.name}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {u.isServerMuted && (
              <span
                title="Admin tarafından sunucuda susturuldu"
                className="px-1.5 py-0.5 rounded bg-discord-red/25 text-red-300 text-[9px] font-bold uppercase"
              >
                Susturuldu
              </span>
            )}
            {!isSelf && currentVol !== 100 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-discord-blurple/25 text-indigo-200 font-mono">
                %{currentVol}
              </span>
            )}
            {(u.isMuted || u.isServerMuted) && (
              <MicOff className="w-3.5 h-3.5 text-discord-red" />
            )}
            {u.isDeafened && <Headphones className="w-3.5 h-3.5 text-discord-red" />}
          </div>
        </button>

        {/* Açılır Kullanıcı Kontrol & Admin Moderasyon Paneli */}
        {isExpanded && (
          <div className="px-3 pb-3 pt-2 border-t border-white/5 space-y-3">
            {/* 1. Kişi Bazlı Ses Kontrolü (%0 - %200) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-discord-muted flex items-center gap-1">
                  {currentVol === 0 ? (
                    <VolumeX className="w-3.5 h-3.5 text-discord-red" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-discord-green" />
                  )}
                  Kişi Ses Seviyesi
                </span>
                <span className="font-mono font-bold text-white">%{currentVol}</span>
              </div>

              <input
                type="range"
                min={0}
                max={200}
                step={5}
                value={currentVol}
                onChange={(e) => handleVolumeChange(u.id, Number(e.target.value))}
                className="w-full accent-discord-blurple cursor-pointer"
              />

              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => handleVolumeChange(u.id, 0)}
                  className="flex-1 py-1 rounded bg-discord-dark hover:bg-discord-hover text-[10px] text-discord-muted hover:text-white transition"
                >
                  Sessiz (%0)
                </button>
                <button
                  type="button"
                  onClick={() => handleVolumeChange(u.id, 100)}
                  className="flex-1 py-1 rounded bg-discord-dark hover:bg-discord-hover text-[10px] text-discord-muted hover:text-white flex items-center justify-center gap-1 transition"
                >
                  <RotateCcw className="w-3 h-3" /> %100
                </button>
                <button
                  type="button"
                  onClick={() => handleVolumeChange(u.id, 200)}
                  className="flex-1 py-1 rounded bg-discord-dark hover:bg-discord-hover text-[10px] text-discord-muted hover:text-white transition"
                >
                  Boost (%200)
                </button>
              </div>
            </div>

            {/* 2. Admin Moderasyon Araçları (Yalnızca Adminlere Görünür) */}
            {isSelfAdmin && (
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  Admin Moderasyon
                </div>

                {/* Yanıma Çek + Ses Kanalından Çıkar */}
                {canMoveVoiceTarget && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={!canPullToMe}
                      onClick={() => sessionController.pullUserToMyVoiceChannel(u.id)}
                      title={
                        !activeVoiceChannelId
                          ? 'Önce kendiniz bir ses kanalına girin'
                          : 'Kullanıcıyı bulunduğunuz ses kanalına çeker'
                      }
                      className="py-1.5 px-2 rounded bg-discord-blurple/25 hover:bg-discord-blurple disabled:opacity-35 text-indigo-100 hover:text-white text-[11px] font-medium flex items-center justify-center gap-1 transition"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Yanıma Çek
                    </button>

                    <button
                      type="button"
                      disabled={!u.voiceChannelId}
                      onClick={() => sessionController.moveUserToVoiceChannel(u.id, null)}
                      title="Kullanıcıyı aktif ses kanalından çıkarır"
                      className="py-1.5 px-2 rounded bg-discord-dark hover:bg-discord-hover disabled:opacity-35 text-discord-text hover:text-white text-[11px] font-medium flex items-center justify-center gap-1 transition"
                    >
                      <PhoneOff className="w-3.5 h-3.5 text-amber-400" />
                      Sesten Çıkar
                    </button>
                  </div>
                )}

                {/* İki Ses Kanalı Arasında Taşıma Seçici */}
                {canMoveVoiceTarget && voiceChannels.length > 0 && (
                  <div className="space-y-1">
                    <label className="text-[10px] text-discord-muted flex items-center gap-1">
                      <ArrowRightLeft className="w-3 h-3" />
                      Ses Kanalına Taşı (2 Kanal Arası)
                    </label>
                    <select
                      value={u.voiceChannelId ?? ''}
                      onChange={(e) => {
                        const val = e.target.value
                        sessionController.moveUserToVoiceChannel(u.id, val ? val : null)
                      }}
                      className="w-full bg-discord-input text-white text-[11px] px-2.5 py-1.5 rounded outline-none focus:ring-1 focus:ring-discord-blurple"
                    >
                      <option value="">— Ses Kanalında Değil —</option>
                      {voiceChannels.map((vc) => (
                        <option key={vc.id} value={vc.id}>
                          🔊 {vc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Sunucuda Sustur + Yetki Değiştir + Sunucudan At */}
                {canModerateTarget && (
                  <div className="space-y-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => sessionController.setServerMute(u.id, !u.isServerMuted)}
                      className={`w-full py-1.5 px-2.5 rounded text-[11px] font-semibold flex items-center justify-center gap-1.5 transition ${
                        u.isServerMuted
                          ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/30'
                          : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/30'
                      }`}
                    >
                      {u.isServerMuted ? (
                        <>
                          <Mic className="w-3.5 h-3.5" />
                          Sunucu Susturmasını Kaldır
                        </>
                      ) : (
                        <>
                          <MicOff className="w-3.5 h-3.5" />
                          Sunucuda Sustur
                        </>
                      )}
                    </button>

                    <div className="grid grid-cols-2 gap-1.5">
                      {u.role === 'user' ? (
                        <button
                          type="button"
                          onClick={() => sessionController.setUserRole(u.id, 'admin')}
                          className="py-1.5 px-2 rounded bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-200 text-[11px] font-medium flex items-center justify-center gap-1 border border-indigo-500/30 transition"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Admin Yap
                        </button>
                      ) : isSelfHost ? (
                        <button
                          type="button"
                          onClick={() => sessionController.setUserRole(u.id, 'user')}
                          className="py-1.5 px-2 rounded bg-discord-dark hover:bg-discord-hover text-discord-muted hover:text-white text-[11px] font-medium flex items-center justify-center gap-1 border border-white/10 transition"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Kullanıcı Yap
                        </button>
                      ) : (
                        <div />
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          sessionController.kickUser(u.id)
                          setSelectedUserId(null)
                        }}
                        className="py-1.5 px-2 rounded bg-discord-red/20 hover:bg-discord-red text-red-200 hover:text-white text-[11px] font-semibold flex items-center justify-center gap-1 border border-discord-red/30 transition"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        Sunucudan At
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <aside className="w-64 bg-discord-darker border-l border-black/30 flex flex-col h-full shrink-0 hidden md:flex">
      <div className="h-12 px-4 border-b border-black/30 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-discord-muted">
          Çevrimiçi — {users.length}
        </span>
        {isSelfAdmin && (
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-discord-blurple/25 text-indigo-200 font-semibold">
            Admin Yetkisi
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
        <p className="px-1.5 text-[11px] text-discord-muted">
          {isSelfAdmin
            ? 'Ses ayarı, susturma, kanala taşıma, çekme veya atma için kişinin üzerine tıklayın.'
            : 'Ses seviyesini (%0 - %200) ayarlamak için bir kişinin üzerine tıklayın.'}
        </p>

        {/* Admin Grubu */}
        {admins.length > 0 && (
          <div className="space-y-1.5">
            <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-indigo-300">
              Admin — {admins.length}
            </div>
            {admins.map((u) => renderUserCard(u))}
          </div>
        )}

        {/* Kullanıcı Grubu */}
        {regularUsers.length > 0 && (
          <div className="space-y-1.5">
            <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-discord-muted">
              Kullanıcı — {regularUsers.length}
            </div>
            {regularUsers.map((u) => renderUserCard(u))}
          </div>
        )}
      </div>
    </aside>
  )
}
