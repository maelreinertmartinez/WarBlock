import type { CellType, Direction, Position } from '@warblock/shared'
import { GRID_SIZE } from '@warblock/shared'

export function inBounds(p: Position, gridSize = GRID_SIZE): boolean {
  return p.row >= 0 && p.row < gridSize && p.col >= 0 && p.col < gridSize
}

export function dirDelta(dir: Direction): Position {
  switch (dir) {
    case 'up':    return { row: -1, col:  0 }
    case 'down':  return { row:  1, col:  0 }
    case 'left':  return { row:  0, col: -1 }
    case 'right': return { row:  0, col:  1 }
  }
}

export function adjacentDirection(from: Position, to: Position): Direction | null {
  const dr = to.row - from.row
  const dc = to.col - from.col
  if (dr === -1 && dc === 0) return 'up'
  if (dr ===  1 && dc === 0) return 'down'
  if (dr === 0 && dc === -1) return 'left'
  if (dr === 0 && dc ===  1) return 'right'
  return null
}

export function hoverDirection(from: Position, to: Position): Direction | null {
  const dr = to.row - from.row
  const dc = to.col - from.col
  if (dr === 0 && dc === 0) return null
  if (Math.abs(dr) >= Math.abs(dc)) return dr > 0 ? 'down' : 'up'
  return dc > 0 ? 'right' : 'left'
}

export function bombPreviewCells(grid: CellType[][], from: Position, dir: Direction, gridSize = GRID_SIZE): Position[] {
  const d = dirDelta(dir)
  const cells: Position[] = []
  let pos = { ...from }
  for (let i = 0; i < 5; i++) {
    const next: Position = { row: pos.row + d.row, col: pos.col + d.col }
    if (!inBounds(next, gridSize)) break
    if (grid[next.row]![next.col] === 'wall_item') break
    cells.push({ ...next })
    pos = next
  }
  return cells
}

export function wallPreviewCells(from: Position, dir: Direction, gridSize = GRID_SIZE): Position[] {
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
  return cells.filter(p => inBounds(p, gridSize))
}

/** Cells a mega_bomb would hit (3-wide swath). */
export function megaBombPreviewCells(grid: CellType[][], from: Position, dir: Direction, gridSize = GRID_SIZE): Position[] {
  const d = dirDelta(dir)
  const perp: Position = (dir === 'up' || dir === 'down') ? { row: 0, col: 1 } : { row: 1, col: 0 }
  const cells: Position[] = []
  let pos = { ...from }
  for (let step = 0; step < 8; step++) {
    const front: Position = { row: pos.row + d.row, col: pos.col + d.col }
    if (!inBounds(front, gridSize)) break
    if (grid[front.row]![front.col] === 'wall_item') break
    for (const cell of [front, { row: front.row + perp.row, col: front.col + perp.col }, { row: front.row - perp.row, col: front.col - perp.col }]) {
      if (inBounds(cell, gridSize) && grid[cell.row]![cell.col] !== 'wall_item') cells.push(cell)
    }
    pos = front
  }
  return cells
}

/** Volcano growth rings — layers[0] = cycle 2 (ring 1), layers[3] = cycle 5 (ring 4). */
export interface PreviewLayer { cells: Position[]; alpha: number }

export function volcanoPreviewLayers(center: Position, gridSize = GRID_SIZE): PreviewLayer[] {
  const layers: PreviewLayer[] = []
  const alphas = [0.55, 0.38, 0.22, 0.12]
  const existing = new Set<string>([`${center.row},${center.col}`])

  for (let radius = 1; radius <= 4; radius++) {
    const ring: Position[] = []
    for (let dr = -radius; dr <= radius; dr++) {
      const absDc = radius - Math.abs(dr)
      for (const dc of absDc === 0 ? [0] : [absDc, -absDc]) {
        const p: Position = { row: center.row + dr, col: center.col + dc }
        const key = `${p.row},${p.col}`
        if (inBounds(p, gridSize) && !existing.has(key)) {
          ring.push(p)
          existing.add(key)
        }
      }
    }
    layers.push({ cells: ring, alpha: alphas[radius - 1] ?? 0.1 })
  }
  return layers
}

/**
 * All teleporter destinations for a given position.
 * Scans from the opposite wall toward the player to find the farthest empty cell.
 * Returns 1 destination (non-corner border) or 2 (corner).
 */
export function teleporterPreviewCells(from: Position, grid: CellType[][], gridSize = GRID_SIZE): Position[] {
  const size = gridSize
  const results: Position[] = []

  function nearestFromWall(startRow: number, startCol: number, dr: number, dc: number): Position | null {
    let r = startRow, c = startCol
    while (r >= 0 && r < size && c >= 0 && c < size) {
      if (grid[r]?.[c] === 'empty') return { row: r, col: c }
      r += dr; c += dc
    }
    return null
  }

  if (from.row === 0)        { const p = nearestFromWall(size - 1, from.col, -1,  0); if (p) results.push(p) }
  if (from.row === size - 1) { const p = nearestFromWall(0,        from.col,  1,  0); if (p) results.push(p) }
  if (from.col === 0)        { const p = nearestFromWall(from.row,  size - 1,  0, -1); if (p) results.push(p) }
  if (from.col === size - 1) { const p = nearestFromWall(from.row,  0,         0,  1); if (p) results.push(p) }

  return results
}

// ---------------------------------------------------------------------------
// Canvas overlay type
// ---------------------------------------------------------------------------

export interface CanvasOverlay {
  trailPreview: Position[]
  pendingPos: Position | null
  stepTargets: Position[]
  actionTargets: Position[]
  actionPreview: {
    type: string
    cells: Position[]
    layers?: PreviewLayer[]
  } | null
}

export const EMPTY_OVERLAY: CanvasOverlay = {
  trailPreview: [],
  pendingPos: null,
  stepTargets: [],
  actionTargets: [],
  actionPreview: null,
}
