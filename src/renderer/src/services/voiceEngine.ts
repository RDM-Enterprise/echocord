import type { PeerUser, RtcSignalPayload } from '@shared/protocol'
import { useServerStore } from '@renderer/store/useServerStore'

export const RTC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' }
]

interface RemotePeerAudioSession {
  userId: string
  nickname: string
  pc: RTCPeerConnection
  pendingCandidates: RTCIceCandidateInit[]
  pumpAudioEl: HTMLAudioElement | null
  outputAudioEl: HTMLAudioElement | null
  gainNode: GainNode | null
  analyserNode: AnalyserNode | null
  sourceNode: MediaStreamAudioSourceNode | null
  destNode: MediaStreamAudioDestinationNode | null
}

type SignalSender = (targetUserId: string, signal: RtcSignalPayload) => void

class VoiceEngine {
  private audioCtx: AudioContext | null = null
  private localStream: MediaStream | null = null
  private isSyntheticTrack = false
  private localAnalyser: AnalyserNode | null = null
  private localSource: MediaStreamAudioSourceNode | null = null

  private peers = new Map<string, RemotePeerAudioSession>()
  private vadTimer: number | null = null
  private pttReleaseTimer: number | null = null
  private sendSignal: SignalSender | null = null
  private keyListenersAttached = false

  public setSignalSender(sender: SignalSender | null): void {
    this.sendSignal = sender
  }

  public initGlobalPushToTalkListeners(): void {
    if (this.keyListenersAttached) return
    this.keyListenersAttached = true

    window.addEventListener('keydown', (e) => {
      const state = useServerStore.getState()
      if (state.voiceMode !== 'ptt' || !state.activeVoiceChannelId) return
      if (e.code !== state.pttKey) return

      // Yazı alanında normal harf/boşluk tuşlarıyla çakışmayı önle (Ctrl, Alt, Shift hariç)
      const activeTag = document.activeElement?.tagName.toLowerCase()
      const isTyping = activeTag === 'input' || activeTag === 'textarea'
      const isModifierKey =
        e.code.startsWith('Control') ||
        e.code.startsWith('Alt') ||
        e.code.startsWith('Shift') ||
        e.code === 'CapsLock'

      if (isTyping && !isModifierKey) return

      if (this.pttReleaseTimer !== null) {
        window.clearTimeout(this.pttReleaseTimer)
        this.pttReleaseTimer = null
      }

      if (!state.isPttPressed) {
        state.setLocalAudioFlags({ isPttPressed: true })
        this.applyTrackGate()
      }
    })

    window.addEventListener('keyup', (e) => {
      const state = useServerStore.getState()
      if (state.voiceMode !== 'ptt') return
      if (e.code !== state.pttKey) return

      if (this.pttReleaseTimer !== null) {
        window.clearTimeout(this.pttReleaseTimer)
      }
      // Kelime sonlarının kesilmemesi için 180ms yumuşak bırakma gecikmesi
      this.pttReleaseTimer = window.setTimeout(() => {
        useServerStore.getState().setLocalAudioFlags({ isPttPressed: false })
        this.applyTrackGate()
        this.pttReleaseTimer = null
      }, 180)
    })

    window.addEventListener('blur', () => {
      const state = useServerStore.getState()
      if (state.voiceMode === 'ptt' && state.isPttPressed) {
        state.setLocalAudioFlags({ isPttPressed: false })
        this.applyTrackGate()
      }
    })
  }

  public async joinVoiceSession(): Promise<void> {
    await this.ensureAudioContext()
    await this.acquireMicrophone()
    this.applyTrackGate()
    this.startVadLoop()
  }

