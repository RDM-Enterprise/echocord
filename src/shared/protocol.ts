export type ChannelType = 'text' | 'voice'

export interface Channel {
  id: string
  name: string
  type: ChannelType
}

export type TransportKind = 'host' | 'p2p' | 'ws'

export type UserRole = 'admin' | 'user'

export interface PeerUser {
  id: string
  nickname: string
  avatarColor: string
  isHost: boolean
  role: UserRole
  transport: TransportKind
  voiceChannelId: string | null
  isMuted: boolean
  isDeafened: boolean
  isServerMuted: boolean
}

export interface ChatMessage {
  id: string
  channelId: string
  senderId: string
  senderName: string
  senderColor: string
  content: string
  timestamp: number
  isSystem?: boolean
}

export interface HostEndpoint {
  label: string
  address: string
}

export type UpdateStage =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'up-to-date'
  | 'dev-mode'
  | 'error'

export interface UpdateStatusPayload {
  stage: UpdateStage
  currentVersion: string
  latestVersion?: string
  percent?: number
  transferredMB?: number
  totalMB?: number
  manual?: boolean
  message?: string
}

export type RtcSignalPayload =
  | {
      kind: 'sdp'
      sdp: {
        type: 'offer' | 'answer'
        sdp?: string
      }
    }
  | {
      kind: 'ice'
      candidate: {
        candidate?: string
        sdpMid?: string | null
        sdpMLineIndex?: number | null
        usernameFragment?: string | null
      }
    }

export type ClientToHostMessage =
  | {
      type: 'JOIN_REQUEST'
      nickname: string
      avatarColor: string
      transport: TransportKind
    }
  | {
      type: 'CHAT_SEND'
      channelId: string
      content: string
    }
  | {
      type: 'CHANNEL_CREATE'
      name: string
      channelType: ChannelType
    }
  | {
      type: 'VOICE_JOIN'
      channelId: string | null
    }
  | {
      type: 'VOICE_STATE'
      isMuted: boolean
      isDeafened: boolean
    }
  | {
      type: 'RTC_SIGNAL'
      targetUserId: string
      signal: RtcSignalPayload
    }
  | {
      type: 'MOD_SET_ROLE'
      targetUserId: string
      role: UserRole
    }
  | {
      type: 'MOD_SERVER_MUTE'
      targetUserId: string
      muted: boolean
    }
  | {
      type: 'MOD_MOVE_VOICE'
      targetUserId: string
      channelId: string | null
    }
  | {
      type: 'MOD_KICK_USER'
      targetUserId: string
      reason?: string
    }
  | {
      type: 'PING'
    }

export type HostToClientMessage =
  | {
      type: 'WELCOME_SNAPSHOT'
      selfId: string
      serverName: string
      inviteCode: string
      wsPort: number | null
      hostEndpoints: HostEndpoint[]
      channels: Channel[]
      users: PeerUser[]
      messages: Record<string, ChatMessage[]>
    }
  | {
      type: 'SERVER_USERS_UPDATED'
      users: PeerUser[]
    }
  | {
      type: 'CHANNELS_UPDATED'
      channels: Channel[]
    }
  | {
      type: 'CHAT_BROADCAST'
      message: ChatMessage
    }
  | {
      type: 'RTC_SIGNAL_FORWARD'
      fromUserId: string
      signal: RtcSignalPayload
    }
  | {
      type: 'FORCE_VOICE_MOVE'
      channelId: string | null
      channelName: string | null
      byAdminName: string
    }
  | {
      type: 'SERVER_MUTE_CHANGED'
      isServerMuted: boolean
      byAdminName: string
    }
  | {
      type: 'KICKED_FROM_SERVER'
      reason: string
    }
  | {
      type: 'SERVER_CLOSED'
      reason: string
    }
  | {
      type: 'PONG'
    }

export const DEFAULT_WS_PORT = 9753
export const P2P_PEER_PREFIX = 'echocord-v1-host-'

export function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const pick = (len: number): string => {
    let out = ''
    for (let i = 0; i < len; i++) {
      out += alphabet[Math.floor(Math.random() * alphabet.length)]
    }
    return out
  }
  return `EC-${pick(4)}-${pick(4)}`
}

export function normalizeInviteCode(input: string): string {
  const clean = input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (clean.startsWith('EC') && clean.length === 10) {
    return `EC-${clean.slice(2, 6)}-${clean.slice(6, 10)}`
  }
  if (clean.length === 8) {
    return `EC-${clean.slice(0, 4)}-${clean.slice(4, 8)}`
  }
  return input.trim().toUpperCase()
}

export function inviteCodeToPeerId(inviteCode: string): string {
  const normalized = normalizeInviteCode(inviteCode).replace(/[^A-Z0-9]/g, '')
  return `${P2P_PEER_PREFIX}${normalized}`
}

export function isDirectAddressInput(target: string): boolean {
  const trimmed = target.trim().toLowerCase()
  if (!trimmed) return false
  if (trimmed.startsWith('ws://') || trimmed.startsWith('wss://')) return true
  if (trimmed.startsWith('localhost') || trimmed.startsWith('127.')) return true
  if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(trimmed)) return true
  if (trimmed.includes(':') && !trimmed.toUpperCase().startsWith('EC-')) return true
  return false
}

export function toWebSocketUrl(target: string): string {
  const trimmed = target.trim()
  if (trimmed.startsWith('ws://') || trimmed.startsWith('wss://')) {
    return trimmed
  }
  if (trimmed.includes(':')) {
    return `ws://${trimmed}`
  }
  return `ws://${trimmed}:${DEFAULT_WS_PORT}`
}
