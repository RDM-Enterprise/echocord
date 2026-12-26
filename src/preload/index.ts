import { contextBridge, ipcRenderer } from 'electron'
import type { HostEndpoint, UpdateStatusPayload } from '@shared/protocol'

export interface EchoCordBridge {
  isTestPeer: boolean
  startHostWs: (
    preferredPort?: number
  ) => Promise<{ ok: true; port: number; endpoints: HostEndpoint[] } | { ok: false; error: string }>
  stopHostWs: () => Promise<{ ok: boolean }>
  sendToWsClient: (connId: string, rawJson: string) => Promise<boolean>
  disconnectWsClient: (connId: string) => Promise<boolean>
  openTestWindow: () => Promise<boolean>
  onWsClientConnected: (
    callback: (payload: { connId: string; remoteAddress: string }) => void
  ) => () => void
  onWsClientMessage: (
    callback: (payload: { connId: string; rawJson: string }) => void
  ) => () => void
  onWsClientDisconnected: (callback: (payload: { connId: string }) => void) => () => void

  // GitHub Otomatik Güncelleyici Köprüsü
  getUpdateStatus: () => Promise<UpdateStatusPayload>
  checkForUpdates: () => Promise<UpdateStatusPayload>
  installDownloadedUpdate: () => Promise<boolean>
  onUpdateStatus: (callback: (status: UpdateStatusPayload) => void) => () => void
}

const isTestPeer = process.argv.includes('--echocord-test-peer=1')

const api: EchoCordBridge = {
  isTestPeer,
  startHostWs: (preferredPort?: number) => ipcRenderer.invoke('host-ws:start', preferredPort),
  stopHostWs: () => ipcRenderer.invoke('host-ws:stop'),
  sendToWsClient: (connId: string, rawJson: string) =>
    ipcRenderer.invoke('host-ws:send', connId, rawJson),
  disconnectWsClient: (connId: string) =>
    ipcRenderer.invoke('host-ws:disconnect-client', connId),
  openTestWindow: () => ipcRenderer.invoke('app:open-test-window'),
  onWsClientConnected: (callback) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: { connId: string; remoteAddress: string }
    ): void => callback(payload)
    ipcRenderer.on('host-ws:client-connected', handler)
    return () => ipcRenderer.removeListener('host-ws:client-connected', handler)
  },
  onWsClientMessage: (callback) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: { connId: string; rawJson: string }
    ): void => callback(payload)
    ipcRenderer.on('host-ws:client-message', handler)
    return () => ipcRenderer.removeListener('host-ws:client-message', handler)
  },
  onWsClientDisconnected: (callback) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: { connId: string }
    ): void => callback(payload)
    ipcRenderer.on('host-ws:client-disconnected', handler)
    return () => ipcRenderer.removeListener('host-ws:client-disconnected', handler)
  },

  getUpdateStatus: () => ipcRenderer.invoke('updater:get-status'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  installDownloadedUpdate: () => ipcRenderer.invoke('updater:install'),
  onUpdateStatus: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, status: UpdateStatusPayload): void =>
      callback(status)
    ipcRenderer.on('updater:status', handler)
    return () => ipcRenderer.removeListener('updater:status', handler)
  }
}

contextBridge.exposeInMainWorld('echocord', api)
