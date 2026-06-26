import type { CellType, Direction, GameEvent, Position, PlayerState } from '@warblock/shared'
import { BOMB_RANGE, MEGA_BOMB_LENGTH, VOLCANO_CYCLES, GUIDED_BOMB_TURNS } from '@warblock/shared'

// ── Internal state types ──────────────────────────────────────────────────────

export interface InternalVolcano {
  id: string
  ownerId: string
  center: Position
  radius: number
  cyclesLeft: number
}

export interface InternalGuidedBomb {
  id: string
  ownerId: string
  position: Position
  turnsLeft: number
}

export interface InternalPortal {
  id: string
  ownerId: string
  posA: Position
  posB: Position
}

export interface ItemContext {
  grid: CellType[][]
  gridSize: number
  players: PlayerState[]
  activeVolcanoes: InternalVolcano[]
  activeGuidedBombs: InternalGuidedBomb[]
  activePortals: InternalPortal[]
  eliminate: (id: string, reason: 'bomb' | 'volcano') => GameEvent[]
  nextId: () => string
}

// ── Local helpers ─────────────────────────────────────────────────────────────

function dirDelta(dir: Direction): Position {
  switch (dir) {
    case 'up':    return { row: -1, col:  0 }
    case 'down':  return { row:  1, col:  0 }
    case 'left':  return { row:  0, col: -1 }
    case 'right': return { row:  0, col:  1 }
  }
}

function inBounds(pos: Position, size: number): boolean {
  return pos.row >= 0 && pos.row < size && pos.col >= 0 && pos.col < size
}

function posEq(a: Position, b: Position): boolean {
  return a.row === b.row && a.col === b.col
}

function playersAt(players: PlayerState[], pos: Position): PlayerState[] {
  return players.filter(p => p.alive && posEq(p.position, pos))
}

function bfsNearestEmpty(grid: CellType[][], start: Position, size: number): Position | null {
  const visited = new Set<string>()
  const queue: Position[] = [{ ...start }]
  while (queue.length > 0) {
    const pos = queue.shift()!
    const key = `${pos.row},${pos.col}`
    if (visited.has(key)) continue
    visited.add(key)
    if (grid[pos.row]![pos.col] === 'empty') return pos
    for (const dir of ['up', 'down', 'left', 'right'] as Direction[]) {
      const d = dirDelta(dir)
      const next = { row: pos.row + d.row, col: pos.col + d.col }
      if (inBounds(next, size) && !visited.has(`${next.row},${next.col}`)) queue.push(next)
    }
  }
  return null
}

// ── Volcano ───────────────────────────────────────────────────────────────────

export function applyVolcano(ctx: ItemContext, player: PlayerState, dir: Direction): GameEvent[] {
  const delta = dirDelta(dir)
  const center: Position = { row: player.position.row + delta.row, col: player.position.col + delta.col }
  if (!inBounds(center, ctx.gridSize)) throw new Error('Cannot place volcano out of bounds')

  ctx.grid[center.row]![center.col] = 'volcano'
  const volcano: InternalVolcano = {
    id: ctx.nextId(),
    ownerId: player.id,
    center: { ...center },
    radius: 0,
    cyclesLeft: VOLCANO_CYCLES,
  }
  ctx.activeVolcanoes.push(volcano)

  const events: GameEvent[] = [{ type: 'volcano_placed', playerId: player.id, position: { ...center } }]
  for (const p of playersAt(ctx.players, center)) events.push(...ctx.eliminate(p.id, 'volcano'))
  return events
}

// ── Teleporter ────────────────────────────────────────────────────────────────

