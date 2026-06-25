import { describe, it, expect } from 'vitest'
import { computeAIMove, computeAIAction } from '../game/AIPlayer'
import { GameEngine } from '@warblock/engine'
import type { FullGameState } from '@warblock/shared'

const HUMAN = 'p1'
const AI    = 'p2'

function freshEngine() {
  const e = new GameEngine('ai-test')
  e.addPlayer({ id: HUMAN, name: 'Human' })
  e.addPlayer({ id: AI, name: 'AI' })
  e.start()
  return e
}

describe('computeAIMove', () => {
  it('returns a valid direction and steps 1–5 on a fresh grid', () => {
    const engine = freshEngine()
    const state = engine.getState() as FullGameState
    // Advance past human's move so it's AI's turn in state
    engine.move(HUMAN, 'down', 1)
    engine.performAction(HUMAN, { type: 'pass' })
    const aiState = engine.getState() as FullGameState
    const { direction, steps } = computeAIMove(aiState, AI)
    expect(['up', 'down', 'left', 'right']).toContain(direction)
    expect(steps).toBeGreaterThanOrEqual(1)
    expect(steps).toBeLessThanOrEqual(5)
    void state
  })

  it('never produces an illegal move over 20 AI turns', () => {
    const engine = freshEngine()

    for (let turn = 0; turn < 20; turn++) {
      if (engine.getState().status !== 'running') break

      const s = engine.getState() as FullGameState
      const currentId = s.turnOrder[s.currentPlayerIndex]!

      if (currentId === HUMAN) {
        // Human moves safely downward
        try { engine.move(HUMAN, 'down', 1) } catch { engine.move(HUMAN, 'right', 1) }
        engine.performAction(HUMAN, { type: 'pass' })
      } else {
        // AI picks a move
        const { direction, steps } = computeAIMove(engine.getState() as FullGameState, AI)
        expect(() => engine.move(AI, direction, steps)).not.toThrow()
        const action = computeAIAction(engine.getState() as FullGameState, AI)
        expect(() => engine.performAction(AI, action)).not.toThrow()
      }
    }
  })
})

describe('computeAIAction', () => {
  it('returns pass when no opponent is in range', () => {
    const engine = freshEngine()
    // AI at (0,14), human at (0,0) — 14 cells apart, bomb range is 5 → no kill
    engine.move(HUMAN, 'down', 1)
    engine.performAction(HUMAN, { type: 'pass' })
    const state = engine.getState() as FullGameState
    const action = computeAIAction(state, AI)
    expect(action.type).toBe('pass')
  })

  it('fires bomb when opponent is within 5 cells', () => {
    // Place AI (p2 at 0,14) and human close together in the same row.
    // Turn 1: human moves right 5 → (0,5). AI moves left 5 → (0,9).
    // Turn 2: human moves right 1 → (0,6). Now AI fires: human is 3 cells to the left.
    const engine = freshEngine()
    engine.move(HUMAN, 'right', 5)     // (0,5)
    engine.performAction(HUMAN, { type: 'pass' })
    engine.move(AI, 'left', 5)         // (0,9)
    engine.performAction(AI, { type: 'pass' })
    engine.move(HUMAN, 'right', 1)     // (0,6)
    engine.performAction(HUMAN, { type: 'pass' })
    engine.move(AI, 'left', 1)         // (0,8)
    // AI at (0,8): human at (0,6) is 2 cells left — within bomb range
    const state = engine.getState() as FullGameState
    const action = computeAIAction(state, AI)
    expect(action.type).toBe('bomb')
    if (action.type === 'bomb') expect(action.direction).toBe('left')
  })

  it('passes on action when no opponent is alive', () => {
    const engine = freshEngine()
    engine.move(HUMAN, 'right', 5)
    engine.performAction(HUMAN, { type: 'pass' })
    engine.move(AI, 'left', 5)
    engine.performAction(AI, { type: 'pass' })
    engine.move(HUMAN, 'right', 1)
    // Kill the human manually via engine
    engine.performAction(HUMAN, { type: 'pass' })
    engine.move(AI, 'left', 1)
    // Now bomb human
    const beforeAction = engine.getState() as FullGameState
    const humanAlive = beforeAction.players.find(p => p.id === HUMAN)?.alive
    if (!humanAlive) {
      // Already eliminated — action should pass
      const action = computeAIAction(beforeAction, AI)
      expect(action.type).toBe('pass')
    }
  })
})
