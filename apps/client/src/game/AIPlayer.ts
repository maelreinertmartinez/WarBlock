import type { CellType, Direction, FullGameState, PlayerAction, Position } from '@warblock/shared'
import { GRID_SIZE, MOVE_MAX_STEPS } from '@warblock/shared'

function delta(dir: Direction): Position {
  switch (dir) {
    case 'up':    return { row: -1, col:  0 }
    case 'down':  return { row:  1, col:  0 }
    case 'left':  return { row:  0, col: -1 }
    case 'right': return { row:  0, col:  1 }
  }
}

function inBounds(pos: Position): boolean {
  return pos.row >= 0 && pos.row < GRID_SIZE && pos.col >= 0 && pos.col < GRID_SIZE
}

const DIRS: Direction[] = ['up', 'down', 'left', 'right']

function shuffled<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

function maxStepsIn(grid: CellType[][], from: Position, dir: Direction): number {
  const d = delta(dir)
  let pos = { ...from }
  let count = 0
  for (let i = 0; i < MOVE_MAX_STEPS; i++) {
    const next: Position = { row: pos.row + d.row, col: pos.col + d.col }
    if (!inBounds(next) || grid[next.row]![next.col] !== 'empty') break
    pos = next
    count++
  }
  return count
}

function countReachable(grid: CellType[][], start: Position): number {
  const visited = new Set<number>()
  const key = (p: Position) => p.row * GRID_SIZE + p.col
  const queue: Position[] = [start]
  visited.add(key(start))

  while (queue.length > 0) {
    const pos = queue.shift()!
    for (const dir of DIRS) {
      const d = delta(dir)
      const next: Position = { row: pos.row + d.row, col: pos.col + d.col }
      const k = key(next)
      if (inBounds(next) && !visited.has(k) && grid[next.row]![next.col] === 'empty') {
        visited.add(k)
        queue.push(next)
      }
    }
  }

  return visited.size
}

export function computeAIMove(
  state: FullGameState,
  aiPlayerId: string,
): { direction: Direction; steps: number } {
  const ai = state.players.find(p => p.id === aiPlayerId)!

  let bestScore = -1
  const candidates: { direction: Direction; steps: number }[] = []

  // Shuffle directions so ties are broken randomly (avoids always picking 'down')
  for (const dir of shuffled(DIRS)) {
    const max = maxStepsIn(state.grid, ai.position, dir)
    if (max === 0) continue

    const d = delta(dir)

    for (let steps = 1; steps <= max; steps++) {
      const simGrid = state.grid.map(row => [...row]) as CellType[][]
      let cur = { ...ai.position }
      for (let i = 0; i < steps; i++) {
        simGrid[cur.row]![cur.col] = 'trail'
        cur = { row: cur.row + d.row, col: cur.col + d.col }
      }

      // Prefer moves that also cut off the opponent (bonus for small opponent space)
      const score = countReachable(simGrid, cur)

      if (score > bestScore) {
        bestScore = score
        candidates.length = 0
        candidates.push({ direction: dir, steps })
      } else if (score === bestScore) {
        candidates.push({ direction: dir, steps })
      }
    }
  }

  if (candidates.length === 0) return { direction: 'down', steps: 1 }

  // Among equal-score moves, prefer more steps to claim territory
  const maxSteps = Math.max(...candidates.map(c => c.steps))
  const best = candidates.filter(c => c.steps === maxSteps)
  return best[Math.floor(Math.random() * best.length)]!
}

export function computeAIAction(
  state: FullGameState,
  aiPlayerId: string,
): PlayerAction {
  const ai = state.players.find(p => p.id === aiPlayerId)!
  const opponents = state.players.filter(p => p.id !== aiPlayerId && p.alive)

  if (opponents.length === 0) return { type: 'pass' }

  for (const dir of DIRS) {
    const d = delta(dir)
    let pos = { ...ai.position }

    for (let i = 0; i < 5; i++) {
      const next: Position = { row: pos.row + d.row, col: pos.col + d.col }
      if (!inBounds(next)) break
      if (state.grid[next.row]![next.col] === 'wall_item') break

      for (const opp of opponents) {
        if (opp.position.row === next.row && opp.position.col === next.col) {
          return { type: 'bomb', direction: dir }
        }
      }

      pos = next
    }
  }

  return { type: 'pass' }
}
