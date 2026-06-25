import { createServer } from 'http'
import { WebSocketServer } from 'ws'
import type { C2SMessage } from '@warblock/shared'
import { Lobby } from './lobby.js'

const PORT = parseInt(process.env.PORT ?? '3001', 10)

const http = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ status: 'ok', uptime: process.uptime() }))
    return
  }
  res.writeHead(404)
  res.end()
})

const wss = new WebSocketServer({ server: http })
const lobby = new Lobby()

wss.on('connection', (ws) => {
  lobby.addPlayer(ws)

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data.toString()) as C2SMessage
      lobby.handle(ws, msg)
    } catch {
      // ignore malformed messages
    }
  })

  ws.on('close', () => lobby.removePlayer(ws))
  ws.on('error', ()  => ws.terminate())
})

http.listen(PORT, () => {
  console.log(`WarBlock server listening on :${PORT}`)
})

export function createApp() {
  return { version: '0.0.1', start: () => {} }
}
