import type { Direction, FullGameState, GameEvent, PlayerAction, Position } from './types'

export interface RoomInfo {
  id: string
  hostName: string
  playerCount: 1 | 2
}

// ── Client → Server ──────────────────────────────────────────────────────────

export type C2SMessage =
  | { type: 'auth';      name: string }
  | { type: 'create_room' }
  | { type: 'join_room'; roomId: string }
  | { type: 'leave_room' }
  | { type: 'move';      direction: Direction; steps: number }
  | { type: 'move_path'; path: Position[] }
  | { type: 'move_step'; to: Position }
  | { type: 'action';    action: PlayerAction }
  | { type: 'rematch' }

// ── Server → Client ──────────────────────────────────────────────────────────

export type S2CMessage =
  | { type: 'welcome';              playerId: string }
  | { type: 'room_list';            rooms: RoomInfo[] }
  | { type: 'room_created';         roomId: string }
  | { type: 'room_joined';          roomId: string; players: Array<{ id: string; name: string }> }
  | { type: 'room_left' }
  | { type: 'game_start';           state: FullGameState; yourPlayerId: string; yourEngineId: string }
  | { type: 'state_update';         state: FullGameState; events: GameEvent[] }
  | { type: 'opponent_disconnected' }
  | { type: 'error';                message: string }
