import type { Direction, FullGameState, GameEvent, PlayerAction, Position, RoomSettings } from './types'

export interface RoomInfo {
  id: string
  hostName: string
  playerCount: number
  maxPlayers: 2 | 3 | 4
  invited: boolean
}

export interface FriendEntry {
  id: string
  username: string
  status: 'pending' | 'accepted'
  direction: 'sent' | 'received'
  online: boolean
}

// ── Client → Server ──────────────────────────────────────────────────────────

export type C2SMessage =
  | { type: 'register';     username: string; password: string }
  | { type: 'login';        username: string; password: string }
  | { type: 'login_token';  token: string }
  | { type: 'logout' }
  | { type: 'auth';         name: string }
  | { type: 'create_room';  settings: RoomSettings }
  | { type: 'join_room';    roomId: string }
  | { type: 'leave_room' }
  | { type: 'start_game' }
  | { type: 'move';         direction: Direction; steps: number }
  | { type: 'move_path';    path: Position[] }
  | { type: 'move_step';    to: Position }
  | { type: 'action';       action: PlayerAction }
  | { type: 'rematch' }
  | { type: 'friend_add';    username: string }
  | { type: 'friend_accept'; fromId: string }
  | { type: 'friend_remove'; friendId: string }
  | { type: 'friend_list' }
  | { type: 'invite_friend'; friendId: string }
  | { type: 'join_room_code'; code: string }

// ── Server → Client ──────────────────────────────────────────────────────────

export type S2CMessage =
  | { type: 'auth_ok';              userId: string; username: string; token: string }
  | { type: 'auth_error';           message: string }
  | { type: 'welcome';              playerId: string }
  | { type: 'room_list';            rooms: RoomInfo[] }
  | { type: 'room_created';         roomId: string }
  | { type: 'room_joined';          roomId: string; hostId: string; settings: RoomSettings; players: Array<{ id: string; name: string }> }
  | { type: 'room_left' }
  | { type: 'game_start';           state: FullGameState; yourPlayerId: string; yourEngineId: string }
  | { type: 'state_update';         state: FullGameState; events: GameEvent[] }
  | { type: 'player_disconnected' }
  | { type: 'friend_list';          friends: FriendEntry[] }
  | { type: 'friend_request';       from: { id: string; username: string } }
  | { type: 'friend_online';        friendId: string }
  | { type: 'friend_offline';       friendId: string }
  | { type: 'room_invite';          roomId: string; hostName: string }
  | { type: 'error';                message: string }