export function applyTeleporter(ctx: ItemContext, player: PlayerState, dir: Direction): GameEvent[] {
  const pos = player.position
  const onBorder = pos.row === 0 || pos.row === ctx.gridSize - 1 || pos.col === 0 || pos.col === ctx.gridSize - 1
  if (!onBorder) throw new Error('Le téléporteur ne peut être utilisé que depuis le bord de la carte')

  // Scan from the opposite wall toward the player — farthest empty cell wins
  function nearestFromWall(startRow: number, startCol: number, dr: number, dc: number): Position | null {
    let r = startRow, c = startCol
    while (r >= 0 && r < ctx.gridSize && c >= 0 && c < ctx.gridSize) {
      if (ctx.grid[r]![c] === 'empty') return { row: r, col: c }
      r += dr; c += dc
    }
    return null
  }

  let nearest: Position | null = null
  if (dir === 'up' || dir === 'down') {
    const wallRow = pos.row === 0 ? ctx.gridSize - 1 : 0
    const dr = pos.row === 0 ? -1 : 1
    nearest = nearestFromWall(wallRow, pos.col, dr, 0)
  } else {
    const wallCol = pos.col === 0 ? ctx.gridSize - 1 : 0
    const dc = pos.col === 0 ? -1 : 1
    nearest = nearestFromWall(pos.row, wallCol, 0, dc)
  }

  if (!nearest) throw new Error('Aucune case disponible de l\'autre côté')

  const from = { ...pos }
  ctx.grid[from.row]![from.col] = 'trail'
  player.position = { ...nearest }

  return [{ type: 'player_teleported', playerId: player.id, from, to: { ...nearest } }]
}

// ── Mega Bomb ─────────────────────────────────────────────────────────────────

export function applyMegaBomb(ctx: ItemContext, player: PlayerState, dir: Direction): GameEvent[] {
  const delta = dirDelta(dir)
  const perp: Position = (dir === 'up' || dir === 'down') ? { row: 0, col: 1 } : { row: 1, col: 0 }
  const cells: Position[] = []
  const events: GameEvent[] = []
  let pos = { ...player.position }

  for (let step = 0; step < MEGA_BOMB_LENGTH; step++) {
    const front: Position = { row: pos.row + delta.row, col: pos.col + delta.col }
    if (!inBounds(front, ctx.gridSize)) break
    if (ctx.grid[front.row]![front.col] === 'wall_item') break

    const row3: Position[] = [
      front,
      { row: front.row + perp.row, col: front.col + perp.col },
      { row: front.row - perp.row, col: front.col - perp.col },
    ]
    for (const cell of row3) {
      if (!inBounds(cell, ctx.gridSize)) continue
      if (ctx.grid[cell.row]![cell.col] === 'wall_item') continue
      ctx.grid[cell.row]![cell.col] = 'trail'
      cells.push({ ...cell })
      for (const p of playersAt(ctx.players, cell)) events.push(...ctx.eliminate(p.id, 'bomb'))
    }
    pos = front
  }

  return [{ type: 'mega_bomb_fired', playerId: player.id, direction: dir, cells }, ...events]
}

// ── Guided Bomb ───────────────────────────────────────────────────────────────

export function applyGuidedBomb(ctx: ItemContext, player: PlayerState, dir: Direction): GameEvent[] {
  const delta = dirDelta(dir)
  const pos: Position = { row: player.position.row + delta.row, col: player.position.col + delta.col }
  if (!inBounds(pos, ctx.gridSize)) throw new Error('Cannot place guided bomb out of bounds')
  if (ctx.grid[pos.row]![pos.col] !== 'empty') throw new Error('Cannot place guided bomb on non-empty cell')

  const bomb: InternalGuidedBomb = {
    id: ctx.nextId(),
    ownerId: player.id,
    position: { ...pos },
    turnsLeft: GUIDED_BOMB_TURNS,
  }
  ctx.activeGuidedBombs.push(bomb)
  return [{ type: 'guided_bomb_placed', playerId: player.id, bombId: bomb.id, position: { ...pos } }]
}

