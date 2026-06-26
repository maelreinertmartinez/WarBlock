export * from './types'
export * from './constants'
export * from './protocol'

// Phase 4+ constants — defined here to ensure they're picked up by Vite's
// static analysis of this alias entry point.
export const MEGA_BOMB_LENGTH = 8
export const VOLCANO_CYCLES = 5
export const GUIDED_BOMB_TURNS = 10
export const ITEM_UNLOCK_TIERS = [
  { gamesNeeded: 1, items: ['volcano' as const] },
  { gamesNeeded: 3, items: ['teleporter' as const] },
  { gamesNeeded: 6, items: ['mega_bomb' as const] },
  { gamesNeeded: 10, items: ['guided_bomb' as const] },
] as const

import type { ItemType, RoomSettings } from './types'
export type { RoomSettings }

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  maxPlayers: 2,
  rounds: 3,
  maxSteps: 5,
  gridSize: 'auto',
  allowedItems: ['volcano', 'teleporter', 'mega_bomb', 'guided_bomb'] as ItemType[],
}

export const GRID_SIZES: Record<number, number> = { 2: 15, 3: 19, 4: 21 }

export function cornersForSize(size: number): Array<{ row: number; col: number }> {
  return [
    { row: 0, col: 0 },
    { row: 0, col: size - 1 },
    { row: size - 1, col: size - 1 },
    { row: size - 1, col: 0 },
  ]
}
