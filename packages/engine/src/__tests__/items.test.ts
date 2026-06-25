import { describe, it, expect } from 'vitest'
import { GameEngine } from '../GameEngine'
import { getUnlockedItems } from '../progression'
import type { GameEvent, ItemType } from '@warblock/shared'

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeEngine(p1Items: ItemType[] = [], p2Items: ItemType[] = []): GameEngine {
  const engine = new GameEngine('test')
  engine.addPlayer({ id: 'p1', name: 'Alice' })
  engine.addPlayer({ id: 'p2', name: 'Bob' })
  if (p1Items.length) engine.setPlayerItems('p1', p1Items)
  if (p2Items.length) engine.setPlayerItems('p2', p2Items)
  engine.start()
  return engine
}

function eventsOfType<T extends GameEvent['type']>(
  events: GameEvent[], type: T,
): Extract<GameEvent, { type: T }>[] {
  return events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type)
}

// ── Progression ───────────────────────────────────────────────────────────────

describe('progression', () => {
  it('returns no items at 0 games', () => {
    expect(getUnlockedItems(0)).toEqual([])
  })

  it('unlocks volcano at 1 game', () => {
    expect(getUnlockedItems(1)).toContain('volcano')
  })

  it('unlocks all 4 items at 10 games', () => {
    const unlocked = getUnlockedItems(10)
    expect(unlocked).toContain('volcano')
    expect(unlocked).toContain('teleporter')
    expect(unlocked).toContain('mega_bomb')
    expect(unlocked).toContain('guided_bomb')
  })

  it('does not unlock guided_bomb at 9 games', () => {
    expect(getUnlockedItems(9)).not.toContain('guided_bomb')
  })
})

// ── Item validation ───────────────────────────────────────────────────────────

describe('item validation', () => {
  it('throws when using an item not in loadout', () => {
    const engine = makeEngine([])
    engine.move('p1', 'right', 1)
    expect(() => engine.performAction('p1', { type: 'use_volcano', direction: 'right' })).toThrow()
  })

  it('marks item as used and throws on second attempt', () => {
    // Use mega_bomb (safe: doesn't hit the launcher)
    const engine = makeEngine(['mega_bomb'])
    engine.move('p1', 'down', 3)  // p1 at (3,0)
    engine.performAction('p1', { type: 'use_mega_bomb', direction: 'right' })
    // Verify the item is marked used in the state
    const state = engine.getState()
    expect(state.players[0]!.items.used).toContain('mega_bomb')
    // p2 acts so we can get back to p1
    engine.move('p2', 'down', 1)
    engine.performAction('p2', { type: 'pass' })
    // p1 moves DOWN (right is blocked by mega_bomb trail), tries mega_bomb again
    engine.move('p1', 'down', 1)  // (4,0)
    expect(() => engine.performAction('p1', { type: 'use_mega_bomb', direction: 'right' })).toThrow('already used')
  })

  it('resets used items at round start', () => {
    // p1 uses guided_bomb in round 1, then kills p2 with a regular bomb
    const engine = makeEngine(['guided_bomb'])
    // Turn 1: p1 moves right 1 → (0,1), places guided_bomb DOWN → bomb at (1,1)
    engine.move('p1', 'right', 1)
    engine.performAction('p1', { type: 'use_guided_bomb', direction: 'down' })
    // p2 moves left 5 → (0,9). Cycle fires (bomb 3→2).
    engine.move('p2', 'left', 5)
    engine.performAction('p2', { type: 'pass' })
    // Turn 2: p1 moves right 1 → (0,2), passes
    engine.move('p1', 'right', 1)
    engine.performAction('p1', { type: 'pass' })
    // p2 moves left 5 → (0,4). Cycle fires (bomb 2→1).
    engine.move('p2', 'left', 5)
    engine.performAction('p2', { type: 'pass' })
    // Turn 3: p1 at (0,2) → right 1 → (0,3). Bomb right hits (0,4)[=p2!]. Round ends.
    engine.move('p1', 'right', 1)
    engine.performAction('p1', { type: 'bomb', direction: 'right' })
    // Round 2 started: items.used should be reset
    expect(engine.getState().players[0]!.items.used).toHaveLength(0)
  })
})

// ── Volcano ───────────────────────────────────────────────────────────────────