export function applyMoveGuidedBomb(ctx: ItemContext, player: PlayerState, dir: Direction): GameEvent[] {
  const bomb = ctx.activeGuidedBombs.find(b => b.ownerId === player.id)
  if (!bomb) throw new Error('No active guided bomb to move')

  const delta = dirDelta(dir)
  const next: Position = { row: bomb.position.row + delta.row, col: bomb.position.col + delta.col }
  if (!inBounds(next, ctx.gridSize)) throw new Error('Cannot move guided bomb out of bounds')
  if (ctx.grid[next.row]![next.col] !== 'empty') throw new Error('Cannot move guided bomb to non-empty cell')

  const from = { ...bomb.position }
  ctx.grid[from.row]![from.col] = 'trail'
  bomb.position = { ...next }
  bomb.turnsLeft--

  return [{
    type: 'guided_bomb_moved',
    playerId: player.id,
    bombId: bomb.id,
    from,
    to: { ...next },
    trail: [from],
  }]
}

export function applyExplodeGuidedBomb(ctx: ItemContext, player: PlayerState): GameEvent[] {
  const idx = ctx.activeGuidedBombs.findIndex(b => b.ownerId === player.id)
  if (idx === -1) throw new Error('No active guided bomb to explode')
  const [bomb] = ctx.activeGuidedBombs.splice(idx, 1)
  return explodeGuidedBomb(ctx, bomb!)
}

// ── Cycle Phase ───────────────────────────────────────────────────────────────

export function processCycleEffects(ctx: ItemContext): GameEvent[] {
  const events: GameEvent[] = []

  for (let i = ctx.activeVolcanoes.length - 1; i >= 0; i--) {
    const v = ctx.activeVolcanoes[i]!

    // Skip growth on the very first cycle (grace period so placer can escape)
    const growing = v.cyclesLeft < VOLCANO_CYCLES
    v.cyclesLeft--

    if (growing) {
      v.radius++
      const newCells: Position[] = []
      for (let dr = -v.radius; dr <= v.radius; dr++) {
        const absDc = v.radius - Math.abs(dr)
        const dcs = absDc === 0 ? [0] : [absDc, -absDc]
        for (const dc of dcs) {
          const cell: Position = { row: v.center.row + dr, col: v.center.col + dc }
          if (!inBounds(cell, ctx.gridSize)) continue
          if (ctx.grid[cell.row]![cell.col] === 'volcano') continue
          ctx.grid[cell.row]![cell.col] = 'volcano'
          newCells.push({ ...cell })
          for (const p of playersAt(ctx.players, cell)) events.push(...ctx.eliminate(p.id, 'volcano'))
        }
      }
      events.push({ type: 'volcano_grew', volcanoId: v.id, newCells })
    }

    if (v.cyclesLeft <= 0) {
      ctx.activeVolcanoes.splice(i, 1)
      events.push({ type: 'volcano_expired', volcanoId: v.id })
    }
  }

  for (let i = ctx.activeGuidedBombs.length - 1; i >= 0; i--) {
    const bomb = ctx.activeGuidedBombs[i]!
    // turnsLeft is consumed by move actions; explode only if fully used up
    if (bomb.turnsLeft <= 0) {
      ctx.activeGuidedBombs.splice(i, 1)
      events.push(...explodeGuidedBomb(ctx, bomb))
    }
  }

  return events
}

function explodeGuidedBomb(ctx: ItemContext, bomb: InternalGuidedBomb): GameEvent[] {
  const cells: Position[] = []
  const events: GameEvent[] = []

  for (const dir of ['up', 'down', 'left', 'right'] as Direction[]) {
    const delta = dirDelta(dir)
    let pos = { ...bomb.position }
    for (let i = 0; i < BOMB_RANGE; i++) {
      const next: Position = { row: pos.row + delta.row, col: pos.col + delta.col }
      if (!inBounds(next, ctx.gridSize)) break
      if (ctx.grid[next.row]![next.col] === 'wall_item') break
      ctx.grid[next.row]![next.col] = 'trail'
      cells.push({ ...next })
      for (const p of playersAt(ctx.players, next)) events.push(...ctx.eliminate(p.id, 'bomb'))
      pos = next
    }
  }

  return [{ type: 'guided_bomb_exploded', bombId: bomb.id, cells }, ...events]
}
