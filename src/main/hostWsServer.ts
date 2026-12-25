import os from 'os'
import { randomUUID } from 'crypto'
import { WebSocketServer, WebSocket } from 'ws'
import { BrowserWindow } from 'electron'
import { DEFAULT_WS_PORT, HostEndpoint } from '@shared/protocol'

interface WindowWsContext {
  wss: WebSocketServer
  port: number
  clients: Map<string, WebSocket>
}

const serversByWebContents = new Map<number, WindowWsContext>()

export function detectHostEndpoints(port: number): HostEndpoint[] {
  const endpoints: HostEndpoint[] = []
  const nets = os.networkInterfaces()

  for (const [ifName, addresses] of Object.entries(nets)) {
    if (!addresses) continue
    for (const addr of addresses) {
      const isIPv4 = addr.family === 'IPv4' || (addr as unknown as { family: number }).family === 4
      if (!isIPv4 || addr.internal) continue

      let label = `Ağ (${ifName})`
      if (addr.address.startsWith('100.') || ifName.toLowerCase().includes('tailscale')) {
        label = 'Tailscale VPN'
      } else if (addr.address.startsWith('26.') || ifName.toLowerCase().includes('radmin')) {
        label = 'Radmin VPN'
      } else if (
        addr.address.startsWith('192.168.') ||
        addr.address.startsWith('10.') ||
        addr.address.startsWith('172.')
      ) {
        label = `Yerel Ağ (${ifName})`
      }

      endpoints.push({
        label,
        address: `${addr.address}:${port}`
      })
    }
  }

  endpoints.push({
    label: 'Bu Bilgisayar (Test)',
    address: `127.0.0.1:${port}`
  })

  return endpoints
}

function tryListenOnPort(port: number): Promise<WebSocketServer> {
  return new Promise((resolve, reject) => {
    const wss = new WebSocketServer({ host: '0.0.0.0', port })
    const onError = (err: Error): void => {
      wss.removeAllListeners()
      reject(err)
    }
    wss.once('error', onError)
    wss.once('listening', () => {
      wss.off('error', onError)
      resolve(wss)
    })
  })
}

export async function startHostWsForWindow(
  win: BrowserWindow,
  preferredPort: number = DEFAULT_WS_PORT
): Promise<{ ok: true; port: number; endpoints: HostEndpoint[] } | { ok: false; error: string }> {
  const wcId = win.webContents.id
  await stopHostWsForWindow(wcId)

  let boundWss: WebSocketServer | null = null
  let boundPort = preferredPort

  for (let offset = 0; offset < 15; offset++) {
    const candidatePort = preferredPort + offset
    try {
      boundWss = await tryListenOnPort(candidatePort)
      boundPort = candidatePort
      break
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      if (code !== 'EADDRINUSE') {
        return {
          ok: false,
          error: `Yerel sunucu başlatılamadı: ${(err as Error).message}`
        }
      }
    }
  }

  if (!boundWss) {
    return {
      ok: false,
      error: `${preferredPort}-${preferredPort + 14} aralığında uygun boş port bulunamadı.`
    }
  }

  const clients = new Map<string, WebSocket>()
  const ctx: WindowWsContext = {
    wss: boundWss,
    port: boundPort,
    clients
  }
  serversByWebContents.set(wcId, ctx)

  const safeSendToRenderer = (channel: string, payload: unknown): void => {
    try {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        win.webContents.send(channel, payload)
      }
    } catch {
      // Pencere kapanma aşamasındaysa IPC hatalarını yut
    }
  }

  boundWss.on('connection', (socket, req) => {
    const connId = `ws-${randomUUID()}`
    clients.set(connId, socket)
    const remoteAddress = req.socket.remoteAddress ?? 'bilinmiyor'

    safeSendToRenderer('host-ws:client-connected', { connId, remoteAddress })

    socket.on('message', (data) => {
      const rawJson = typeof data === 'string' ? data : data.toString('utf-8')
      safeSendToRenderer('host-ws:client-message', { connId, rawJson })
    })

    const handleClose = (): void => {
      if (clients.delete(connId)) {
        safeSendToRenderer('host-ws:client-disconnected', { connId })
      }
    }

    socket.on('close', handleClose)
    socket.on('error', handleClose)
  })

  return {
    ok: true,
    port: boundPort,
    endpoints: detectHostEndpoints(boundPort)
  }
}

export function sendToWsClient(wcId: number, connId: string, rawJson: string): boolean {
  const ctx = serversByWebContents.get(wcId)
  if (!ctx) return false
  const socket = ctx.clients.get(connId)
  if (!socket || socket.readyState !== WebSocket.OPEN) return false
  socket.send(rawJson)
  return true
}

export function disconnectWsClient(wcId: number, connId: string): void {
  const ctx = serversByWebContents.get(wcId)
  if (!ctx) return
  const socket = ctx.clients.get(connId)
  if (socket) {
    ctx.clients.delete(connId)
    try {
      socket.close(1000, 'Sunucu bağlantıyı sonlandırdı')
    } catch {
      socket.terminate()
    }
  }
}

export async function stopHostWsForWindow(wcId: number): Promise<void> {
  const ctx = serversByWebContents.get(wcId)
  if (!ctx) return
  serversByWebContents.delete(wcId)

  const closePayload = JSON.stringify({
    type: 'SERVER_CLOSED',
    reason: 'Aramayı başlatan kişi (Host) sunucuyu kapattı.'
  })

  for (const [, socket] of ctx.clients) {
    try {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(closePayload)
      }
      socket.close(1001, 'Sunucu kapatıldı')
    } catch {
      socket.terminate()
    }
  }
  ctx.clients.clear()

  await new Promise<void>((resolve) => {
    ctx.wss.close(() => resolve())
  })
}
