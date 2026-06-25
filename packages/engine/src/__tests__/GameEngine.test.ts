import { describe, it, expect } from 'vitest'
import { GameEngine } from '../GameEngine'
import type { GameEvent } from '@warblock/shared'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeEngine(playerCount = 2): GameEngine {
  const engine = new GameEngine('test')
  const names = ['Alice', 'Bob', 'Carol', 'Dave']
  for (let i = 0; i < playerCount; i++) {
    engine.addPlayer({ id: `p${i + 1}`, name: names[i]! })
  }
  engine.start()
  return engine
}

function eventsOfType<T extends GameEvent['type']>(
  events: GameEvent[],
  type: T,
): Extract<GameEvent, { type: T }>[] {
  return events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type)
}

/**
 * 2-player setup that ends round 1 with p1 winning via bomb.
 * Positions after turn 1:
 *   p1: (0,5) → moves right 1 → (0,6), fires right
 *   bomb hits (0,7)(0,8)(0,9)(0,10)(0,11), p2 is at (0,9).
 * Returns the events from the killing action.
 */
function killP2(engine: GameEngine): GameEvent[] {
  // Turn 1: both players advance toward the centre
  engine.move('p1', 'right', 5)   // p1: (0,0) → (0,5)
  engine.performAction('p1', { type: 'pass' })
  engine.move('p2', 'left', 5)    // p2: (0,14) → (0,9)
  engine.performAction('p2', { type: 'pass' })
  // Turn 2: p1 moves 1 more right then bombs right; p2 is at (0,9)
  engine.move('p1', 'right', 1)   // p1: (0,5) → (0,6)
  return engine.performAction('p1', { type: 'bomb', direction: 'right' })
  // bomb from (0,6) right: (0,7)(0,8)(0,9)(0,10)(0,11) → p2 at (0,9) eliminated
}

// ---------------------------------------------------------------------------
// Basic lifecycle (Phase 0 compat)
// ---------------------------------------------------------------------------

describe('lifecycle', () => {
  it('initialises in waiting status', () => {
    expect(new GameEngine('g').getState().status).toBe('waiting')
  })

  it('adds a player', () => {
    const engine = new GameEngine('g')
    engine.addPlayer({ id: 'p1', name: 'Alice' })
    expect(engine.getState().players).toHaveLength(1)
  })

  it('throws when starting with fewer than 2 players', () => {
    const engine = new GameEngine('g')
    engine.addPlayer({ id: 'p1', name: 'Alice' })
    expect(() => engine.start()).toThrow()
  })

  it('transitions to running on start', () => {
    expect(makeEngine(2).getState().status).toBe('running')
  })

  it('throws when adding more than 4 players', () => {
    const engine = new GameEngine('g')
    for (let i = 0; i < 4; i++) engine.addPlayer({ id: `p${i}`, name: `P${i}` })
    expect(() => engine.addPlayer({ id: 'p5', name: 'Extra' })).toThrow()
  })

  it('throws when adding a player after start', () => {
    expect(() => makeEngine(2).addPlayer({ id: 'p3', name: 'Carol' })).toThrow()
  })
})

// ---------------------------------------------------------------------------
// Initial state & grid
// ---------------------------------------------------------------------------

describe('initial state', () => {
  it('places players at the four corners', () => {
    const { players } = makeEngine(4).getState()
    expect(players[0]!.position).toEqual({ row: 0,  col: 0  })
    expect(players[1]!.position).toEqual({ row: 0,  col: 14 })
    expect(players[2]!.position).toEqual({ row: 14, col: 14 })
    expect(players[3]!.position).toEqual({ row: 14, col: 0  })
  })

  it('creates a 15×15 empty grid', () => {
    const { grid, gridSize } = makeEngine(2).getState()
    expect(gridSize).toBe(15)
    expect(grid).toHaveLength(15)
    expect(grid[0]).toHaveLength(15)
    expect(grid.every(row => row.every(c => c === 'empty'))).toBe(true)
  })

  it('sets phase to move and round to 1', () => {
    const state = makeEngine(2).getState()
    expect(state.phase).toBe('move')
    expect(state.round).toBe(1)
  })
})

// ---------------------------------------------------------------------------
// Movement
// ---------------------------------------------------------------------------