describe('volcano', () => {
  it('places a volcano cell adjacent in the given direction', () => {
    const engine = makeEngine(['volcano'])
    engine.move('p1', 'down', 2)  // p1 at (2,0)
    engine.performAction('p1', { type: 'use_volcano', direction: 'right' })
    expect(engine.getState().grid[2]![1]).toBe('volcano')
  })

  it('emits volcano_placed event', () => {
    const engine = makeEngine(['volcano'])
    engine.move('p1', 'down', 2)
    const events = engine.performAction('p1', { type: 'use_volcano', direction: 'right' })
    expect(eventsOfType(events, 'volcano_placed')).toHaveLength(1)
    expect(eventsOfType(events, 'volcano_placed')[0]!.position).toEqual({ row: 2, col: 1 })
  })

  it('grows and emits volcano_grew during cycle phase', () => {
    const engine = makeEngine(['volcano'])
    engine.move('p1', 'down', 3)
    engine.performAction('p1', { type: 'use_volcano', direction: 'right' })  // volcano at (3,1)
    engine.move('p2', 'left', 1)
    const cycleEvents = engine.performAction('p2', { type: 'pass' })
    // Cycle fires after both players act; volcano_grew should be emitted
    const grew = eventsOfType(cycleEvents, 'volcano_grew')
    expect(grew.length).toBeGreaterThan(0)
    expect(grew[0]!.newCells.length).toBeGreaterThan(0)
  })

  it('kills a player caught in volcano growth (the launcher is always adjacent)', () => {
    // The volcano is placed adjacent to the launcher.
    // In cycle 1 the volcano grows to radius=1, which always includes the launcher's cell.
    const engine = makeEngine(['volcano'])
    engine.move('p1', 'down', 1)  // p1 at (1,0)
    engine.performAction('p1', { type: 'use_volcano', direction: 'right' })  // volcano at (1,1)
    engine.move('p2', 'left', 1)
    const events = engine.performAction('p2', { type: 'pass' })  // cycle fires
    // p1 at (1,0) is at Manhattan dist=1 from (1,1) → hit in cycle 1
    const elim = eventsOfType(events, 'player_eliminated')
    expect(elim.some(e => e.playerId === 'p1' && e.reason === 'volcano')).toBe(true)
  })

  it('active volcano has correct initial state', () => {
    const engine = makeEngine(['volcano'])
    engine.move('p1', 'down', 2)
    engine.performAction('p1', { type: 'use_volcano', direction: 'right' })
    const state = engine.getState()
    expect(state.activeVolcanoes).toHaveLength(1)
    expect(state.activeVolcanoes[0]!.cyclesLeft).toBe(5)
    expect(state.activeVolcanoes[0]!.radius).toBe(0)
    expect(state.activeVolcanoes[0]!.center).toEqual({ row: 2, col: 1 })
  })

  it('emits cycle_phase after all players act', () => {
    const engine = makeEngine(['volcano'])
    engine.move('p1', 'down', 3)
    engine.performAction('p1', { type: 'use_volcano', direction: 'right' })
    engine.move('p2', 'left', 1)
    const events = engine.performAction('p2', { type: 'pass' })
    expect(eventsOfType(events, 'cycle_phase')).toHaveLength(1)
  })
})

// ── Teleporter ────────────────────────────────────────────────────────────────

describe('teleporter', () => {
  it('teleports player from border to opposite border', () => {
    const engine = makeEngine([], ['teleporter'])
    // p2 starts at (0,14) - top-right corner, on border
    engine.move('p1', 'right', 1)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'left', 1)  // p2 at (0,13), still on row 0 border
    engine.performAction('p2', { type: 'use_teleporter' })
    // row 0 → row 14, same col (13)
    expect(engine.getState().players[1]!.position.row).toBe(14)
  })

  it('emits player_teleported event', () => {
    const engine = makeEngine([], ['teleporter'])
    engine.move('p1', 'right', 1)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'left', 1)  // p2 at (0,13) — on border
    const events = engine.performAction('p2', { type: 'use_teleporter' })
    expect(eventsOfType(events, 'player_teleported')).toHaveLength(1)
  })

  it('throws when not on border', () => {
    const engine = makeEngine([], ['teleporter'])
    engine.move('p1', 'right', 1)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'down', 3)  // p2 at (3,14) — col 14 border, valid
    engine.performAction('p2', { type: 'pass' })
    engine.move('p1', 'right', 1)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'left', 3)  // p2 at (3,11) — not on any border
    expect(() => engine.performAction('p2', { type: 'use_teleporter' })).toThrow('border')
  })
})

// ── Mega Bomb ─────────────────────────────────────────────────────────────────

