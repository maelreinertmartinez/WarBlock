import type { Direction, FullGameState, GameEvent, PlayerAction, Position, RoomSettings } from './types'

export interface RoomInfo {
  id: string
  hostName: string
  playerCount: number
  maxPlayers: 2 | 3 | 4
}

// ── Client → Server ──────────────────────────────────────────────────────────

export type C2SMessage =
  | { type: 'auth';       name: string }
  | { type: 'create_room'; settings: RoomSettings }
  | { type: 'join_room';  roomId: string }
  | { type: 'leave_room' }
  | { type: 'start_game' }
  | { type: 'move';       direction: Direction; steps: number }
  | { type: 'move_path';  path: Position[] }
  | { type: 'move_step';  to: Position }
  | { type: 'action';     action: PlayerAction }
  | { type: 'rematch' }

// ── Server → Client ──────────────────────────────────────────────────────────

export type S2CMessage =
  | { type: 'welcome';              playerId: string }
  | { type: 'room_list';            rooms: RoomInfo[] }
  | { type: 'room_created';         roomId: string }
  | { type: 'room_joined';          roomId: string; hostId: string; settings: RoomSettings; players: Array<{ id: string; name: string }> }
  | { type: 'room_left' }
  | { type: 'game_start';           state: FullGameState; yourPlayerId: string; yourEngineId: string }
  | { type: 'state_update';         state: FullGameState; events: GameEvent[] }
  | { type: 'player_disconnected' }
  | { type: 'error';                message: string }
