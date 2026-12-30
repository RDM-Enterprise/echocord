import Peer, { DataConnection } from 'peerjs'
import {
  ChannelType,
  ClientToHostMessage,
  DEFAULT_WS_PORT,
  generateInviteCode,
  HostToClientMessage,
  inviteCodeToPeerId,
  isDirectAddressInput,
  normalizeInviteCode,
  toWebSocketUrl,
  UserRole
} from '@shared/protocol'
import { useServerStore } from '@renderer/store/useServerStore'
import { HostCoordinator } from './hostCoordinator'
import { RTC_ICE_SERVERS, voiceEngine } from './voiceEngine'

class SessionController {
  private coordinator: HostCoordinator | null = null

  // Host modunda P2P istemci bağlantıları
  private hostPeer: Peer | null = null
  private hostP2pClients = new Map<string, DataConnection>()
  private wsUnsubscribers: Array<() => void> = []

  // İstemci (Join) modunda aktif taşıma kanalı
  private clientWs: WebSocket | null = null
  private clientPeer: Peer | null = null
  private clientP2pConn: DataConnection | null = null

  constructor() {
    voiceEngine.initGlobalPushToTalkListeners()
    voiceEngine.setSignalSender((targetUserId, signal) => {
      this.sendToHost({
        type: 'RTC_SIGNAL',
        targetUserId,
        signal
      })
    })

    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        void this.disconnect(false)
      })
    }
  }

  /**
   * Aramayı başlatan kişinin (Host) cihazında hem yerel IP:Port WebSocket sunucusunu
   * hem de port açmadan internet üzerinden erişilen P2P Davet Kodu dinleyicisini başlatır.
   */
  public async startHosting(serverName: string, preferredPort = DEFAULT_WS_PORT): Promise<void> {
    await this.disconnect(false)

    const store = useServerStore.getState()
    store.setConnectionState('connecting', null)
    store.setP2pStatus('connecting')

    const cleanServerName = serverName.trim() || `${store.nickname} Sunucusu`
    const inviteCode = generateInviteCode()

    // 1. Electron ana sürecinde yerel IP:Port WebSocket sunucusunu başlat
    let wsPort: number | null = null
    let hostEndpoints = [] as Awaited<ReturnType<typeof window.echocord.startHostWs>> extends infer R
      ? R extends { ok: true; endpoints: infer E }
        ? E
        : never
      : never

    if (window.echocord) {
      const wsResult = await window.echocord.startHostWs(preferredPort)
      if (wsResult.ok) {
        wsPort = wsResult.port
        hostEndpoints = wsResult.endpoints
      } else {
        store.setStatusNotice(`Yerel IP:Port sunucusu uyarısı: ${wsResult.error}`)
      }
    }

    // 2. HostCoordinator yetkili sunucu motorunu ayağa kaldır
    this.coordinator = new HostCoordinator({
      serverName: cleanServerName,
      inviteCode,
      wsPort,
      hostEndpoints,
      sendToClient: (connId, msg) => {
        if (connId === 'host-self') {
          this.handleHostMessage(msg, true)
          return
        }
        const raw = JSON.stringify(msg)
        if (connId.startsWith('ws-')) {
          void window.echocord?.sendToWsClient(connId, raw)
        } else if (connId.startsWith('p2p-')) {
          const p2pConn = this.hostP2pClients.get(connId)
          if (p2pConn && p2pConn.open) {
            p2pConn.send(raw)
          }
        }
      },
      disconnectClient: (connId) => {
        window.setTimeout(() => {
          if (connId.startsWith('ws-')) {
            void window.echocord?.disconnectWsClient(connId)
          } else if (connId.startsWith('p2p-')) {
            const p2pConn = this.hostP2pClients.get(connId)
            this.hostP2pClients.delete(connId)
            try {
              p2pConn?.close()
            } catch {
              // ignore
            }
          }
        }, 150)
      }
    })

    // 3. Yerel IP:Port istemci olaylarını HostCoordinator'a bağla
    if (window.echocord) {
      this.wsUnsubscribers.push(
        window.echocord.onWsClientMessage(({ connId, rawJson }) => {
          try {
            const parsed = JSON.parse(rawJson) as ClientToHostMessage
            this.coordinator?.handleClientMessage(connId, parsed)
          } catch {
            // hatalı paket yoksay
          }
        }),
        window.echocord.onWsClientDisconnected(({ connId }) => {
          this.coordinator?.handleClientDisconnect(connId)
        })
      )
    }

    // 4. Port açmadan internet bağlantısı için P2P Davet Kodu dinleyicisini başlat
    this.startHostP2pListener(inviteCode)

    // 5. Host'un kendisini sunucuya ilk kullanıcı olarak dahil et
    this.coordinator.handleClientMessage('host-self', {
      type: 'JOIN_REQUEST',
      nickname: store.nickname,
      avatarColor: store.avatarColor,
      transport: 'host'
    })
  }

  /**
   * Davet Kodu (EC-XXXX-XXXX) veya Doğrudan IP:Port (192.168.1.x:9753 / 127.0.0.1:9753)
   * kullanarak karşı tarafın cihazındaki sunucuya bağlanır.
   */
  public async joinServer(targetInput: string): Promise<void> {
    const trimmed = targetInput.trim()
    if (!trimmed) {
      useServerStore.getState().setConnectionState('error', 'Lütfen bir Davet Kodu veya IP:Port girin.')
      return
    }

    await this.disconnect(false)
    useServerStore.getState().setConnectionState('connecting', null)

    if (isDirectAddressInput(trimmed)) {
      await this.joinViaWebSocket(toWebSocketUrl(trimmed))
    } else {
      await this.joinViaInviteCode(normalizeInviteCode(trimmed))
    }
  }

  public sendChatMessage(channelId: string, content: string): void {
    if (!content.trim()) return
    this.sendToHost({
      type: 'CHAT_SEND',
      channelId,
      content
    })
  }

  public createChannel(name: string, channelType: ChannelType): void {
    if (!name.trim()) return
    this.sendToHost({
      type: 'CHANNEL_CREATE',
      name,
      channelType
    })
  }

  public async joinVoiceChannel(channelId: string | null): Promise<void> {
    const store = useServerStore.getState()
    if (store.activeVoiceChannelId === channelId) return

    if (channelId === null) {
      voiceEngine.leaveVoiceSession()
      store.setActiveVoiceChannelId(null)
      this.sendToHost({ type: 'VOICE_JOIN', channelId: null })
      return
    }

    store.setActiveVoiceChannelId(channelId)
    await voiceEngine.joinVoiceSession()
    this.sendToHost({ type: 'VOICE_JOIN', channelId })
    voiceEngine.syncChannelPeers(useServerStore.getState().users)
  }

  public toggleMute(): void {
    const store = useServerStore.getState()
    const nextMuted = !store.isMuted
    store.setLocalAudioFlags({ isMuted: nextMuted })
    voiceEngine.applyTrackGate()
    this.sendToHost({
      type: 'VOICE_STATE',
      isMuted: nextMuted,
      isDeafened: store.isDeafened
    })
  }

  public setUserRole(targetUserId: string, role: UserRole): void {
    this.sendToHost({
      type: 'MOD_SET_ROLE',
      targetUserId,
      role
    })
  }

  public setServerMute(targetUserId: string, muted: boolean): void {
    this.sendToHost({
      type: 'MOD_SERVER_MUTE',
      targetUserId,
      muted
    })
  }

  public moveUserToVoiceChannel(targetUserId: string, channelId: string | null): void {
    this.sendToHost({
      type: 'MOD_MOVE_VOICE',
      targetUserId,
      channelId
    })
  }

  public pullUserToMyVoiceChannel(targetUserId: string): void {
    const myChannelId = useServerStore.getState().activeVoiceChannelId
    if (!myChannelId) return
    this.moveUserToVoiceChannel(targetUserId, myChannelId)
  }

  public kickUser(targetUserId: string, reason?: string): void {
    this.sendToHost({
      type: 'MOD_KICK_USER',
      targetUserId,
      reason
    })
  }

  public toggleDeafen(): void {
    const store = useServerStore.getState()
    const nextDeafened = !store.isDeafened
    const nextMuted = nextDeafened ? true : store.isMuted
    store.setLocalAudioFlags({ isDeafened: nextDeafened, isMuted: nextMuted })
    voiceEngine.applyTrackGate()
    this.sendToHost({
      type: 'VOICE_STATE',
      isMuted: nextMuted,
      isDeafened: nextDeafened
    })
  }

  public async disconnect(resetUi = true, reason: string | null = null): Promise<void> {
    voiceEngine.leaveVoiceSession()

    for (const unsub of this.wsUnsubscribers) {
      unsub()
    }
    this.wsUnsubscribers = []

    if (this.coordinator) {
      this.coordinator.broadcastServerClosed()
      this.coordinator = null
    }

    for (const conn of this.hostP2pClients.values()) {
      try {
        conn.close()
      } catch {
        // ignore
      }
    }
    this.hostP2pClients.clear()

    if (this.hostPeer) {
      try {
        this.hostPeer.destroy()
      } catch {
        // ignore
      }
      this.hostPeer = null
    }

    if (window.echocord) {
      await window.echocord.stopHostWs().catch(() => undefined)
    }

    if (this.clientWs) {
      try {
        this.clientWs.onclose = null
        this.clientWs.close()
      } catch {
        // ignore
      }
      this.clientWs = null
    }

    if (this.clientP2pConn) {
      try {
        this.clientP2pConn.close()
      } catch {
        // ignore
      }
      this.clientP2pConn = null
    }

    if (this.clientPeer) {
      try {
        this.clientPeer.destroy()
      } catch {
        // ignore
      }
      this.clientPeer = null
    }

    if (resetUi) {
      useServerStore.getState().resetSession(reason)
    }
  }

  private sendToHost(msg: ClientToHostMessage): void {
    const state = useServerStore.getState()
    if (state.isHost && this.coordinator) {
      this.coordinator.handleClientMessage('host-self', msg)
      return
    }

    const raw = JSON.stringify(msg)
    if (this.clientWs && this.clientWs.readyState === WebSocket.OPEN) {
      this.clientWs.send(raw)
    } else if (this.clientP2pConn && this.clientP2pConn.open) {
      this.clientP2pConn.send(raw)
    }
  }

  private handleHostMessage(msg: HostToClientMessage, isHostSelf: boolean): void {
    const store = useServerStore.getState()

    switch (msg.type) {
      case 'WELCOME_SNAPSHOT': {
        store.applyWelcomeSnapshot({
          isHost: isHostSelf,
          selfId: msg.selfId,
          serverName: msg.serverName,
          inviteCode: msg.inviteCode,
          wsPort: msg.wsPort,
          hostEndpoints: msg.hostEndpoints,
          channels: msg.channels,
          users: msg.users,
          messages: msg.messages
        })
        break
      }

      case 'SERVER_USERS_UPDATED': {
        store.setUsers(msg.users)
        voiceEngine.applyTrackGate()
        if (useServerStore.getState().activeVoiceChannelId) {
          voiceEngine.syncChannelPeers(msg.users)
        }
        break
      }

      case 'FORCE_VOICE_MOVE': {
        void this.applyForcedVoiceMove(msg.channelId, msg.channelName, msg.byAdminName)
        break
      }

      case 'SERVER_MUTE_CHANGED': {
        store.setLocalAudioFlags({ isServerMuted: msg.isServerMuted })
        voiceEngine.applyTrackGate()
        store.setStatusNotice(
          msg.isServerMuted
            ? `${msg.byAdminName} tarafından sunucuda susturuldunuz.`
            : `${msg.byAdminName} sunucu susturmanızı kaldırdı.`
        )
        break
      }

      case 'KICKED_FROM_SERVER': {
        void this.disconnect(true, msg.reason)
        break
      }

      case 'CHANNELS_UPDATED': {
        store.setChannels(msg.channels)
        break
      }

      case 'CHAT_BROADCAST': {
        store.appendMessage(msg.message)
        break
      }

      case 'RTC_SIGNAL_FORWARD': {
        void voiceEngine.handleIncomingSignal(msg.fromUserId, msg.signal)
        break
      }

      case 'SERVER_CLOSED': {
        void this.disconnect(true, msg.reason)
        break
      }

      case 'PONG':
        break
    }
  }

  private async applyForcedVoiceMove(
    channelId: string | null,
    channelName: string | null,
    byAdminName: string
  ): Promise<void> {
    const store = useServerStore.getState()
    if (channelId === null) {
      voiceEngine.leaveVoiceSession()
      store.setActiveVoiceChannelId(null)
      store.setStatusNotice(`${byAdminName} sizi ses kanalından çıkardı.`)
      return
    }

    const wasInVoice = Boolean(store.activeVoiceChannelId)
    store.setActiveVoiceChannelId(channelId)
    if (!wasInVoice) {
      await voiceEngine.joinVoiceSession()
    }
    voiceEngine.syncChannelPeers(useServerStore.getState().users)
    store.setStatusNotice(
      `${byAdminName} sizi 🔊 ${channelName ?? 'yeni ses'} kanalına taşıdı.`
    )
  }

  private startHostP2pListener(inviteCode: string): void {
    try {
      const peerId = inviteCodeToPeerId(inviteCode)
      const peer = new Peer(peerId, {
        config: { iceServers: RTC_ICE_SERVERS }
      })
      this.hostPeer = peer

      peer.on('open', () => {
        useServerStore.getState().setP2pStatus('ready')
      })

      peer.on('connection', (dataConn) => {
        const connId = `p2p-${crypto.randomUUID()}`
        this.hostP2pClients.set(connId, dataConn)

        dataConn.on('data', (payload) => {
          try {
            const parsed =
              typeof payload === 'string'
                ? (JSON.parse(payload) as ClientToHostMessage)
                : (payload as ClientToHostMessage)
            this.coordinator?.handleClientMessage(connId, parsed)
          } catch {
            // ignore malformed data
          }
        })

        const cleanup = (): void => {
          if (this.hostP2pClients.delete(connId)) {
            this.coordinator?.handleClientDisconnect(connId)
          }
        }

        dataConn.on('close', cleanup)
        dataConn.on('error', cleanup)
      })

      peer.on('error', () => {
        if (useServerStore.getState().p2pStatus !== 'ready') {
          useServerStore.getState().setP2pStatus('unavailable')
        }
      })
    } catch {
      useServerStore.getState().setP2pStatus('unavailable')
    }
  }

  private joinViaWebSocket(wsUrl: string): Promise<void> {
    return new Promise((resolve) => {
      let settled = false
      const ws = new WebSocket(wsUrl)
      this.clientWs = ws

      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true
          void this.disconnect(
            true,
            `Sunucuya bağlanılamadı (${wsUrl}). IP:Port adresinin doğru olduğundan ve Host'un açık olduğundan emin olun.`
          )
          resolve()
        }
      }, 8000)

      ws.onopen = () => {
        const state = useServerStore.getState()
        ws.send(
          JSON.stringify({
            type: 'JOIN_REQUEST',
            nickname: state.nickname,
            avatarColor: state.avatarColor,
            transport: 'ws'
          } satisfies ClientToHostMessage)
        )
      }

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as HostToClientMessage
          if (msg.type === 'WELCOME_SNAPSHOT' && !settled) {
            settled = true
            window.clearTimeout(timeout)
            resolve()
          }
          this.handleHostMessage(msg, false)
        } catch {
          // ignore
        }
      }

      ws.onerror = () => {
        if (!settled) {
          settled = true
          window.clearTimeout(timeout)
          void this.disconnect(
            true,
            `Bağlantı reddedildi (${wsUrl}). Sunucu kapalı veya güvenlik duvarı engelliyor olabilir.`
          )
          resolve()
        }
      }

      ws.onclose = () => {
        window.clearTimeout(timeout)
        if (useServerStore.getState().connectionStatus === 'connected') {
          void this.disconnect(true, 'Sunucu ile bağlantı kesildi.')
        } else if (!settled) {
          settled = true
          void this.disconnect(true, 'Sunucu bağlantısı kurulamadı.')
          resolve()
        }
      }
    })
  }

  private joinViaInviteCode(inviteCode: string): Promise<void> {
    return new Promise((resolve) => {
      let settled = false
      const targetPeerId = inviteCodeToPeerId(inviteCode)

      const peer = new Peer({
        config: { iceServers: RTC_ICE_SERVERS }
      })
      this.clientPeer = peer

      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true
          void this.disconnect(
            true,
            `"${inviteCode}" davet kodlu sunucuya ulaşılamadı. Kodun doğru olduğundan emin olun veya aynı ağdaysanız IP:Port ile deneyin.`
          )
          resolve()
        }
      }, 12000)

      peer.on('open', () => {
        const conn = peer.connect(targetPeerId, {
          reliable: true
        })
        this.clientP2pConn = conn

        conn.on('open', () => {
          const state = useServerStore.getState()
          conn.send(
            JSON.stringify({
              type: 'JOIN_REQUEST',
              nickname: state.nickname,
              avatarColor: state.avatarColor,
              transport: 'p2p'
            } satisfies ClientToHostMessage)
          )
        })

        conn.on('data', (payload) => {
          try {
            const msg =
              typeof payload === 'string'
                ? (JSON.parse(payload) as HostToClientMessage)
                : (payload as HostToClientMessage)

            if (msg.type === 'WELCOME_SNAPSHOT' && !settled) {
              settled = true
              window.clearTimeout(timeout)
              resolve()
            }
            this.handleHostMessage(msg, false)
          } catch {
            // ignore
          }
        })

        conn.on('close', () => {
          window.clearTimeout(timeout)
          if (useServerStore.getState().connectionStatus === 'connected') {
            void this.disconnect(true, 'Host sunucusu ile P2P bağlantısı kapandı.')
          }
        })

        conn.on('error', () => {
          if (!settled) {
            settled = true
            window.clearTimeout(timeout)
            void this.disconnect(true, 'P2P veri kanalı kurulurken hata oluştu.')
            resolve()
          }
        })
      })

      peer.on('error', (err) => {
        if (!settled) {
          settled = true
          window.clearTimeout(timeout)
          const isUnavailable = err.type === 'peer-unavailable'
          void this.disconnect(
            true,
            isUnavailable
              ? `"${inviteCode}" davet koduna sahip aktif bir sunucu bulunamadı.`
              : `P2P ağ bağlantı hatası: ${err.message}`
          )
          resolve()
        }
      })
    })
  }
}

export const sessionController = new SessionController()
