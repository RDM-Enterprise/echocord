import type {
  Channel,
  ChannelType,
  ChatMessage,
  ClientToHostMessage,
  HostEndpoint,
  HostToClientMessage,
  PeerUser
} from '@shared/protocol'

export interface HostCoordinatorOptions {
  serverName: string
  inviteCode: string
  wsPort: number | null
  hostEndpoints: HostEndpoint[]
  sendToClient: (connId: string, msg: HostToClientMessage) => void
  disconnectClient: (connId: string) => void
}

const MAX_MESSAGES_PER_CHANNEL = 200

export class HostCoordinator {
  private serverName: string
  private inviteCode: string
  private wsPort: number | null
  private hostEndpoints: HostEndpoint[]
  private sendToClient: (connId: string, msg: HostToClientMessage) => void
  private disconnectClient: (connId: string) => void

  private channels: Channel[] = [
    { id: 'text-genel', name: 'genel-sohbet', type: 'text' },
    { id: 'text-linkler', name: 'paylasim-ve-notlar', type: 'text' },
    { id: 'voice-lobi', name: 'Genel Ses', type: 'voice' },
    { id: 'voice-oyun', name: 'Oyun Odası', type: 'voice' }
  ]

  private usersByConn = new Map<string, PeerUser>()
  private connByUserId = new Map<string, string>()
  private messages: Record<string, ChatMessage[]> = {}

  constructor(options: HostCoordinatorOptions) {
    this.serverName = options.serverName
    this.inviteCode = options.inviteCode
    this.wsPort = options.wsPort
    this.hostEndpoints = options.hostEndpoints
    this.sendToClient = options.sendToClient
    this.disconnectClient = options.disconnectClient

    const welcomeMsg: ChatMessage = {
      id: `sys-${Date.now()}`,
      channelId: 'text-genel',
      senderId: 'system',
      senderName: 'Sistem',
      senderColor: '#5865f2',
      content: `"${this.serverName}" sunucusu bu cihazda başlatıldı! Arkadaşlarınızı Davet Kodu (${this.inviteCode}) veya doğrudan IP:Port adresinizle davet edebilirsiniz.`,
      timestamp: Date.now(),
      isSystem: true
    }
    this.messages['text-genel'] = [welcomeMsg]
    this.messages['text-linkler'] = []
  }