  public leaveVoiceSession(): void {
    this.stopVadLoop()
    for (const userId of Array.from(this.peers.keys())) {
      this.closePeer(userId)
    }
    this.peers.clear()

    if (this.localSource) {
      this.localSource.disconnect()
      this.localSource = null
    }
    this.localAnalyser = null

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop()
      }
      this.localStream = null
    }
    this.isSyntheticTrack = false

    const state = useServerStore.getState()
    if (state.selfId) {
      state.setSpeaking(state.selfId, false)
    }
    state.setMicWarning(null)
    state.setLocalAudioFlags({ isPttPressed: false })
  }

  public async switchMicrophone(deviceId: string): Promise<void> {
    useServerStore.getState().setSelectedMicId(deviceId)
    if (!useServerStore.getState().activeVoiceChannelId) return

    await this.acquireMicrophone()
    this.applyTrackGate()

    const newTrack = this.localStream?.getAudioTracks()[0] ?? null
    if (!newTrack) return

    for (const session of this.peers.values()) {
      const sender = session.pc.getSenders().find((s) => s.track?.kind === 'audio' || !s.track)
      if (sender) {
        await sender.replaceTrack(newTrack)
      }
    }
  }

  public async switchSpeaker(deviceId: string): Promise<void> {
    useServerStore.getState().setSelectedSpeakerId(deviceId)
    for (const session of this.peers.values()) {
      if (session.outputAudioEl) {
        await this.applySinkId(session.outputAudioEl, deviceId)
      }
    }
  }

  public applyTrackGate(): void {
    if (!this.localStream) return
    const state = useServerStore.getState()
    const shouldTransmit =
      !this.isSyntheticTrack &&
      !state.isMuted &&
      !state.isServerMuted &&
      !state.isDeafened &&
      (state.voiceMode === 'open' || state.isPttPressed)

    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = shouldTransmit
    }

    // Kulaklık kapatma (Deafen), sunucu susturması ve kişi bazlı ses düzeylerini güncelle
    this.refreshAllRemoteVolumes()
  }

  public refreshAllRemoteVolumes(): void {
    const state = useServerStore.getState()
    for (const session of this.peers.values()) {
      if (!session.gainNode) continue
      const peerUser = state.users.find((u) => u.id === session.userId)
      if (state.isDeafened || peerUser?.isServerMuted) {
        session.gainNode.gain.value = 0
      } else {
        const volPercent =
          state.userVolumes[session.userId] ?? state.userVolumes[session.nickname] ?? 100
        session.gainNode.gain.value = Math.max(0, Math.min(2, volPercent / 100))
      }
    }
  }

  public syncChannelPeers(allUsers: PeerUser[]): void {
    const state = useServerStore.getState()
    const myId = state.selfId
    const myVoiceChannel = state.activeVoiceChannelId

    if (!myId || !myVoiceChannel) {
      for (const peerId of Array.from(this.peers.keys())) {
        this.closePeer(peerId)
      }
      return
    }

    const expectedPeers = allUsers.filter(
      (u) => u.id !== myId && u.voiceChannelId === myVoiceChannel
    )
    const expectedIds = new Set(expectedPeers.map((u) => u.id))

    // Kanaldan ayrılan kişilerin bağlantısını kapat
    for (const existingId of Array.from(this.peers.keys())) {
      if (!expectedIds.has(existingId)) {
        this.closePeer(existingId)
      }
    }

    // Aynı ses kanalındaki yeni kişilerle WebRTC bağlantısı kur
    for (const peerUser of expectedPeers) {
      if (!this.peers.has(peerUser.id)) {
        const shouldInitiateOffer = myId < peerUser.id
        void this.createPeerSession(peerUser.id, peerUser.nickname, shouldInitiateOffer)
      } else {
        const existing = this.peers.get(peerUser.id)
        if (existing) existing.nickname = peerUser.nickname
      }
    }
  }

  public async handleIncomingSignal(fromUserId: string, signal: RtcSignalPayload): Promise<void> {
    const state = useServerStore.getState()
    if (!state.activeVoiceChannelId || !state.selfId) return

    let session = this.peers.get(fromUserId)
    if (!session) {
      const peerInfo = state.users.find((u) => u.id === fromUserId)
      session = await this.createPeerSession(
        fromUserId,
        peerInfo?.nickname ?? 'Katılımcı',
        false
      )
    }

    try {
      if (signal.kind === 'sdp') {
        await session.pc.setRemoteDescription(new RTCSessionDescription(signal.sdp))
        // Bekleyen ICE adaylarını uygula
        while (session.pendingCandidates.length > 0) {
          const cand = session.pendingCandidates.shift()
          if (cand) {
            await session.pc.addIceCandidate(new RTCIceCandidate(cand))
          }
        }

        if (signal.sdp.type === 'offer') {
          const answer = await session.pc.createAnswer()
          await session.pc.setLocalDescription(answer)
          this.sendSignal?.(fromUserId, {
            kind: 'sdp',
            sdp: {
              type: 'answer',
              sdp: answer.sdp
            }
          })
        }
      } else if (signal.kind === 'ice') {
        if (session.pc.remoteDescription && session.pc.remoteDescription.type) {
          await session.pc.addIceCandidate(new RTCIceCandidate(signal.candidate))
        } else {
          session.pendingCandidates.push(signal.candidate)
        }
      }
    } catch (err) {
      console.warn('[VoiceEngine] WebRTC sinyal işleme uyarısı:', err)
    }
  }

  private async createPeerSession(
    remoteUserId: string,
    nickname: string,
    initiateOffer: boolean
  ): Promise<RemotePeerAudioSession> {
    await this.ensureAudioContext()
    if (!this.localStream) {
      await this.acquireMicrophone()
    }

    const pc = new RTCPeerConnection({ iceServers: RTC_ICE_SERVERS })
    const session: RemotePeerAudioSession = {
      userId: remoteUserId,
      nickname,
      pc,
      pendingCandidates: [],
      pumpAudioEl: null,
      outputAudioEl: null,
      gainNode: null,
      analyserNode: null,
      sourceNode: null,
      destNode: null
    }
    this.peers.set(remoteUserId, session)

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream)
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        const json = ev.candidate.toJSON()
        this.sendSignal?.(remoteUserId, {
          kind: 'ice',
          candidate: {
            candidate: json.candidate,
            sdpMid: json.sdpMid,
            sdpMLineIndex: json.sdpMLineIndex,
            usernameFragment: json.usernameFragment
          }
        })
      }
    }

    pc.ontrack = (ev) => {
      const stream = ev.streams[0] ?? new MediaStream([ev.track])
      void this.attachRemoteAudioPipeline(session, stream)
    }

    if (initiateOffer) {
      try {
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        this.sendSignal?.(remoteUserId, {
          kind: 'sdp',
          sdp: {
            type: 'offer',
            sdp: offer.sdp
          }
        })
      } catch (err) {
        console.warn('[VoiceEngine] Offer oluşturma hatası:', err)
      }
    }

    return session
  }

  private async attachRemoteAudioPipeline(
    session: RemotePeerAudioSession,
    remoteStream: MediaStream
  ): Promise<void> {
    await this.ensureAudioContext()
    if (!this.audioCtx) return

    // Chromium WebRTC ses akışını aktif tutmak için sessiz pompa elemanı
    if (!session.pumpAudioEl) {
      const pump = new Audio()
      pump.muted = true
      pump.srcObject = remoteStream
      void pump.play().catch(() => undefined)
      session.pumpAudioEl = pump
    }

    // Önceki ses düğümleri varsa temizle
    session.sourceNode?.disconnect()
    session.gainNode?.disconnect()
    session.analyserNode?.disconnect()

    const source = this.audioCtx.createMediaStreamSource(remoteStream)
    const analyser = this.audioCtx.createAnalyser()
    analyser.fftSize = 256
    const gain = this.audioCtx.createGain()
    const dest = this.audioCtx.createMediaStreamDestination()

    source.connect(analyser)
    source.connect(gain)
    gain.connect(dest)

    const outAudio = session.outputAudioEl ?? new Audio()
    outAudio.autoplay = true
    outAudio.srcObject = dest.stream

    const speakerId = useServerStore.getState().selectedSpeakerId
    await this.applySinkId(outAudio, speakerId)
    await outAudio.play().catch(() => undefined)

    session.sourceNode = source
    session.analyserNode = analyser
    session.gainNode = gain
    session.destNode = dest
    session.outputAudioEl = outAudio

    this.refreshAllRemoteVolumes()
  }

  private async applySinkId(audioEl: HTMLAudioElement, deviceId: string): Promise<void> {
    const elWithSink = audioEl as HTMLAudioElement & {
      setSinkId?: (id: string) => Promise<void>
    }
    if (typeof elWithSink.setSinkId === 'function' && deviceId && deviceId !== 'default') {
      try {
        await elWithSink.setSinkId(deviceId)
      } catch {
        // Cihaz artık takılı değilse varsayılan hoparlörde kal
      }
    }
  }

  private async acquireMicrophone(): Promise<void> {
    await this.ensureAudioContext()

    if (this.localStream) {
      for (const t of this.localStream.getTracks()) t.stop()
      this.localStream = null
    }
    if (this.localSource) {
      this.localSource.disconnect()
      this.localSource = null
    }

    const micId = useServerStore.getState().selectedMicId
    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      ...(micId && micId !== 'default' ? { deviceId: { exact: micId } } : {})
    }

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints })
      this.isSyntheticTrack = false
      useServerStore.getState().setMicWarning(null)
    } catch {
      // Seçili cihaz başarısız olduysa varsayılan mikrofonu dene
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        })
        this.isSyntheticTrack = false
        useServerStore.getState().setMicWarning(null)
      } catch {
        // Fiziksel mikrofon yoksa dinleyici modunda sessiz kanal oluştur
        if (this.audioCtx) {
          const silentDest = this.audioCtx.createMediaStreamDestination()
          this.localStream = silentDest.stream
          this.isSyntheticTrack = true
          useServerStore
            .getState()
            .setMicWarning('Mikrofon algılanamadı — ses kanalına dinleyici modunda bağlandınız.')
        }
      }
    }

    if (this.audioCtx && this.localStream && !this.isSyntheticTrack) {
      const source = this.audioCtx.createMediaStreamSource(this.localStream)
      const analyser = this.audioCtx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      this.localSource = source
      this.localAnalyser = analyser
    }
  }

  private async ensureAudioContext(): Promise<void> {
    if (!this.audioCtx) {
      this.audioCtx = new AudioContext()
    }
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume()
    }
  }

  private closePeer(userId: string): void {
    const session = this.peers.get(userId)
    if (!session) return
    this.peers.delete(userId)

    try {
      session.sourceNode?.disconnect()
      session.gainNode?.disconnect()
      session.analyserNode?.disconnect()
      if (session.pumpAudioEl) {
        session.pumpAudioEl.srcObject = null
      }
      if (session.outputAudioEl) {
        session.outputAudioEl.pause()
        session.outputAudioEl.srcObject = null
      }
      session.pc.close()
    } catch {
      // ignore cleanup errors
    }

    useServerStore.getState().setSpeaking(userId, false)
  }

  private computeRms(analyser: AnalyserNode): number {
    const buf = new Uint8Array(analyser.fftSize)
    analyser.getByteTimeDomainData(buf)
    let sumSq = 0
    for (let i = 0; i < buf.length; i++) {
      const norm = (buf[i] - 128) / 128
      sumSq += norm * norm
    }
    return Math.sqrt(sumSq / buf.length)
  }

  private startVadLoop(): void {
    this.stopVadLoop()
    const THRESHOLD = 0.018

    this.vadTimer = window.setInterval(() => {
      const state = useServerStore.getState()

      // Yerel konuşma algılama
      if (state.selfId) {
        const trackActive = Boolean(this.localStream?.getAudioTracks()[0]?.enabled)
        if (!trackActive || !this.localAnalyser || this.isSyntheticTrack) {
          state.setSpeaking(state.selfId, false)
        } else {
          const rms = this.computeRms(this.localAnalyser)
          state.setSpeaking(state.selfId, rms > THRESHOLD)
        }
      }

      // Uzak katılımcıların konuşma algılaması
      for (const session of this.peers.values()) {
        if (!session.analyserNode || state.isDeafened) {
          state.setSpeaking(session.userId, false)
        } else {
          const rms = this.computeRms(session.analyserNode)
          state.setSpeaking(session.userId, rms > THRESHOLD)
        }
      }
    }, 85)
  }

  private stopVadLoop(): void {
    if (this.vadTimer !== null) {
      window.clearInterval(this.vadTimer)
      this.vadTimer = null
    }
  }
}

export const voiceEngine = new VoiceEngine()
