import type { C2SMessage, S2CMessage } from '@warblock/shared'

const WS_URL = import.meta.env.VITE_WS_URL ?? 'ws://localhost:3001'

type Handler<T = S2CMessage> = (msg: T) => void
type Unsub = () => void

class GameSocketService {
  private ws: WebSocket | null = null
  private handlers = new Map<string, Set<Handler>>()

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(WS_URL)
      this.ws = ws

      ws.onopen  = () => resolve()
      ws.onerror = () => reject(new Error('Connexion au serveur impossible'))

      ws.onmessage = ({ data }) => {
        try {
          const msg = JSON.parse(data as string) as S2CMessage
          this.emit(msg.type, msg)
          this.emit('*', msg)
        } catch { /* ignore */ }
      }

      ws.onclose = () => {
        this.emit('disconnect', {} as S2CMessage)
        this.ws = null
      }
    })
  }

  disconnect(): void {
    this.ws?.close()
    this.ws = null
    this.handlers.clear()
  }

  send(msg: C2SMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg))
    }
  }

  on<T extends S2CMessage>(type: T['type'] | '*' | 'disconnect', handler: Handler<T>): Unsub {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set())
    this.handlers.get(type)!.add(handler as Handler)
    return () => this.handlers.get(type)?.delete(handler as Handler)
  }

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN
  }

  private emit(type: string, msg: S2CMessage): void {
    this.handlers.get(type)?.forEach(h => h(msg))
  }
}

export const gameSocket = new GameSocketService()
