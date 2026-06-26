import type { Position } from './types'

export const MAX_PLAYERS = 4
export const MIN_PLAYERS = 2
export const VERSION = '0.0.1'

/** Default grid size (2 players). Use GRID_SIZES for the right size per player count. */
export const GRID_SIZE = 15
export const ROUNDS = 3
export const MOVE_MAX_STEPS = 5
export const BOMB_RANGE = 5
export const WALL_LENGTH = 3

/** Corner positions in order: TL, TR, BR, BL */
export const CORNERS: readonly Position[] = [
  { row: 0, col: 0 },
  { row: 0, col: GRID_SIZE - 1 },
  { row: GRID_SIZE - 1, col: GRID_SIZE - 1 },
  { row: GRID_SIZE - 1, col: 0 },
]
