import React, { useState } from 'react'
import { Crown, Volume2, VolumeX, RotateCcw, MicOff, Headphones } from 'lucide-react'
import { useServerStore } from '@renderer/store/useServerStore'
import { voiceEngine } from '@renderer/services/voiceEngine'

export const MemberList: React.FC = () => {
  const { users, selfId, channels, speakingUserIds, userVolumes, setUserVolume } = useServerStore()
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)

  const handleVolumeChange = (userId: string, volume: number): void => {
    setUserVolume(userId, volume)
    voiceEngine.refreshAllRemoteVolumes()
  }

  return (
    <aside className="w-64 bg-discord-darker border-l border-black/30 flex flex-col h-full shrink-0 hidden lg:flex">
      <div className="h-12 px-4 border-b border-black/30 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-discord-muted">
          Çevrimiçi — {users.length}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        <p className="px-2 pb-1 text-[11px] text-discord-muted">
          Ses seviyesini (%0 - %200) ayarlamak için bir kişinin üzerine tıklayın.
        </p>

        {users.map((u) => {
          const isSelf = u.id === selfId
          const speaking = Boolean(speakingUserIds[u.id])
          const voiceCh = u.voiceChannelId
            ? channels.find((c) => c.id === u.voiceChannelId)
            : null
          const currentVol = userVolumes[u.id] ?? 100
          const isExpanded = selectedUserId === u.id && !isSelf

          return (
            <div key={u.id} className="rounded-lg bg-discord-darkest/40 border border-white/5">
              <button
                type="button"
                onClick={() => {
                  if (!isSelf) {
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
                      <span className="text-xs font-semibold text-white truncate">
                        {u.nickname}
                      </span>
                      {isSelf && (
                        <span className="text-[10px] text-discord-muted">(Sen)</span>
                      )}
                      {u.isHost && (
                        <span title="Sunucu Kurucusu (Host)">
                          <Crown className="w-3.5 h-3.5 text-discord-yellow shrink-0" />
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-[10px] text-discord-muted">
                      <span>
                        {u.transport === 'host'
                          ? 'Host Cihaz'
                          : u.transport === 'p2p'
                            ? 'P2P Kod'
                            : 'IP:Port'}
                      </span>
                      {voiceCh && (
                        <span className="text-emerald-300 truncate">• 🔊 {voiceCh.name}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {!isSelf && currentVol !== 100 && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-discord-blurple/25 text-indigo-200 font-mono">
                      %{currentVol}
                    </span>
                  )}
                  {u.isMuted && <MicOff className="w-3.5 h-3.5 text-discord-red" />}
                  {u.isDeafened && <Headphones className="w-3.5 h-3.5 text-discord-red" />}
                </div>
              </button>

              {/* Kişi Bazlı Ses Kontrol Paneli (%0 - %200) */}
              {isExpanded && (
                <div className="px-3 pb-3 pt-1 border-t border-white/5 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-discord-muted flex items-center gap-1">
                      {currentVol === 0 ? (
                        <VolumeX className="w-3.5 h-3.5 text-discord-red" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-discord-green" />
                      )}
                      Kullanıcı Ses Seviyesi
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
              )}
            </div>
          )
        })}
      </div>
    </aside>
  )
}
