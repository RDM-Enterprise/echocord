import { create } from 'zustand'
import type { Channel, ChatMessage, HostEndpoint, PeerUser } from '@shared/protocol'

export type VoiceInputMode = 'open' | 'ptt'
export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error'

const AVATAR_COLORS = [
  '#5865f2',
  '#23a55a',
  '#eb459e',
  '#f0b232',
  '#ed4245',
  '#00a8fc',
  '#9b59b6',
  '#e67e22'
]

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`echocord:${key}`)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function saveStored<T>(key: string, value: T): void {
  try {
    localStorage.setItem(`echocord:${key}`, JSON.stringify(value))
  } catch {
    // ignore storage errors in restricted partitions
  }
}

const randomDefaultNick = (): string => {
  const isTest = typeof window !== 'undefined' && window.echocord?.isTestPeer
  const num = Math.floor(100 + Math.random() * 900)
  return isTest ? `Misafir_${num}` : `Kullanici_${num}`
}

const randomColor = (): string => AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)]

export interface ServerStoreState {
  // Kullanıcı tercihleri
  nickname: string
  avatarColor: string
  voiceMode: VoiceInputMode
  pttKey: string
  pttKeyLabel: string
  selectedMicId: string
  selectedSpeakerId: string
  userVolumes: Record<string, number>

  // Oturum durumu
  connectionStatus: ConnectionStatus
  connectionError: string | null
  statusNotice: string | null
  isHost: boolean
  selfId: string | null
  serverName: string
  inviteCode: string
  wsPort: number | null
  hostEndpoints: HostEndpoint[]
  p2pStatus: 'idle' | 'connecting' | 'ready' | 'unavailable'

  // Sunucu verileri
  channels: Channel[]
  activeTextChannelId: string | null
  activeVoiceChannelId: string | null
  users: PeerUser[]
  messagesByChannel: Record<string, ChatMessage[]>

  // Ses durumu
  isMuted: boolean
  isDeafened: boolean
  isServerMuted: boolean
  isPttPressed: boolean
  micWarning: string | null
  speakingUserIds: Record<string, boolean>

  // Modal durumu
  settingsOpen: boolean

  // Actions
  setProfile: (nickname: string, avatarColor?: string) => void
  setVoiceMode: (mode: VoiceInputMode) => void
  setPttKey: (code: string, label: string) => void
  setSelectedMicId: (deviceId: string) => void
  setSelectedSpeakerId: (deviceId: string) => void
  setUserVolume: (userKey: string, volumePercent: number) => void
  setSettingsOpen: (open: boolean) => void
  setActiveTextChannel: (channelId: string) => void
  setStatusNotice: (notice: string | null) => void

  // İç sistem güncelleyicileri
  setConnectionState: (status: ConnectionStatus, error?: string | null) => void
  setP2pStatus: (status: 'idle' | 'connecting' | 'ready' | 'unavailable') => void
  applyWelcomeSnapshot: (payload: {
    isHost: boolean
    selfId: string
    serverName: string
    inviteCode: string
    wsPort: number | null
    hostEndpoints: HostEndpoint[]
    channels: Channel[]
    users: PeerUser[]
    messages: Record<string, ChatMessage[]>
  }) => void
  setUsers: (users: PeerUser[]) => void
  setChannels: (channels: Channel[]) => void
  appendMessage: (msg: ChatMessage) => void
  setActiveVoiceChannelId: (channelId: string | null) => void
  setLocalAudioFlags: (flags: {
    isMuted?: boolean
    isDeafened?: boolean
    isServerMuted?: boolean
    isPttPressed?: boolean
  }) => void
  setMicWarning: (warning: string | null) => void
  setSpeaking: (userId: string, speaking: boolean) => void
  resetSession: (errorMessage?: string | null) => void
}