describe('movement', () => {
  it('moves the player and leaves a trail behind', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'right', 3)
    const { grid, players } = engine.getState()
    expect(players[0]!.position).toEqual({ row: 0, col: 3 })
    expect(grid[0]![0]).toBe('trail')
    expect(grid[0]![1]).toBe('trail')
    expect(grid[0]![2]).toBe('trail')
    expect(grid[0]![3]).toBe('empty')   // current position, not yet trail
  })

  it('returns a player_moved event with correct data', () => {
    const engine = makeEngine(2)
    const events = engine.move('p1', 'right', 2)
    const moved = eventsOfType(events, 'player_moved')[0]!
    expect(moved.playerId).toBe('p1')
    expect(moved.from).toEqual({ row: 0, col: 0 })
    expect(moved.to).toEqual({ row: 0, col: 2 })
    expect(moved.trail).toEqual([{ row: 0, col: 0 }, { row: 0, col: 1 }])
  })

  it('stops early at a trail wall', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'right', 3)   // p1 → (0,3); trail at cols 0-2
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'left', 3)    // p2 → (0,11); trail at cols 12-14
    engine.performAction('p2', { type: 'pass' })
    engine.move('p1', 'right', 3)   // (0,3) → (0,6)
    expect(engine.getState().players[0]!.position).toEqual({ row: 0, col: 6 })
  })

  it('stops before the grid boundary', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'right', 5)   // (0,0) → (0,5)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'down', 1)    // p2 leaves trail at (0,14) → (1,14)
    engine.performAction('p2', { type: 'pass' })
    engine.move('p1', 'right', 5)   // (0,5) → (0,10)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'down', 1)
    engine.performAction('p2', { type: 'pass' })
    engine.move('p1', 'right', 5)
    // (0,10): tries (0,11)(0,12)(0,13)(0,14); (0,14) is trail from p2 → stops at (0,13)
    expect(engine.getState().players[0]!.position.col).toBe(13)
  })

  it('throws when steps is 0', () => {
    expect(() => makeEngine(2).move('p1', 'right', 0)).toThrow()
  })

  it('throws when steps exceed 5', () => {
    expect(() => makeEngine(2).move('p1', 'right', 6)).toThrow()
  })

  it('throws when moving off-grid immediately', () => {
    // p1 at (0,0): up is off-grid
    expect(() => makeEngine(2).move('p1', 'up', 1)).toThrow()
  })

  it('throws when called during action phase', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'right', 1)
    expect(() => engine.move('p1', 'right', 1)).toThrow()
  })

  it("throws when it's not the player's turn", () => {
    expect(() => makeEngine(2).move('p2', 'right', 1)).toThrow()
  })

  it('sets phase to action after move', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'right', 1)
    expect(engine.getState().phase).toBe('action')
  })
})

// ---------------------------------------------------------------------------
// Bomb
// ---------------------------------------------------------------------------

