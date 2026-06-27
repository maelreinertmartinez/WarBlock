import { randomUUID } from 'crypto'
import type { WebSocket } from 'ws'
import type { C2SMessage, FriendEntry, GameEvent, RoomInfo, RoomSettings, S2CMessage } from '@warblock/shared'
import { DEFAULT_ROOM_SETTINGS } from '@warblock/shared'
import { GameSession } from './GameSession.js'
import { register, login, verifyToken, logout, type AuthUser } from './auth.js'
import { sendRequest, acceptRequest, removeFriend, getFriendList } from './friends.js'
import { stmts } from './db.js'

interface PlayerSession {
  /** Ephemeral WebSocket-scoped ID (used as engine player ID) */
  id: string
  name: string
  ws: WebSocket
  roomId: string | null
  /** Set after login/register */
  account: AuthUser | null
  token: string | null
}

interface GameRoom {
  id: string
  hostId: string
  settings: RoomSettings
  players: PlayerSession[]
  session: GameSession | null
  /** Persistent account IDs that have been invited */
  invitedAccountIds: Set<string>
}

export class Lobby {
  private players = new Map<WebSocket, PlayerSession>()
  private rooms   = new Map<string, GameRoom>()
  /** Persistent user ID → set of connected WebSockets */
  private onlineAccounts = new Map<string, Set<WebSocket>>()

  // ── Connection lifecycle ──────────────────────────────────────────────────

  addPlayer(ws: WebSocket): void {
    const id = randomUUID()
    const player: PlayerSession = { id, name: 'Joueur', ws, roomId: null, account: null, token: null }
    this.players.set(ws, player)
    this.send(ws, { type: 'welcome', playerId: id })
    this.sendRoomList(ws)
  }

  removePlayer(ws: WebSocket): void {
    const player = this.players.get(ws)
    if (!player) return
    if (player.roomId) this.leaveRoom(player)
    if (player.account) {
      const sockets = this.onlineAccounts.get(player.account.id)
      sockets?.delete(ws)
      if (!sockets?.size) {
        this.onlineAccounts.delete(player.account.id)
        this.notifyFriendsOffline(player.account.id)
      }
    }
    this.players.delete(ws)
  }

  // ── Message routing ───────────────────────────────────────────────────────

  handle(ws: WebSocket, msg: C2SMessage): void {
    const player = this.players.get(ws)
    if (!player) return

    switch (msg.type) {
      case 'register':     this.handleRegister(player, msg.username, msg.password); break
      case 'login':        this.handleLogin(player, msg.username, msg.password); break
      case 'login_token':  this.handleLoginToken(player, msg.token); break
      case 'logout':       this.handleLogout(player); break
      case 'auth':
        player.name = (msg.name || 'Joueur').slice(0, 24).trim()
        this.broadcastRoomList()
        break
      case 'create_room':  this.createRoom(player, msg.settings); break
      case 'join_room':    this.joinRoom(player, msg.roomId); break
      case 'leave_room':   if (player.roomId) this.leaveRoom(player); break
      case 'start_game':   this.hostStartGame(player); break
      case 'friend_add':    this.handleFriendAdd(player, msg.username); break
      case 'friend_accept': this.handleFriendAccept(player, msg.fromId); break
      case 'friend_remove': this.handleFriendRemove(player, msg.friendId); break
      case 'friend_list':   this.handleFriendList(player); break
      case 'invite_friend':  this.handleInviteFriend(player, msg.friendId); break
      case 'join_room_code': this.joinRoom(player, msg.code.toUpperCase()); break
      case 'move':
      case 'move_path':
      case 'move_step':
      case 'action':       this.handleGameMsg(player, msg); break
    }
  }

  // ── Auth ──────────────────────────────────────────────────────────────────

  private handleRegister(player: PlayerSession, username: string, password: string): void {
    try {
      const { token, user } = register(username, password)
      this.attachAccount(player, user, token)
      this.send(player.ws, { type: 'auth_ok', userId: user.id, username: user.username, token })
      this.sendFriendList(player)
    } catch (e) {
      this.send(player.ws, { type: 'auth_error', message: (e as Error).message })
    }
  }

  private handleLogin(player: PlayerSession, username: string, password: string): void {
    try {
      const { token, user } = login(username, password)
      this.attachAccount(player, user, token)
      this.send(player.ws, { type: 'auth_ok', userId: user.id, username: user.username, token })
      this.sendFriendList(player)
      // Notify friends this user came online
      this.notifyFriendsOnline(user.id)
    } catch (e) {
      this.send(player.ws, { type: 'auth_error', message: (e as Error).message })
    }
  }