  public handleClientMessage(connId: string, msg: ClientToHostMessage): void {
    switch (msg.type) {
      case 'PING': {
        this.sendToClient(connId, { type: 'PONG' })
        break
      }

      case 'JOIN_REQUEST': {
        const isHostSelf = connId === 'host-self'
        const userId = isHostSelf ? 'user-host' : `user-${crypto.randomUUID().slice(0, 8)}`
        const cleanName = (msg.nickname || 'Misafir').trim().slice(0, 28)

        const newUser: PeerUser = {
          id: userId,
          nickname: cleanName,
          avatarColor: msg.avatarColor || '#5865f2',
          isHost: isHostSelf,
          role: isHostSelf ? 'admin' : 'user',
          transport: msg.transport,
          voiceChannelId: null,
          isMuted: false,
          isDeafened: false,
          isServerMuted: false
        }

        this.usersByConn.set(connId, newUser)
        this.connByUserId.set(userId, connId)

        this.sendToClient(connId, {
          type: 'WELCOME_SNAPSHOT',
          selfId: userId,
          serverName: this.serverName,
          inviteCode: this.inviteCode,
          wsPort: this.wsPort,
          hostEndpoints: this.hostEndpoints,
          channels: [...this.channels],
          users: this.getAllUsers(),
          messages: this.cloneMessages()
        })

        this.broadcast({
          type: 'SERVER_USERS_UPDATED',
          users: this.getAllUsers()
        })

        if (!isHostSelf) {
          const viaLabel = msg.transport === 'p2p' ? 'Davet Kodu (P2P)' : 'Doğrudan IP:Port'
          this.broadcastSystemMessage(
            'text-genel',
            `${cleanName} sunucuya katıldı (${viaLabel}).`
          )
        }
        break
      }

      case 'CHAT_SEND': {
        const sender = this.usersByConn.get(connId)
        if (!sender) return
        const text = msg.content.trim().slice(0, 2000)
        if (!text) return
        const channel = this.channels.find((c) => c.id === msg.channelId && c.type === 'text')
        if (!channel) return

        const chatMsg: ChatMessage = {
          id: `msg-${crypto.randomUUID()}`,
          channelId: channel.id,
          senderId: sender.id,
          senderName: sender.nickname,
          senderColor: sender.avatarColor,
          content: text,
          timestamp: Date.now()
        }

        this.storeAndBroadcastMessage(chatMsg)
        break
      }

      case 'CHANNEL_CREATE': {
        const sender = this.usersByConn.get(connId)
        if (!sender || sender.role !== 'admin') return
        const clean = this.sanitizeChannelName(msg.name, msg.channelType)
        if (!clean) return

        const newChannel: Channel = {
          id: `${msg.channelType}-${crypto.randomUUID().slice(0, 6)}`,
          name: clean,
          type: msg.channelType
        }

        this.channels.push(newChannel)
        if (newChannel.type === 'text') {
          this.messages[newChannel.id] = []
        }

        this.broadcast({
          type: 'CHANNELS_UPDATED',
          channels: [...this.channels]
        })

        this.broadcastSystemMessage(
          'text-genel',
          `${sender.nickname} yeni bir ${msg.channelType === 'voice' ? 'ses' : 'metin'} kanalı oluşturdu: ${msg.channelType === 'voice' ? '🔊 ' : '#'}${newChannel.name}`
        )
        break
      }

      case 'VOICE_JOIN': {
        const sender = this.usersByConn.get(connId)
        if (!sender) return

        if (msg.channelId !== null) {
          const exists = this.channels.some((c) => c.id === msg.channelId && c.type === 'voice')
          if (!exists) return
        }

        sender.voiceChannelId = msg.channelId
        this.broadcast({
          type: 'SERVER_USERS_UPDATED',
          users: this.getAllUsers()
        })
        break
      }

      case 'VOICE_STATE': {
        const sender = this.usersByConn.get(connId)
        if (!sender) return
        sender.isMuted = Boolean(msg.isMuted)
        sender.isDeafened = Boolean(msg.isDeafened)
        this.broadcast({
          type: 'SERVER_USERS_UPDATED',
          users: this.getAllUsers()
        })
        break
      }

      case 'RTC_SIGNAL': {
        const sender = this.usersByConn.get(connId)
        if (!sender) return
        const targetConnId = this.connByUserId.get(msg.targetUserId)
        if (!targetConnId) return

        this.sendToClient(targetConnId, {
          type: 'RTC_SIGNAL_FORWARD',
          fromUserId: sender.id,
          signal: msg.signal
        })
        break
      }

      case 'MOD_SET_ROLE': {
        const actor = this.usersByConn.get(connId)
        if (!actor || actor.role !== 'admin') return
        const targetConnId = this.connByUserId.get(msg.targetUserId)
        if (!targetConnId) return
        const target = this.usersByConn.get(targetConnId)
        if (!target || target.isHost) return

        // Başka bir adminin yetkisini yalnızca Sunucu Kurucusu (Host) geri alabilir
        if (target.role === 'admin' && msg.role === 'user' && !actor.isHost) return
        if (target.role === msg.role) return

        target.role = msg.role
        this.broadcast({
          type: 'SERVER_USERS_UPDATED',
          users: this.getAllUsers()
        })

        const roleLabel = msg.role === 'admin' ? 'Admin' : 'Kullanıcı'
        this.broadcastSystemMessage(
          'text-genel',
          `${actor.nickname}, ${target.nickname} kullanıcısının yetkisini "${roleLabel}" olarak güncelledi.`
        )
        break
      }

      case 'MOD_SERVER_MUTE': {
        const actor = this.usersByConn.get(connId)
        if (!actor || actor.role !== 'admin') return
        const targetConnId = this.connByUserId.get(msg.targetUserId)
        if (!targetConnId) return
        const target = this.usersByConn.get(targetConnId)
        if (!target || target.isHost) return

        const nextMuted = Boolean(msg.muted)
        if (target.isServerMuted === nextMuted) return
        target.isServerMuted = nextMuted

        this.sendToClient(targetConnId, {
          type: 'SERVER_MUTE_CHANGED',
          isServerMuted: nextMuted,
          byAdminName: actor.nickname
        })

        this.broadcast({
          type: 'SERVER_USERS_UPDATED',
          users: this.getAllUsers()
        })

        this.broadcastSystemMessage(
          'text-genel',
          nextMuted
            ? `${target.nickname}, ${actor.nickname} tarafından sunucuda susturuldu.`
            : `${target.nickname} kullanıcısının sunucu susturması ${actor.nickname} tarafından kaldırıldı.`
        )
        break
      }

      case 'MOD_MOVE_VOICE': {
        const actor = this.usersByConn.get(connId)
        if (!actor || actor.role !== 'admin') return
        const targetConnId = this.connByUserId.get(msg.targetUserId)
        if (!targetConnId) return
        const target = this.usersByConn.get(targetConnId)
        if (!target) return

        let targetChannelName: string | null = null
        if (msg.channelId !== null) {
          const ch = this.channels.find((c) => c.id === msg.channelId && c.type === 'voice')
          if (!ch) return
          targetChannelName = ch.name
        }

        if (target.voiceChannelId === msg.channelId) return
        target.voiceChannelId = msg.channelId

        this.sendToClient(targetConnId, {
          type: 'FORCE_VOICE_MOVE',
          channelId: msg.channelId,
          channelName: targetChannelName,
          byAdminName: actor.nickname
        })

        this.broadcast({
          type: 'SERVER_USERS_UPDATED',
          users: this.getAllUsers()
        })

        this.broadcastSystemMessage(
          'text-genel',
          targetChannelName
            ? `${actor.nickname}, ${target.nickname} kullanıcısını 🔊 ${targetChannelName} kanalına taşıdı.`
            : `${actor.nickname}, ${target.nickname} kullanıcısını ses kanalından çıkardı.`
        )
        break
      }

      case 'MOD_KICK_USER': {
        const actor = this.usersByConn.get(connId)
        if (!actor || actor.role !== 'admin') return
        const targetConnId = this.connByUserId.get(msg.targetUserId)
        if (!targetConnId) return
        const target = this.usersByConn.get(targetConnId)
        if (!target || target.isHost || target.id === actor.id) return
        if (target.role === 'admin' && !actor.isHost) return

        const reason =
          msg.reason?.trim() || `${actor.nickname} tarafından sunucudan çıkarıldınız.`

        this.usersByConn.delete(targetConnId)
        this.connByUserId.delete(target.id)

        this.sendToClient(targetConnId, {
          type: 'KICKED_FROM_SERVER',
          reason
        })
        this.disconnectClient(targetConnId)

        this.broadcast({
          type: 'SERVER_USERS_UPDATED',
          users: this.getAllUsers()
        })

        this.broadcastSystemMessage(
          'text-genel',
          `${target.nickname}, ${actor.nickname} tarafından sunucudan atıldı.`
        )
        break
      }
    }
  }

