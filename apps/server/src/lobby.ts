import { randomUUID } from 'crypto'
import type { WebSocket } from 'ws'
import type { C2SMessage, GameEvent, RoomInfo, S2CMessage } from '@warblock/shared'
import { GameSession } from './GameSession.js'

interface PlayerSession {
  id: string
  name: string
  ws: WebSocket
  roomId: string | null
}

interface GameRoom {
  id: string
  hostId: string
  maxPlayers: 2 | 3 | 4
  players: PlayerSession[]
  session: GameSession | null
}

export class Lobby {
  private players = new Map<WebSocket, PlayerSession>()
  private rooms   = new Map<string, GameRoom>()

  // ── Connection lifecycle ──────────────────────────────────────────────────

  addPlayer(ws: WebSocket): void {
    const id = randomUUID()
    const player: PlayerSession = { id, name: 'Joueur', ws, roomId: null }
    this.players.set(ws, player)
    this.send(ws, { type: 'welcome', playerId: id })
    this.sendRoomList(ws)
  }

  removePlayer(ws: WebSocket): void {
    const player = this.players.get(ws)
    if (!player) return
    if (player.roomId) this.leaveRoom(player)
    this.players.delete(ws)
  }

  // ── Message routing ───────────────────────────────────────────────────────

  handle(ws: WebSocket, msg: C2SMessage): void {
    const player = this.players.get(ws)
    if (!player) return

    switch (msg.type) {
      case 'auth':
        player.name = (msg.name || 'Joueur').slice(0, 24).trim()
        this.broadcastRoomList()
        break
      case 'create_room':  this.createRoom(player, msg.maxPlayers ?? 2); break
      case 'join_room':    this.joinRoom(player, msg.roomId); break
      case 'leave_room':   if (player.roomId) this.leaveRoom(player); break
      case 'start_game':   this.hostStartGame(player); break
      case 'move':
      case 'move_path':
      case 'move_step':
      case 'action':       this.handleGameMsg(player, msg); break
    }
  }

  // ── Room management ───────────────────────────────────────────────────────

  private createRoom(player: PlayerSession, maxPlayers: 2 | 3 | 4): void {
    if (player.roomId) this.leaveRoom(player)
    const id = randomUUID().slice(0, 6).toUpperCase()
    const room: GameRoom = { id, hostId: player.id, maxPlayers, players: [player], session: null }
    this.rooms.set(id, room)
    player.roomId = id
    this.send(player.ws, { type: 'room_created', roomId: id })
    this.send(player.ws, {
      type: 'room_joined',
      roomId: id,
      hostId: player.id,
      maxPlayers,
      players: [{ id: player.id, name: player.name }],
    })
    this.broadcastRoomList()
  }

  private joinRoom(player: PlayerSession, roomId: string): void {
    const room = this.rooms.get(roomId)
    if (!room)                                  { this.send(player.ws, { type: 'error', message: 'Salle introuvable' }); return }
    if (room.players.length >= room.maxPlayers) { this.send(player.ws, { type: 'error', message: 'Salle pleine' }); return }
    if (room.session)                           { this.send(player.ws, { type: 'error', message: 'Partie déjà commencée' }); return }
    if (player.roomId) this.leaveRoom(player)

    room.players.push(player)
    player.roomId = roomId
    this.broadcastRoomState(room)
    this.broadcastRoomList()

    if (room.players.length === room.maxPlayers) this.startGame(room)
  }

  private leaveRoom(player: PlayerSession): void {
    const room = this.rooms.get(player.roomId!)
    if (!room) { player.roomId = null; return }

    room.players = room.players.filter(p => p !== player)
    player.roomId = null
    this.send(player.ws, { type: 'room_left' })

    if (room.players.length === 0) {
      this.rooms.delete(room.id)
    } else {
      // Transfer host if needed
      if (room.hostId === player.id) room.hostId = room.players[0]!.id
      this.broadcastRoomState(room)
      for (const p of room.players) this.send(p.ws, { type: 'player_disconnected' })
    }
    this.broadcastRoomList()
  }

  private hostStartGame(player: PlayerSession): void {
    if (!player.roomId) return
    const room = this.rooms.get(player.roomId)
    if (!room || room.session) return
    if (room.hostId !== player.id) { this.send(player.ws, { type: 'error', message: 'Seul le créateur peut lancer la partie' }); return }
    if (room.players.length < 2)   { this.send(player.ws, { type: 'error', message: 'Il faut au moins 2 joueurs' }); return }
    this.startGame(room)
  }

  // ── Game ──────────────────────────────────────────────────────────────────

  private startGame(room: GameRoom): void {
    room.session = new GameSession(room.players.map(p => ({ serverId: p.id, name: p.name })))
    const state = room.session.getState()
    for (const p of room.players) {
      this.send(p.ws, {
        type: 'game_start',
        state,
        yourPlayerId: p.id,
        yourEngineId: room.session.getEngineId(p.id),
      })
    }
    this.broadcastRoomList()
  }

  private handleGameMsg(
    player: PlayerSession,
    msg: Extract<C2SMessage, { type: 'move' | 'move_path' | 'move_step' | 'action' }>,
  ): void {
    if (!player.roomId) return
    const room = this.rooms.get(player.roomId)
    if (!room?.session) return
    if (!room.session.isCurrentTurn(player.id)) {
      this.send(player.ws, { type: 'error', message: 'Pas ton tour' })
      return
    }
    try {
      let events: GameEvent[]
      if (msg.type === 'move') {
        events = room.session.move(player.id, msg.direction, msg.steps)
      } else if (msg.type === 'move_path') {
        events = room.session.movePath(player.id, msg.path)
      } else if (msg.type === 'move_step') {
        events = room.session.moveStep(player.id, msg.to)
      } else {
        events = room.session.performAction(player.id, msg.action)
      }
      const state = room.session.getState()
      for (const p of room.players) this.send(p.ws, { type: 'state_update', state, events })
    } catch (e) {
      this.send(player.ws, { type: 'error', message: (e as Error).message })
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private broadcastRoomState(room: GameRoom): void {
    const infos = room.players.map(p => ({ id: p.id, name: p.name }))
    for (const p of room.players) {
      this.send(p.ws, {
        type: 'room_joined',
        roomId: room.id,
        hostId: room.hostId,
        maxPlayers: room.maxPlayers,
        players: infos,
      })
    }
  }

  private getRoomList(): RoomInfo[] {
    return Array.from(this.rooms.values())
      .filter(r => r.players.length < r.maxPlayers && !r.session)
      .map(r => ({
        id: r.id,
        hostName: r.players[0]?.name ?? '?',
        playerCount: r.players.length,
        maxPlayers: r.maxPlayers,
      }))
  }

  sendRoomList(ws: WebSocket): void {
    this.send(ws, { type: 'room_list', rooms: this.getRoomList() })
  }

  private broadcastRoomList(): void {
    const rooms = this.getRoomList()
    for (const [, p] of this.players) {
      if (!p.roomId) this.send(p.ws, { type: 'room_list', rooms })
    }
  }

  private send(ws: WebSocket, msg: S2CMessage): void {
    if (ws.readyState === 1 /* OPEN */) ws.send(JSON.stringify(msg))
  }
}
