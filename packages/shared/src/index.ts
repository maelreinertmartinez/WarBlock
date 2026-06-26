export * from './types'
export * from './constants'
export * from './protocol'

// Phase 4 constants — defined here to ensure they're picked up by Vite's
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