export const useServerStore = create<ServerStoreState>((set) => ({
  nickname: loadStored('nickname', randomDefaultNick()),
  avatarColor: loadStored('avatarColor', randomColor()),
  voiceMode: loadStored<VoiceInputMode>('voiceMode', 'open'),
  pttKey: loadStored('pttKey', 'ControlLeft'),
  pttKeyLabel: loadStored('pttKeyLabel', 'Sol Ctrl'),
  selectedMicId: loadStored('selectedMicId', 'default'),
  selectedSpeakerId: loadStored('selectedSpeakerId', 'default'),
  userVolumes: loadStored<Record<string, number>>('userVolumes', {}),

  connectionStatus: 'idle',
  connectionError: null,
  statusNotice: null,
  isHost: false,
  selfId: null,
  serverName: '',
  inviteCode: '',
  wsPort: null,
  hostEndpoints: [],
  p2pStatus: 'idle',

  channels: [],
  activeTextChannelId: null,
  activeVoiceChannelId: null,
  users: [],
  messagesByChannel: {},

  isMuted: false,
  isDeafened: false,
  isServerMuted: false,
  isPttPressed: false,
  micWarning: null,
  speakingUserIds: {},

  settingsOpen: false,

  setProfile: (nickname, avatarColor) =>
    set((state) => {
      const cleanNick = nickname.trim() || state.nickname
      const nextColor = avatarColor ?? state.avatarColor
      saveStored('nickname', cleanNick)
      saveStored('avatarColor', nextColor)
      return { nickname: cleanNick, avatarColor: nextColor }
    }),

  setVoiceMode: (mode) => {
    saveStored('voiceMode', mode)
    set({ voiceMode: mode, isPttPressed: false })
  },

  setPttKey: (code, label) => {
    saveStored('pttKey', code)
    saveStored('pttKeyLabel', label)
    set({ pttKey: code, pttKeyLabel: label })
  },

  setSelectedMicId: (deviceId) => {
    saveStored('selectedMicId', deviceId)
    set({ selectedMicId: deviceId })
  },

  setSelectedSpeakerId: (deviceId) => {
    saveStored('selectedSpeakerId', deviceId)
    set({ selectedSpeakerId: deviceId })
  },

  setUserVolume: (userKey, volumePercent) =>
    set((state) => {
      const clamped = Math.max(0, Math.min(200, Math.round(volumePercent)))
      const next = { ...state.userVolumes, [userKey]: clamped }
      saveStored('userVolumes', next)
      return { userVolumes: next }
    }),

  setSettingsOpen: (open) => set({ settingsOpen: open }),

  setActiveTextChannel: (channelId) => set({ activeTextChannelId: channelId }),

  setStatusNotice: (notice) => set({ statusNotice: notice }),

  setConnectionState: (status, error = null) =>
    set({ connectionStatus: status, connectionError: error }),

  setP2pStatus: (p2pStatus) => set({ p2pStatus }),

  applyWelcomeSnapshot: (payload) =>
    set((state) => {
      const firstText = payload.channels.find((c) => c.type === 'text')?.id ?? null
      const me = payload.users.find((u) => u.id === payload.selfId)
      return {
        connectionStatus: 'connected',
        connectionError: null,
        isHost: payload.isHost,
        selfId: payload.selfId,
        serverName: payload.serverName,
        inviteCode: payload.inviteCode,
        wsPort: payload.wsPort,
        hostEndpoints: payload.hostEndpoints,
        channels: payload.channels,
        activeTextChannelId:
          state.activeTextChannelId &&
          payload.channels.some((c) => c.id === state.activeTextChannelId)
            ? state.activeTextChannelId
            : firstText,
        users: payload.users,
        isServerMuted: me?.isServerMuted ?? false,
        messagesByChannel: payload.messages
      }
    }),

  setUsers: (users) =>
    set((state) => {
      const me = state.selfId ? users.find((u) => u.id === state.selfId) : undefined
      return {
        users,
        isServerMuted: me ? me.isServerMuted : state.isServerMuted
      }
    }),

  setChannels: (channels) =>
    set((state) => {
      const hasActive = channels.some((c) => c.id === state.activeTextChannelId)
      const fallbackText = channels.find((c) => c.type === 'text')?.id ?? null
      return {
        channels,
        activeTextChannelId: hasActive ? state.activeTextChannelId : fallbackText
      }
    }),

  appendMessage: (msg) =>
    set((state) => {
      const existing = state.messagesByChannel[msg.channelId] ?? []
      const updated = [...existing, msg].slice(-250)
      return {
        messagesByChannel: {
          ...state.messagesByChannel,
          [msg.channelId]: updated
        }
      }
    }),

  setActiveVoiceChannelId: (channelId) => set({ activeVoiceChannelId: channelId }),

  setLocalAudioFlags: (flags) =>
    set((state) => ({
      isMuted: flags.isMuted ?? state.isMuted,
      isDeafened: flags.isDeafened ?? state.isDeafened,
      isServerMuted: flags.isServerMuted ?? state.isServerMuted,
      isPttPressed: flags.isPttPressed ?? state.isPttPressed
    })),

  setMicWarning: (micWarning) => set({ micWarning }),

  setSpeaking: (userId, speaking) =>
    set((state) => {
      if (Boolean(state.speakingUserIds[userId]) === speaking) return state
      const next = { ...state.speakingUserIds }
      if (speaking) {
        next[userId] = true
      } else {
        delete next[userId]
      }
      return { speakingUserIds: next }
    }),

  resetSession: (errorMessage = null) =>
    set({
      connectionStatus: errorMessage ? 'error' : 'idle',
      connectionError: errorMessage,
      isHost: false,
      selfId: null,
      serverName: '',
      inviteCode: '',
      wsPort: null,
      hostEndpoints: [],
      p2pStatus: 'idle',
      channels: [],
      activeTextChannelId: null,
      activeVoiceChannelId: null,
      users: [],
      messagesByChannel: {},
      isServerMuted: false,
      isPttPressed: false,
      micWarning: null,
      speakingUserIds: {}
    })
}))

export { AVATAR_COLORS }