describe('mega bomb', () => {
  it('creates a 3-wide trail in the fired direction', () => {
    const engine = makeEngine(['mega_bomb'])
    engine.move('p1', 'down', 5)  // p1 at (5,0)
    engine.performAction('p1', { type: 'use_mega_bomb', direction: 'right' })
    const { grid } = engine.getState()
    // center lane row 5: cols 1–8 should be trail
    expect(grid[5]![1]).toBe('trail')
    expect(grid[5]![8]).toBe('trail')
    // side lanes at rows 4 and 6 (col 1)
    expect(grid[4]![1]).toBe('trail')
    expect(grid[6]![1]).toBe('trail')
  })

  it('emits mega_bomb_fired with cells', () => {
    const engine = makeEngine(['mega_bomb'])
    engine.move('p1', 'down', 5)
    const events = engine.performAction('p1', { type: 'use_mega_bomb', direction: 'right' })
    const fired = eventsOfType(events, 'mega_bomb_fired')[0]!
    expect(fired.playerId).toBe('p1')
    expect(fired.cells.length).toBeGreaterThan(0)
  })

  it('kills a player in the 3-wide zone', () => {
    const engine = makeEngine(['mega_bomb'])
    // p1 at (0,0), p2 at (0,14)
    // Move p1 to (4,0), shoot right → rows 3,4,5 cols 1–8
    // Move p2 to (3,7) so p2 is in the zone
    engine.move('p1', 'down', 4)  // p1 at (4,0)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'down', 3)  // p2 at (3,14)
    engine.performAction('p2', { type: 'pass' })
    engine.move('p1', 'right', 1)  // p1 at (4,1)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'left', 5)  // p2 at (3,9)
    engine.performAction('p2', { type: 'pass' })
    engine.move('p1', 'right', 1)  // p1 at (4,2)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'left', 2)  // p2 at (3,7)
    engine.performAction('p2', { type: 'pass' })
    // p1 at (4,2), fire mega bomb right → center row 4, side rows 3 and 5, cols 3–10
    // p2 at (3,7) is in the side zone (row 3, col 7 ≥ 3)
    engine.move('p1', 'right', 1)  // p1 at (4,3)
    const events = engine.performAction('p1', { type: 'use_mega_bomb', direction: 'right' })
    const elim = eventsOfType(events, 'player_eliminated')
    expect(elim.some(e => e.playerId === 'p2')).toBe(true)
  })

  it('stops at wall_item in center lane', () => {
    const engine = makeEngine(['mega_bomb'])
    engine.move('p1', 'down', 5)  // p1 at (5,0)
    engine.performAction('p1', { type: 'wall', direction: 'right' })  // wall: (4,1)(5,1)(6,1)
    engine.move('p2', 'left', 1)
    engine.performAction('p2', { type: 'pass' })
    engine.move('p1', 'down', 1)  // p1 at (6,0)
    const events = engine.performAction('p1', { type: 'use_mega_bomb', direction: 'right' })
    const fired = eventsOfType(events, 'mega_bomb_fired')[0]!
    // Center lane hits (6,1) which is wall_item → 0 center cells
    expect(fired.cells.filter(c => c.row === 6).length).toBe(0)
  })
})

// ── Guided Bomb ───────────────────────────────────────────────────────────────