describe('bomb', () => {
  it('creates 5 trail cells in the fired direction', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'down', 1)   // p1 at (1,0)
    engine.performAction('p1', { type: 'bomb', direction: 'right' })
    const { grid } = engine.getState()
    // bomb from (1,0) right: (1,1)…(1,5)
    for (let c = 1; c <= 5; c++) expect(grid[1]![c]).toBe('trail')
    expect(grid[1]![6]).toBe('empty')
  })

  it('returns a bomb_fired event with 5 cells', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'down', 1)
    const events = engine.performAction('p1', { type: 'bomb', direction: 'right' })
    const fired = eventsOfType(events, 'bomb_fired')[0]!
    expect(fired.playerId).toBe('p1')
    expect(fired.direction).toBe('right')
    expect(fired.cells).toHaveLength(5)
    expect(fired.cells[0]).toEqual({ row: 1, col: 1 })
    expect(fired.cells[4]).toEqual({ row: 1, col: 5 })
  })

  it('kills a player on the bomb trajectory', () => {
    // Turn 1: p1 → (0,5), p2 → (0,9)
    // Turn 2: p1 moves to (0,6), bombs right → (0,7..11); p2 at (0,9) dies
    const engine = makeEngine(2)
    const events = killP2(engine)
    const elim = eventsOfType(events, 'player_eliminated')
    expect(elim.some(e => e.playerId === 'p2' && e.reason === 'bomb')).toBe(true)
  })

  it('does not kill the launcher with a forward bomb', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'down', 2)
    const events = engine.performAction('p1', { type: 'bomb', direction: 'right' })
    const elim = eventsOfType(events, 'player_eliminated')
    expect(elim.filter(e => e.playerId === 'p1')).toHaveLength(0)
  })

  it('traverses trail walls without stopping', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'right', 1)  // (0,1); trail at (0,0)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'down', 1)
    engine.performAction('p2', { type: 'pass' })
    engine.move('p1', 'down', 1)   // (1,1)
    const events = engine.performAction('p1', { type: 'bomb', direction: 'left' })
    const fired = eventsOfType(events, 'bomb_fired')[0]!
    // (1,1) left: (1,0) is the only cell in-bounds; no wall_item, bomb goes there
    expect(fired.cells.length).toBeGreaterThan(0)
    expect(fired.cells[0]).toEqual({ row: 1, col: 0 })
  })

  it('stops immediately before a wall_item', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'down', 2)    // p1 at (2,0)
    // Wall right from (2,0): front=(2,1), vertical bar at col 1: (1,1)(2,1)(3,1)
    engine.performAction('p1', { type: 'wall', direction: 'right' })
    engine.move('p2', 'down', 1)
    engine.performAction('p2', { type: 'pass' })
    engine.move('p1', 'down', 1)    // p1 at (3,0)
    const events = engine.performAction('p1', { type: 'bomb', direction: 'right' })
    const fired = eventsOfType(events, 'bomb_fired')[0]!
    // Bomb from (3,0) right: first cell (3,1) is wall_item → 0 cells
    expect(fired.cells).toHaveLength(0)
  })

  it('truncates at the grid boundary', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'down', 1)   // p1 at (1,0)
    const events = engine.performAction('p1', { type: 'bomb', direction: 'up' })
    const fired = eventsOfType(events, 'bomb_fired')[0]!
    // (1,0) up: (0,0) in-bounds; (-1,0) out → 1 cell
    expect(fired.cells).toHaveLength(1)
    expect(fired.cells[0]).toEqual({ row: 0, col: 0 })
  })
})

// ---------------------------------------------------------------------------
// Wall (mur-item)
// ---------------------------------------------------------------------------

describe('wall item', () => {
  it('places a vertical bar for the right direction', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'down', 2)   // p1 at (2,0)
    const events = engine.performAction('p1', { type: 'wall', direction: 'right' })
    const placed = eventsOfType(events, 'wall_placed')[0]!
    // front=(2,1), vertical: (1,1)(2,1)(3,1)
    expect(placed.cells).toEqual([
      { row: 1, col: 1 },
      { row: 2, col: 1 },
      { row: 3, col: 1 },
    ])
    const { grid } = engine.getState()
    expect(grid[1]![1]).toBe('wall_item')
    expect(grid[2]![1]).toBe('wall_item')
    expect(grid[3]![1]).toBe('wall_item')
  })

  it('places a horizontal bar for the up direction', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'down', 3)   // p1 at (3,0)
    engine.performAction('p1', { type: 'wall', direction: 'up' })
    // front=(2,0), horizontal: (2,-1) filtered out, (2,0), (2,1)
    const { grid } = engine.getState()
    expect(grid[2]![0]).toBe('wall_item')
    expect(grid[2]![1]).toBe('wall_item')
  })

  it('clips cells that fall outside the grid', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'down', 1)   // p1 at (1,0)
    const events = engine.performAction('p1', { type: 'wall', direction: 'left' })
    // front=(1,-1): all three cells are off-grid → 0 placed
    expect(eventsOfType(events, 'wall_placed')[0]!.cells).toHaveLength(0)
  })

  it('blocks movement through wall_item cells', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'down', 2)   // p1 at (2,0)
    engine.performAction('p1', { type: 'wall', direction: 'right' })
    // wall at (1,1)(2,1)(3,1)
    engine.move('p2', 'down', 1)
    engine.performAction('p2', { type: 'pass' })
    // p1 at (2,0): right step would hit (2,1) = wall_item
    expect(() => engine.move('p1', 'right', 1)).toThrow()
  })

  it('blocks bombs through wall_item cells', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'down', 2)   // p1 at (2,0)
    engine.performAction('p1', { type: 'wall', direction: 'right' })
    engine.move('p2', 'down', 1)
    engine.performAction('p2', { type: 'pass' })
    engine.move('p1', 'down', 1)   // p1 at (3,0)
    const events = engine.performAction('p1', { type: 'bomb', direction: 'right' })
    // bomb from (3,0) right: first cell (3,1) is wall_item → 0 cells
    expect(eventsOfType(events, 'bomb_fired')[0]!.cells).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// Round end and scoring
