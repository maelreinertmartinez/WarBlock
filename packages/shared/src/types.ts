export interface Player {
  id: string
  name: string
}

export type Direction = 'up' | 'down' | 'left' | 'right'

export type CellType = 'empty' | 'trail' | 'wall_item' | 'volcano' | 'portal'

export type ItemType = 'volcano' | 'teleporter' | 'mega_bomb' | 'guided_bomb'

export interface Position {
  row: number
  col: number
}

export interface ItemInventory {
  available: ItemType[]
  used: ItemType[]
}

export interface PlayerState {
  id: string
  name: string
  position: Position
  alive: boolean
  /** 1 = first eliminated this round, null = still alive or won */
  eliminatedOrder: number | null
  items: ItemInventory
}

export type PlayerAction =
  | { type: 'bomb'; direction: Direction }
  | { type: 'wall'; direction: Direction }
  | { type: 'pass' }
  | { type: 'use_volcano'; direction: Direction }
  | { type: 'use_teleporter'; direction: Direction }
  | { type: 'use_mega_bomb'; direction: Direction }
  | { type: 'use_guided_bomb'; direction: Direction }
  | { type: 'move_guided_bomb'; direction: Direction }
  | { type: 'explode_guided_bomb' }

export type GameEvent =
  | { type: 'player_moved'; playerId: string; from: Position; to: Position; trail: Position[] }
  | { type: 'player_eliminated'; playerId: string; reason: 'blocked' | 'bomb' | 'volcano' }
  | { type: 'bomb_fired'; playerId: string; direction: Direction; cells: Position[] }
  | { type: 'wall_placed'; playerId: string; cells: Position[] }
  | { type: 'round_ended'; winnerId: string | null; roundScores: Record<string, number> }
  | { type: 'game_ended'; scores: Record<string, number> }
  | { type: 'volcano_placed'; playerId: string; position: Position }
  | { type: 'volcano_grew'; volcanoId: string; newCells: Position[] }
  | { type: 'volcano_expired'; volcanoId: string }
  | { type: 'player_teleported'; playerId: string; from: Position; to: Position }
  | { type: 'portals_placed'; playerId: string; posA: Position; posB: Position }
  | { type: 'mega_bomb_fired'; playerId: string; direction: Direction; cells: Position[] }
  | { type: 'guided_bomb_placed'; playerId: string; bombId: string; position: Position }
  | { type: 'guided_bomb_moved'; playerId: string; bombId: string; from: Position; to: Position; trail: Position[] }
  | { type: 'guided_bomb_exploded'; bombId: string; cells: Position[] }
  | { type: 'cycle_phase' }

export interface ActiveVolcanoState {
  id: string
  ownerId: string
  center: Position
  radius: number
  cyclesLeft: number
}

export interface ActiveGuidedBombState {
  id: string
  ownerId: string
  position: Position
  turnsLeft: number
}

export interface ActivePortalState {
  id: string
  ownerId: string
  posA: Position
  posB: Position
}

export interface FullGameState {
  id: string
  grid: CellType[][]
  gridSize: number
  players: PlayerState[]
  scores: Record<string, number>
  turnOrder: string[]
  currentPlayerIndex: number
  phase: 'waiting' | 'move' | 'action' | 'finished'
  moveStepsTaken: number
  round: number
  totalRounds: number
  maxSteps: number
  status: 'waiting' | 'running' | 'finished'
  activeVolcanoes: ActiveVolcanoState[]
  activeGuidedBombs: ActiveGuidedBombState[]
  activePortals: ActivePortalState[]
}

export interface RoomSettings {
  maxPlayers: 2 | 3 | 4
  rounds: number
  maxSteps: number
  gridSize: number | 'auto'
  allowedItems: ItemType[]
}

/** Kept for backward compatibility with Phase 0 stubs */
export interface GameState {
  id: string
  players: Player[]
  turn: number
  status: 'waiting' | 'running' | 'finished'
}