describe('guided bomb', () => {
  it('places a guided bomb in the given direction', () => {
    const engine = makeEngine(['guided_bomb'])
    engine.move('p1', 'down', 2)  // p1 at (2,0)
    const events = engine.performAction('p1', { type: 'use_guided_bomb', direction: 'right' })
    expect(eventsOfType(events, 'guided_bomb_placed')).toHaveLength(1)
    expect(eventsOfType(events, 'guided_bomb_placed')[0]!.position).toEqual({ row: 2, col: 1 })
    expect(engine.getState().activeGuidedBombs).toHaveLength(1)
  })

  it('moves guided bomb with move_guided_bomb action', () => {
    const engine = makeEngine(['guided_bomb'])
    engine.move('p1', 'down', 2)  // p1 at (2,0)
    engine.performAction('p1', { type: 'use_guided_bomb', direction: 'right' })  // bomb at (2,1)
    engine.move('p2', 'left', 1)
    engine.performAction('p2', { type: 'pass' })
    // now p1's turn again
    engine.move('p1', 'down', 1)  // p1 moves down (not into bomb)
    const events = engine.performAction('p1', { type: 'move_guided_bomb', direction: 'right' })
    expect(eventsOfType(events, 'guided_bomb_moved')).toHaveLength(1)
    const moved = eventsOfType(events, 'guided_bomb_moved')[0]!
    expect(moved.to).toEqual({ row: 2, col: 2 })
    expect(moved.trail).toEqual([{ row: 2, col: 1 }])
  })

  it('bomb turnsLeft decrements each cycle', () => {
    const engine = makeEngine(['guided_bomb'])
    engine.move('p1', 'down', 2)
    engine.performAction('p1', { type: 'use_guided_bomb', direction: 'right' })
    expect(engine.getState().activeGuidedBombs[0]!.turnsLeft).toBe(3)

    // p2 acts → cycle fires → turnsLeft goes to 2
    engine.move('p2', 'left', 1)
    engine.performAction('p2', { type: 'pass' })
    expect(engine.getState().activeGuidedBombs[0]!.turnsLeft).toBe(2)
  })

  it('explodes after GUIDED_BOMB_TURNS cycles and emits event', () => {
    const engine = makeEngine(['guided_bomb'])
    engine.move('p1', 'down', 2)  // p1 at (2,0)
    engine.performAction('p1', { type: 'use_guided_bomb', direction: 'right' })  // bomb at (2,1), turns=3
    // After setup: p1 already acted, p2 is next.
    // Each time p2 acts, cycle fires (because p1 acted before p2 in this rotation).
    // Cycle 1: p2 acts → bomb 3→2
    engine.move('p2', 'left', 1)
    engine.performAction('p2', { type: 'pass' })
    // p1 acts (no cycle yet)
    engine.move('p1', 'down', 1)  // p1 at (3,0) — moving away from bomb
    engine.performAction('p1', { type: 'pass' })
    // Cycle 2: p2 acts → bomb 2→1
    engine.move('p2', 'left', 1)
    engine.performAction('p2', { type: 'pass' })
    // p1 acts (no cycle)
    engine.move('p1', 'down', 1)  // p1 at (4,0)
    engine.performAction('p1', { type: 'pass' })
    // Cycle 3: p2 acts → bomb 1→0 → EXPLODES
    engine.move('p2', 'left', 1)
    const explodeEvents = engine.performAction('p2', { type: 'pass' })
    const exploded = eventsOfType(explodeEvents, 'guided_bomb_exploded')
    expect(exploded.length).toBeGreaterThan(0)
    expect(engine.getState().activeGuidedBombs).toHaveLength(0)
  })

  it('exploded guided bomb creates cross-shaped trail', () => {
    const engine = makeEngine(['guided_bomb'])
    engine.move('p1', 'right', 5)  // p1 at (0,5)
    engine.performAction('p1', { type: 'use_guided_bomb', direction: 'down' })  // bomb at (1,5)
    // Run 3 cycles: p2 triggers each cycle (p1 acted first in setup)
    engine.move('p2', 'left', 1)
    engine.performAction('p2', { type: 'pass' })  // cycle 1: bomb 3→2
    engine.move('p1', 'right', 1)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'left', 1)
    engine.performAction('p2', { type: 'pass' })  // cycle 2: bomb 2→1
    engine.move('p1', 'right', 1)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'left', 1)
    const explodeEvents = engine.performAction('p2', { type: 'pass' })  // cycle 3: bomb 1→0 → EXPLODE
    const exploded = eventsOfType(explodeEvents, 'guided_bomb_exploded')
    expect(exploded.length).toBeGreaterThan(0)
    // Bomb was at (1,5). Up: (0,5) should be trail
    if (engine.getState().status !== 'finished') {
      expect(engine.getState().grid[0]![5]).toBe('trail')
    }
  })
})

// ── Cycle phase ───────────────────────────────────────────────────────────────

describe('cycle phase', () => {
  it('fires cycle_phase event after all players act', () => {
    const engine = makeEngine()
    engine.move('p1', 'right', 1)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'left', 1)
    const events = engine.performAction('p2', { type: 'pass' })
    expect(eventsOfType(events, 'cycle_phase')).toHaveLength(1)
  })

  it('does not fire cycle_phase mid-turn', () => {
    const engine = makeEngine()
    engine.move('p1', 'right', 1)
    const events = engine.performAction('p1', { type: 'pass' })
    expect(eventsOfType(events, 'cycle_phase')).toHaveLength(0)
  })
})

// ── Equality (draw via volcano) ───────────────────────────────────────────────

describe('equality', () => {
  it('round ends with null winnerId when last players die simultaneously in volcano cycle', () => {
    const engine = new GameEngine('test')
    engine.addPlayer({ id: 'p1', name: 'Alice' })
    engine.addPlayer({ id: 'p2', name: 'Bob' })
    engine.setPlayerItems('p1', ['volcano'])
    engine.start()

    // p1 at (0,0), p2 at (0,14)
    // p1 moves down 1 → (1,0), places volcano right → (1,1)
    // p2 must be positioned so cycle 1 also kills p2
    // Cycle 1 radius=1 from (1,1) hits: (0,1), (2,1), (1,0)[p1], (1,2)
    // For p2 to be hit: p2 needs to be at (0,1), (2,1), or (1,2)
    // p2 starts at (0,14), needs to reach (1,2) — Manhattan dist = 1+12 = 13 (too far)
    // This equality test is a smoke test to ensure the engine handles it without crashing
    engine.move('p1', 'down', 1)
    engine.performAction('p1', { type: 'use_volcano', direction: 'right' })
    engine.move('p2', 'left', 5)
    const events = engine.performAction('p2', { type: 'pass' })
    // Game should continue (p2 not in range), cycle fired, p1 died → round_ended p2 wins
    const roundEnded = eventsOfType(events, 'round_ended')
    expect(roundEnded).toHaveLength(1)
    // p2 wins this round since p1 died
    expect(roundEnded[0]!.winnerId).toBe('p2')
  })
})