// ---------------------------------------------------------------------------

describe('round end', () => {
  it('emits round_ended with winnerId and roundScores', () => {
    const engine = makeEngine(2)
    const events = killP2(engine)
    const ended = eventsOfType(events, 'round_ended')[0]!
    expect(ended.winnerId).toBe('p1')
    expect(ended.roundScores['p1']).toBe(1)
    expect(ended.roundScores['p2']).toBe(0)
  })

  it('advances to round 2 after round 1 ends', () => {
    const engine = makeEngine(2)
    killP2(engine)
    expect(engine.getState().round).toBe(2)
    expect(engine.getState().status).toBe('running')
  })

  it('resets grid to empty at round start', () => {
    const engine = makeEngine(2)
    killP2(engine)
    const { grid } = engine.getState()
    expect(grid.every(row => row.every(c => c === 'empty'))).toBe(true)
  })

  it('resets players to corners at round start', () => {
    const engine = makeEngine(2)
    killP2(engine)
    const { players } = engine.getState()
    expect(players[0]!.position).toEqual({ row: 0, col: 0 })
    expect(players[1]!.position).toEqual({ row: 0, col: 14 })
    expect(players[1]!.alive).toBe(true)
  })

  it('rotates turn order: round 2 starts with p2', () => {
    const engine = makeEngine(2)
    killP2(engine)
    expect(engine.getState().turnOrder[0]).toBe('p2')
  })

  it('accumulates scores across rounds', () => {
    const engine = makeEngine(2)
    // Round 1: p1 wins
    killP2(engine)
    // Round 2: p2 starts first (p1 at (0,0), p2 at (0,14))
    // Mirror strategy: p2 moves left 5 → (0,9), p1 moves right 5 → (0,5)
    // p2 moves left 1 → (0,8), bombs left → (0,7)(0,6)(0,5)(0,4)(0,3), p1 at (0,5) killed
    engine.move('p2', 'left', 5)
    engine.performAction('p2', { type: 'pass' })
    engine.move('p1', 'right', 5)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'left', 1)
    engine.performAction('p2', { type: 'bomb', direction: 'left' })
    // Round 3: p1 starts first again
    killP2(engine)
    const { scores } = engine.getState()
    expect(scores['p1']).toBe(2)
    expect(scores['p2']).toBe(1)
  })

  it('ends game and emits game_ended after round 3', () => {
    const engine = makeEngine(2)
    // Round 1: p1 wins
    killP2(engine)
    // Round 2: p2 wins
    engine.move('p2', 'left', 5)
    engine.performAction('p2', { type: 'pass' })
    engine.move('p1', 'right', 5)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'left', 1)
    engine.performAction('p2', { type: 'bomb', direction: 'left' })
    // Round 3: p1 wins
    const events = killP2(engine)
    const gameEnded = eventsOfType(events, 'game_ended')
    expect(gameEnded).toHaveLength(1)
    expect(engine.getState().status).toBe('finished')
  })

  it('game_ended carries final cumulative scores', () => {
    const engine = makeEngine(2)
    killP2(engine)
    engine.move('p2', 'left', 5)
    engine.performAction('p2', { type: 'pass' })
    engine.move('p1', 'right', 5)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'left', 1)
    engine.performAction('p2', { type: 'bomb', direction: 'left' })
    const events = killP2(engine)
    const gameEnded = eventsOfType(events, 'game_ended')[0]!
    expect(gameEnded.scores['p1']).toBe(2)
    expect(gameEnded.scores['p2']).toBe(1)
  })
})

// ---------------------------------------------------------------------------
// Action phase gating
// ---------------------------------------------------------------------------

describe('action phase gating', () => {
  it('requires move before action', () => {
    expect(() => makeEngine(2).performAction('p1', { type: 'pass' })).toThrow()
  })

  it('advances to next player after action', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'right', 1)
    engine.performAction('p1', { type: 'pass' })
    const state = engine.getState()
    expect(state.turnOrder[state.currentPlayerIndex]).toBe('p2')
    expect(state.phase).toBe('move')
  })

  it('cycles back to p1 after p2 acts', () => {
    const engine = makeEngine(2)
    engine.move('p1', 'right', 1)
    engine.performAction('p1', { type: 'pass' })
    engine.move('p2', 'left', 1)
    engine.performAction('p2', { type: 'pass' })
    const state = engine.getState()
    expect(state.turnOrder[state.currentPlayerIndex]).toBe('p1')
  })
})
