import type { CellType, Direction, Position } from '@warblock/shared'
import { GRID_SIZE } from '@warblock/shared'

export function inBounds(p: Position): boolean {
  return p.row >= 0 && p.row < GRID_SIZE && p.col >= 0 && p.col < GRID_SIZE
}

export function dirDelta(dir: Direction): Position {
  switch (dir) {
    case 'up':    return { row: -1, col:  0 }
    case 'down':  return { row:  1, col:  0 }
    case 'left':  return { row:  0, col: -1 }
    case 'right': return { row:  0, col:  1 }
  }
}

/**
 * Direction from `from` to an immediately adjacent `to` (orthogonal only).
 * Returns null if cells are not adjacent.
 */
export function adjacentDirection(from: Position, to: Position): Direction | null {
  const dr = to.row - from.row
  const dc = to.col - from.col
  if (dr === -1 && dc === 0) return 'up'
  if (dr ===  1 && dc === 0) return 'down'
  if (dr === 0 && dc === -1) return 'left'
  if (dr === 0 && dc ===  1) return 'right'
  return null
}

/**
 * Direction from `from` toward `to` based on predominant axis.
 * Used for action hover — any cell on the board gives a direction.
 */
export function hoverDirection(from: Position, to: Position): Direction | null {
  const dr = to.row - from.row
  const dc = to.col - from.col
  if (dr === 0 && dc === 0) return null
  if (Math.abs(dr) >= Math.abs(dc)) return dr > 0 ? 'down' : 'up'
  return dc > 0 ? 'right' : 'left'
}

/** Cells the bomb would hit (stops before wall_item, truncated at grid edge). */
export function bombPreviewCells(
  grid: CellType[][],
  from: Position,
  dir: Direction,
): Position[] {
  const d = dirDelta(dir)
  const cells: Position[] = []
  let pos = { ...from }
  for (let i = 0; i < 5; i++) {
    const next: Position = { row: pos.row + d.row, col: pos.col + d.col }
    if (!inBounds(next)) break
    if (grid[next.row]![next.col] === 'wall_item') break
    cells.push({ ...next })
    pos = next
  }
  return cells
}

/** Cells where the wall_item would be placed. */
export function wallPreviewCells(from: Position, dir: Direction): Position[] {
  const d = dirDelta(dir)
  const front: Position = { row: from.row + d.row, col: from.col + d.col }
  const cells: Position[] =
    dir === 'up' || dir === 'down'
      ? [
          { row: front.row, col: front.col - 1 },
          { row: front.row, col: front.col },
          { row: front.row, col: front.col + 1 },
        ]
      : [
          { row: front.row - 1, col: front.col },
          { row: front.row,     col: front.col },
          { row: front.row + 1, col: front.col },
        ]
  return cells.filter(inBounds)
}

// ---------------------------------------------------------------------------
// Canvas overlay type (passed from GameScreen → GameCanvas)
// ---------------------------------------------------------------------------

export interface CanvasOverlay {
  /** Pending move trail cells (shown in a faint color) */
  trailPreview: Position[]
  /** Ghost position of the player after pending steps */
  pendingPos: Position | null
  /** Adjacent cells the player can click to take the next move step (green) */
  stepTargets: Position[]
  /** Direction cells shown when action type is selected but not yet previewed (amber) */
  actionTargets: Position[]
  /** Full action preview after first click (red=bomb, yellow=wall) */
  actionPreview: { type: 'bomb' | 'wall'; cells: Position[] } | null
}

export const EMPTY_OVERLAY: CanvasOverlay = {
  trailPreview: [],
  pendingPos: null,
  stepTargets: [],
  actionTargets: [],
  actionPreview: null,
}