  private handleLoginToken(player: PlayerSession, token: string): void {
    const user = verifyToken(token)
    if (!user) { this.send(player.ws, { type: 'auth_error', message: 'Session expirée, reconnecte-toi' }); return }
    this.attachAccount(player, user, token)
    this.send(player.ws, { type: 'auth_ok', userId: user.id, username: user.username, token })
    this.sendFriendList(player)
    this.notifyFriendsOnline(user.id)
  }

  private handleLogout(player: PlayerSession): void {
    if (player.token) logout(player.token)
    if (player.account) {
      const sockets = this.onlineAccounts.get(player.account.id)
      sockets?.delete(player.ws)
      if (!sockets?.size) {
        this.onlineAccounts.delete(player.account.id)
        this.notifyFriendsOffline(player.account.id)
      }
    }
    player.account = null
    player.token = null
  }

  private attachAccount(player: PlayerSession, user: AuthUser, token: string): void {
    if (player.account) {
      const prev = this.onlineAccounts.get(player.account.id)
      prev?.delete(player.ws)
    }
    player.account = user
    player.token = token
    player.name = user.username

    if (!this.onlineAccounts.has(user.id)) this.onlineAccounts.set(user.id, new Set())
    this.onlineAccounts.get(user.id)!.add(player.ws)
  }

  // ── Friends ───────────────────────────────────────────────────────────────

  private handleFriendAdd(player: PlayerSession, username: string): void {
    if (!player.account) { this.sendError(player.ws, 'Connecte-toi pour gérer tes amis'); return }
    try {
      const onlineIds = new Set(this.onlineAccounts.keys())
      const list = sendRequest(player.account.id, username, onlineIds)
      this.send(player.ws, { type: 'friend_list', friends: list })
      // Notify the target if online
      const target = stmts.findUserByUsername(username.trim())
      if (target) this.notifyPlayer(target.id, { type: 'friend_request', from: { id: player.account.id, username: player.account.username } })
    } catch (e) {
      this.sendError(player.ws, (e as Error).message)
    }
  }

  private handleFriendAccept(player: PlayerSession, fromId: string): void {
    if (!player.account) { this.sendError(player.ws, 'Non authentifié'); return }
    try {
      const onlineIds = new Set(this.onlineAccounts.keys())
      const list = acceptRequest(player.account.id, fromId, onlineIds)
      this.send(player.ws, { type: 'friend_list', friends: list })
      // Also refresh the other side
      this.sendFriendListToUser(fromId)
    } catch (e) {
      this.sendError(player.ws, (e as Error).message)
    }
  }

  private handleFriendRemove(player: PlayerSession, friendId: string): void {
    if (!player.account) { this.sendError(player.ws, 'Non authentifié'); return }
    const onlineIds = new Set(this.onlineAccounts.keys())
    const list = removeFriend(player.account.id, friendId, onlineIds)
    this.send(player.ws, { type: 'friend_list', friends: list })
    this.sendFriendListToUser(friendId)
  }

  private handleFriendList(player: PlayerSession): void {
    if (!player.account) { this.send(player.ws, { type: 'friend_list', friends: [] }); return }
    this.sendFriendList(player)
  }

  private handleInviteFriend(player: PlayerSession, friendId: string): void {
    if (!player.roomId) { this.sendError(player.ws, "Tu n'es pas dans une salle"); return }
    const room = this.rooms.get(player.roomId)
    if (!room || room.session) return
    if (room.hostId !== player.id) { this.sendError(player.ws, "Seul l'hôte peut inviter"); return }

    room.invitedAccountIds.add(friendId)
    const hostName = player.name
    this.notifyPlayer(friendId, { type: 'room_invite', roomId: room.id, hostName })
    // Also push updated room_list to the invited friend
    this.sendRoomListToUser(friendId)
  }

  private sendFriendList(player: PlayerSession): void {
    if (!player.account) return
    const onlineIds = new Set(this.onlineAccounts.keys())
    const friends = getFriendList(player.account.id, onlineIds)
    this.send(player.ws, { type: 'friend_list', friends })
  }

  private sendFriendListToUser(userId: string): void {
    const sockets = this.onlineAccounts.get(userId)
    if (!sockets) return
    const onlineIds = new Set(this.onlineAccounts.keys())
    const friends = getFriendList(userId, onlineIds)
    for (const ws of sockets) this.send(ws, { type: 'friend_list', friends })
  }

  private notifyFriendsOnline(userId: string): void {
    const onlineIds = new Set(this.onlineAccounts.keys())
    const friends = getFriendList(userId, onlineIds).filter(f => f.status === 'accepted')
    for (const f of friends) this.notifyPlayer(f.id, { type: 'friend_online', friendId: userId })
  }

  private notifyFriendsOffline(userId: string): void {
    const onlineIds = new Set(this.onlineAccounts.keys())
    const friends = getFriendList(userId, onlineIds).filter(f => f.status === 'accepted')
    for (const f of friends) this.notifyPlayer(f.id, { type: 'friend_offline', friendId: userId })
  }

