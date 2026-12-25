import React, { useEffect, useRef, useState } from 'react'
import { Hash, SendHorizontal, Info } from 'lucide-react'
import { useServerStore } from '@renderer/store/useServerStore'
import { sessionController } from '@renderer/services/sessionController'

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return ''
  }
}

export const ChatArea: React.FC = () => {
  const { channels, activeTextChannelId, messagesByChannel } = useServerStore()
  const [draft, setDraft] = useState('')
  const bottomRef = useRef<HTMLDivElement | null>(null)

  const activeChannel =
    channels.find((c) => c.id === activeTextChannelId && c.type === 'text') ??
    channels.find((c) => c.type === 'text') ??
    null

  const messages = activeChannel ? (messagesByChannel[activeChannel.id] ?? []) : []

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, activeChannel?.id])

  const handleSend = (): void => {
    if (!activeChannel || !draft.trim()) return
    sessionController.sendChatMessage(activeChannel.id, draft)
    setDraft('')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  if (!activeChannel) {
    return (
      <main className="flex-1 flex items-center justify-center bg-discord-dark text-discord-muted text-sm">
        Görüntülenecek bir metin kanalı seçin.
      </main>
    )
  }

  return (
    <main className="flex-1 flex flex-col h-full bg-discord-dark min-w-0">
      {/* Üst Kanal Başlığı */}
      <header className="h-12 px-4 border-b border-black/30 flex items-center justify-between shrink-0 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <Hash className="w-5 h-5 text-discord-muted shrink-0" />
          <h3 className="font-bold text-white text-sm truncate">{activeChannel.name}</h3>
        </div>
        <span className="text-xs text-discord-muted hidden sm:inline">
          Gerçek zamanlı uçtan uca oda sohbeti
        </span>
      </header>

      {/* Mesaj Akışı */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 select-text">
        {/* Kanal Karşılama Başlığı */}
        <div className="pb-4 mb-2 border-b border-white/5">
          <div className="w-12 h-12 rounded-full bg-discord-active flex items-center justify-center mb-2">
            <Hash className="w-7 h-7 text-white" />
          </div>
          <h4 className="text-xl font-bold text-white">#{activeChannel.name} kanalına hoş geldiniz!</h4>
          <p className="text-xs text-discord-muted mt-1">
            Bu kanaldaki mesajlar doğrudan odayı kuran kişinin (Host) cihazı üzerinden tüm
            katılımcılara iletilir.
          </p>
        </div>

        {messages.map((msg) => {
          if (msg.isSystem) {
            return (
              <div
                key={msg.id}
                className="flex items-center gap-2.5 py-1.5 px-3 rounded-lg bg-discord-blurple/10 border border-discord-blurple/20 text-xs text-indigo-200"
              >
                <Info className="w-4 h-4 text-discord-blurple shrink-0" />
                <span className="flex-1">{msg.content}</span>
                <span className="text-[10px] text-discord-muted shrink-0">
                  {formatTime(msg.timestamp)}
                </span>
              </div>
            )
          }

          return (
            <div
              key={msg.id}
              className="group flex items-start gap-3 py-1 px-2 rounded-lg hover:bg-black/10 transition"
            >
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0 mt-0.5"
                style={{ backgroundColor: msg.senderColor }}
              >
                {(msg.senderName[0] || 'K').toUpperCase()}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="font-semibold text-sm text-white">{msg.senderName}</span>
                  <span className="text-[10px] text-discord-muted">
                    {formatTime(msg.timestamp)}
                  </span>
                </div>
                <p className="text-sm text-discord-text whitespace-pre-wrap break-words leading-relaxed">
                  {msg.content}
                </p>
              </div>
            </div>
          )
        })}

        <div ref={bottomRef} />
      </div>

      {/* Alt Mesaj Gönderme Kutusu */}
      <div className="px-4 pb-4 pt-1 shrink-0">
        <div className="bg-discord-input rounded-xl px-3.5 py-2 flex items-end gap-2 border border-white/5 focus-within:ring-1 focus-within:ring-discord-blurple">
          <textarea
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`#${activeChannel.name} kanalına mesaj gönder...`}
            className="flex-1 bg-transparent text-sm text-white placeholder-discord-muted resize-none outline-none max-h-32 py-1"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={!draft.trim()}
            title="Gönder (Enter)"
            className="p-2 rounded-lg bg-discord-blurple hover:bg-discord-blurpleHover disabled:opacity-40 text-white transition shrink-0"
          >
            <SendHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>
    </main>
  )
}