  public handleClientDisconnect(connId: string): void {
    const user = this.usersByConn.get(connId)
    if (!user) return
    this.usersByConn.delete(connId)
    this.connByUserId.delete(user.id)

    this.broadcast({
      type: 'SERVER_USERS_UPDATED',
      users: this.getAllUsers()
    })

    if (!user.isHost) {
      this.broadcastSystemMessage('text-genel', `${user.nickname} sunucudan ayrıldı.`)
    }
  }

  public broadcastServerClosed(): void {
    this.broadcast({
      type: 'SERVER_CLOSED',
      reason: 'Aramayı başlatan kişi (Host) sunucuyu kapattı.'
    })
    this.usersByConn.clear()
    this.connByUserId.clear()
  }

  private sanitizeChannelName(name: string, type: ChannelType): string {
    const trimmed = name.trim().slice(0, 26)
    if (!trimmed) return ''
    if (type === 'text') {
      return trimmed.toLowerCase().replace(/\s+/g, '-')
    }
    return trimmed
  }

  private storeAndBroadcastMessage(msg: ChatMessage): void {
    if (!this.messages[msg.channelId]) {
      this.messages[msg.channelId] = []
    }
    this.messages[msg.channelId].push(msg)
    if (this.messages[msg.channelId].length > MAX_MESSAGES_PER_CHANNEL) {
      this.messages[msg.channelId] = this.messages[msg.channelId].slice(-MAX_MESSAGES_PER_CHANNEL)
    }
    this.broadcast({
      type: 'CHAT_BROADCAST',
      message: msg
    })
  }

  private broadcastSystemMessage(channelId: string, content: string): void {
    const sysMsg: ChatMessage = {
      id: `sys-${crypto.randomUUID()}`,
      channelId,
      senderId: 'system',
      senderName: 'Sistem',
      senderColor: '#5865f2',
      content,
      timestamp: Date.now(),
      isSystem: true
    }
    this.storeAndBroadcastMessage(sysMsg)
  }

  private broadcast(msg: HostToClientMessage): void {
    for (const connId of this.usersByConn.keys()) {
      this.sendToClient(connId, msg)
    }
  }

  private getAllUsers(): PeerUser[] {
    return Array.from(this.usersByConn.values())
  }

  private cloneMessages(): Record<string, ChatMessage[]> {
    const copy: Record<string, ChatMessage[]> = {}
    for (const [chId, list] of Object.entries(this.messages)) {
      copy[chId] = [...list]
    }
    return copy
  }
}
