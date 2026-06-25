import { describe, it, expect } from 'vitest'
import { MAX_PLAYERS, MIN_PLAYERS, VERSION } from '../constants'
import type { GameState, Player } from '../types'

describe('shared/constants', () => {
  it('MAX_PLAYERS is 4', () => {
    expect(MAX_PLAYERS).toBe(4)
  })

  it('MIN_PLAYERS is 2', () => {
    expect(MIN_PLAYERS).toBe(2)
  })

  it('VERSION is defined', () => {
    expect(VERSION).toBeDefined()
  })
})

describe('shared/types', () => {
  it('GameState shape is valid', () => {
    const state: GameState = {
      id: 'game-1',
      players: [],
      turn: 0,
      status: 'waiting',
    }
    expect(state.id).toBe('game-1')
    expect(state.status).toBe('waiting')
  })

  it('Player shape is valid', () => {
    const player: Player = { id: 'p1', name: 'Alice' }
    expect(player.name).toBe('Alice')
  })
})