  private notifyPlayer(userId: string, msg: S2CMessage): void {
    const sockets = this.onlineAccounts.get(userId)
    if (!sockets) return
    for (const ws of sockets) this.send(ws, msg)
  }

  // ── Room management ───────────────────────────────────────────────────────

  private createRoom(player: PlayerSession, settings: RoomSettings): void {
    if (player.roomId) this.leaveRoom(player)
    const id = randomUUID().slice(0, 6).toUpperCase()
    const room: GameRoom = { id, hostId: player.id, settings, players: [player], session: null, invitedAccountIds: new Set() }
    this.rooms.set(id, room)
    player.roomId = id
    this.send(player.ws, { type: 'room_created', roomId: id })
    this.send(player.ws, {
      type: 'room_joined', roomId: id, hostId: player.id, settings,
      players: [{ id: player.id, name: player.name }],
    })
    this.broadcastRoomList()
  }

  private joinRoom(player: PlayerSession, roomId: string): void {
    const room = this.rooms.get(roomId)
    if (!room)                                           { this.sendError(player.ws, 'Salle introuvable'); return }
    if (room.players.length >= room.settings.maxPlayers) { this.sendError(player.ws, 'Salle pleine'); return }
    if (room.session)                                    { this.sendError(player.ws, 'Partie déjà commencée'); return }
    if (player.roomId) this.leaveRoom(player)

    room.players.push(player)
    player.roomId = roomId
    this.broadcastRoomState(room)
    this.broadcastRoomList()

    if (room.players.length === room.settings.maxPlayers) this.startGame(room)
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
    if (room.hostId !== player.id) { this.sendError(player.ws, 'Seul le créateur peut lancer la partie'); return }
    if (room.players.length < 2)   { this.sendError(player.ws, 'Il faut au moins 2 joueurs'); return }
    this.startGame(room)
  }

  // ── Game ──────────────────────────────────────────────────────────────────

  private startGame(room: GameRoom): void {
    room.session = new GameSession(room.players.map(p => ({ serverId: p.id, name: p.name })), room.settings)
    const state = room.session.getState()
    for (const p of room.players) {
      this.send(p.ws, { type: 'game_start', state, yourPlayerId: p.id, yourEngineId: room.session.getEngineId(p.id) })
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
      this.sendError(player.ws, 'Pas ton tour')
      return
    }
    try {
      let events: GameEvent[]
      if (msg.type === 'move')           events = room.session.move(player.id, msg.direction, msg.steps)
      else if (msg.type === 'move_path') events = room.session.movePath(player.id, msg.path)
      else if (msg.type === 'move_step') events = room.session.moveStep(player.id, msg.to)
      else                               events = room.session.performAction(player.id, msg.action)
      const state = room.session.getState()
      for (const p of room.players) this.send(p.ws, { type: 'state_update', state, events })
    } catch (e) {
      this.sendError(player.ws, (e as Error).message)
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private broadcastRoomState(room: GameRoom): void {
    const infos = room.players.map(p => ({ id: p.id, name: p.name }))
    for (const p of room.players) {
      this.send(p.ws, { type: 'room_joined', roomId: room.id, hostId: room.hostId, settings: room.settings, players: infos })
    }
  }

  private getRoomListFor(accountId: string | null): RoomInfo[] {
    return Array.from(this.rooms.values())
      .filter(r => r.players.length < r.settings.maxPlayers && !r.session)
      .filter(r => accountId !== null && r.invitedAccountIds.has(accountId))
      .map(r => ({ id: r.id, hostName: r.players[0]?.name ?? '?', playerCount: r.players.length, maxPlayers: r.settings.maxPlayers, invited: true }))
  }

  sendRoomList(ws: WebSocket): void {
    const player = this.players.get(ws)
    if (!player) return
    this.send(ws, { type: 'room_list', rooms: this.getRoomListFor(player.account?.id ?? null) })
  }

  private sendRoomListToUser(accountId: string): void {
    const sockets = this.onlineAccounts.get(accountId)
    if (!sockets) return
    const rooms = this.getRoomListFor(accountId)
    for (const ws of sockets) {
      const p = this.players.get(ws)
      if (p && !p.roomId) this.send(ws, { type: 'room_list', rooms })
    }
  }

  private broadcastRoomList(): void {
    for (const [ws, p] of this.players) {
      if (!p.roomId) this.send(ws, { type: 'room_list', rooms: this.getRoomListFor(p.account?.id ?? null) })
    }
  }

  private send(ws: WebSocket, msg: S2CMessage): void {
    if (ws.readyState === 1) ws.send(JSON.stringify(msg))
  }

  private sendError(ws: WebSocket, message: string): void {
    this.send(ws, { type: 'error', message })
  }
}
