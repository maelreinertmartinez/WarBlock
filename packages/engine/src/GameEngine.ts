import type {
  Player,
  PlayerState,
  CellType,
  Direction,
  Position,
  PlayerAction,
  GameEvent,
  FullGameState,
  ItemType,
  RoomSettings,
} from '@warblock/shared'
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  GRID_SIZES,
  ROUNDS,
  cornersForSize,
  MOVE_MAX_STEPS,
  BOMB_RANGE,
} from '@warblock/shared'
import {
  type InternalVolcano,
  type InternalGuidedBomb,
  type InternalPortal,
  type ItemContext,
  applyVolcano,
  applyTeleporter,
  applyMegaBomb,
  applyGuidedBomb,
  applyMoveGuidedBomb,
  applyExplodeGuidedBomb,
  processCycleEffects,
} from './itemActions'

// ── Helpers ───────────────────────────────────────────────────────────────────

function createGrid(size: number): CellType[][] {
  return Array.from({ length: size }, () => Array<CellType>(size).fill('empty'))
}

function directionDelta(dir: Direction): Position {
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

function posEqual(a: Position, b: Position): boolean {
  return a.row === b.row && a.col === b.col
}

function wallCells(origin: Position, dir: Direction, gridSize: number): Position[] {
  const delta = directionDelta(dir)
  const front: Position = { row: origin.row + delta.row, col: origin.col + delta.col }
  let cells: Position[]
  if (dir === 'up' || dir === 'down') {
    cells = [
      { row: front.row, col: front.col - 1 },
      { row: front.row, col: front.col },
      { row: front.row, col: front.col + 1 },
    ]
  } else {
    cells = [
      { row: front.row - 1, col: front.col },
      { row: front.row,     col: front.col },
      { row: front.row + 1, col: front.col },
    ]
  }
  return cells.filter(c => inBounds(c, gridSize))
}

// ── GameEngine ────────────────────────────────────────────────────────────────

export class GameEngine {
  private readonly id: string
  private settings: Pick<RoomSettings, 'rounds' | 'maxSteps' | 'gridSize' | 'allowedItems'>
  private gridSize: number
  private grid: CellType[][]
  private players: PlayerState[]
  private scores: Record<string, number>
  private turnOrder: string[]
  private currentPlayerIndex: number
  private phase: 'waiting' | 'move' | 'action' | 'finished'
  private round: number
  private status: 'waiting' | 'running' | 'finished'
  private eliminationCounter: number
  private activeVolcanoes: InternalVolcano[]
  private activeGuidedBombs: InternalGuidedBomb[]
  private activePortals: InternalPortal[]
  private playersToActThisCycle: Set<string>
  private idCounter: number
  private moveStepsTaken: number

  constructor(id: string, settings?: Partial<Pick<RoomSettings, 'rounds' | 'maxSteps' | 'gridSize' | 'allowedItems'>>) {
    this.id = id
    this.settings = {
      rounds: settings?.rounds ?? ROUNDS,
      maxSteps: settings?.maxSteps ?? MOVE_MAX_STEPS,
      gridSize: settings?.gridSize ?? 'auto',
      allowedItems: settings?.allowedItems ?? ['volcano', 'teleporter', 'mega_bomb', 'guided_bomb'],
    }
    this.gridSize = 15
    this.grid = createGrid(15)
    this.players = []
    this.scores = {}
    this.turnOrder = []
    this.currentPlayerIndex = 0
    this.phase = 'waiting'
    this.round = 0
    this.status = 'waiting'
    this.eliminationCounter = 0
    this.activeVolcanoes = []
    this.activeGuidedBombs = []
    this.activePortals = []
    this.playersToActThisCycle = new Set()
    this.idCounter = 0
    this.moveStepsTaken = 0
  }

  addPlayer(player: Player): void {
    if (this.status !== 'waiting') throw new Error('Game already started')
    if (this.players.length >= MAX_PLAYERS) throw new Error('Game is full')
    this.players.push({
      id: player.id,
      name: player.name,
      position: { row: 0, col: 0 }, // overridden in start()
      alive: true,
      eliminatedOrder: null,
      items: { available: [], used: [] },
    })
    this.scores[player.id] = 0
  }

  setPlayerItems(playerId: string, items: ItemType[]): void {
    if (this.status !== 'waiting') throw new Error('Cannot set items after game start')
    const p = this.playerById(playerId)
    if (!p) throw new Error('Player not found')
    p.items.available = [...items]
  }

  start(): void {
    if (this.players.length < MIN_PLAYERS) throw new Error(`Need at least ${MIN_PLAYERS} players`)
    const gs = this.settings.gridSize
    this.gridSize = gs === 'auto' ? (GRID_SIZES[this.players.length] ?? 15) : gs
    this.grid = createGrid(this.gridSize)
    const corners = cornersForSize(this.gridSize)
    this.players.forEach((p, i) => { p.position = { ...corners[i]! } })
    this.status = 'running'
    this.startRound(1)
  }

  getState(): Readonly<FullGameState> {
    return {
      id: this.id,
      grid: this.grid,
      gridSize: this.gridSize,
      players: this.players,
      scores: { ...this.scores },
      turnOrder: [...this.turnOrder],
      currentPlayerIndex: this.currentPlayerIndex,
      phase: this.phase,
      moveStepsTaken: this.moveStepsTaken,
      round: this.round,
      totalRounds: this.settings.rounds,
      maxSteps: this.settings.maxSteps,
      status: this.status,
      activeVolcanoes: this.activeVolcanoes.map(v => ({
        id: v.id, ownerId: v.ownerId, center: { ...v.center }, radius: v.radius, cyclesLeft: v.cyclesLeft,
      })),
      activeGuidedBombs: this.activeGuidedBombs.map(b => ({
        id: b.id, ownerId: b.ownerId, position: { ...b.position }, turnsLeft: b.turnsLeft,
      })),
      activePortals: this.activePortals.map(p => ({
        id: p.id, ownerId: p.ownerId, posA: { ...p.posA }, posB: { ...p.posB },
      })),
    }
  }

  // ── Public actions ──────────────────────────────────────────────────────────

  move(playerId: string, direction: Direction, steps: number): GameEvent[] {
    if (this.phase !== 'move') throw new Error('Not in move phase')
    const player = this.currentLivePlayer()
    if (player.id !== playerId) throw new Error('Not your turn')
    if (steps < 1 || steps > this.settings.maxSteps) throw new Error(`Steps must be 1–${this.settings.maxSteps}`)

    const events: GameEvent[] = []
    const from: Position = { ...player.position }
    const trail: Position[] = []
    const delta = directionDelta(direction)
    let pos: Position = { ...player.position }

    for (let i = 0; i < steps; i++) {
      const next: Position = { row: pos.row + delta.row, col: pos.col + delta.col }
      const cellType = inBounds(next, this.gridSize) ? this.grid[next.row]![next.col] : null
      if (!cellType || (cellType !== 'empty' && cellType !== 'portal')) break
      if (this.players.some(p => p.alive && p.id !== playerId && posEqual(p.position, next))) break
      this.grid[pos.row]![pos.col] = 'trail'
      trail.push({ ...pos })
      pos = next
      if (cellType === 'portal') {
        const portal = this.activePortals.find(p => posEqual(p.posA, next) || posEqual(p.posB, next))
        if (portal) pos = posEqual(portal.posA, next) ? { ...portal.posB } : { ...portal.posA }
        break
      }
    }

    if (trail.length === 0) throw new Error('Cannot move in that direction')
    player.position = pos
    events.push({ type: 'player_moved', playerId, from, to: { ...pos }, trail })
    this.phase = 'action'
    return events
  }

  moveStep(playerId: string, next: Position): GameEvent[] {
    if (this.phase !== 'move') throw new Error('Not in move phase')
    const player = this.currentLivePlayer()
    if (player.id !== playerId) throw new Error('Not your turn')
    if (this.moveStepsTaken >= this.settings.maxSteps) throw new Error('Maximum steps reached')

    const pos = player.position
    const dr = Math.abs(next.row - pos.row)
    const dc = Math.abs(next.col - pos.col)
    if (dr + dc !== 1) throw new Error('Must move to orthogonally adjacent cell')
    if (!inBounds(next, this.gridSize)) throw new Error('Out of bounds')
    const cellType = this.grid[next.row]![next.col]
    if (cellType !== 'empty' && cellType !== 'portal') throw new Error('Cell is not empty')
    if (this.players.some(p => p.alive && p.id !== playerId && posEqual(p.position, next))) {
      throw new Error('Cell is occupied by another player')
    }
    if (this.activeGuidedBombs.some(b => posEqual(b.position, next))) {
      throw new Error('Cell is blocked by a guided bomb')
    }

    const from: Position = { ...pos }
    this.grid[pos.row]![pos.col] = 'trail'
    let to: Position = { ...next }

    if (cellType === 'portal') {
      const portal = this.activePortals.find(p => posEqual(p.posA, next) || posEqual(p.posB, next))
      if (portal) to = posEqual(portal.posA, next) ? { ...portal.posB } : { ...portal.posA }
    }

    player.position = { ...to }
    this.moveStepsTaken++

    if (this.moveStepsTaken >= this.settings.maxSteps) this.phase = 'action'

    return [{ type: 'player_moved', playerId, from, to, trail: [from] }]
  }

  /** Legacy path-based move (kept for AI/tests). */
  movePath(playerId: string, path: Position[]): GameEvent[] {
    const events: GameEvent[] = []
    for (const next of path) events.push(...this.moveStep(playerId, next))
    return events
  }

  performAction(playerId: string, action: PlayerAction): GameEvent[] {
    if (this.phase !== 'action' && this.phase !== 'move') throw new Error('Not in action or move phase')
    if (this.phase === 'move') this.phase = 'action'
    const player = this.currentLivePlayer()
    if (player.id !== playerId) throw new Error('Not your turn')

    const events: GameEvent[] = []
    const ctx = this.itemCtx()

    if (action.type === 'bomb') {
      events.push(...this.fireBomb(player, action.direction))
    } else if (action.type === 'wall') {
      events.push(...this.placeWall(player, action.direction))
    } else if (action.type === 'use_volcano') {
      this.validateAndUseItem(player, 'volcano')
      events.push(...applyVolcano(ctx, player, action.direction))
    } else if (action.type === 'use_teleporter') {
      this.validateAndUseItem(player, 'teleporter')
      events.push(...applyTeleporter(ctx, player, action.direction))
    } else if (action.type === 'use_mega_bomb') {
      this.validateAndUseItem(player, 'mega_bomb')
      events.push(...applyMegaBomb(ctx, player, action.direction))
    } else if (action.type === 'use_guided_bomb') {
      this.validateAndUseItem(player, 'guided_bomb')
      events.push(...applyGuidedBomb(ctx, player, action.direction))
    } else if (action.type === 'move_guided_bomb') {
      events.push(...applyMoveGuidedBomb(ctx, player, action.direction))
    } else if (action.type === 'explode_guided_bomb') {
      events.push(...applyExplodeGuidedBomb(ctx, player))
    }

    events.push(...this.advanceGame())
    return events
  }

  // ── Round lifecycle ─────────────────────────────────────────────────────────

  private startRound(round: number): void {
    this.round = round
    this.grid = createGrid(this.gridSize)
    this.eliminationCounter = 0
    this.activeVolcanoes = []
    this.activeGuidedBombs = []
    this.activePortals = []

    const corners = cornersForSize(this.gridSize)
    this.players.forEach((p, i) => {
      p.position = { ...corners[i]! }
      p.alive = true
      p.eliminatedOrder = null
      p.items.used = []
    })

    const ids = this.players.map(p => p.id)
    const offset = (round - 1) % ids.length
    this.turnOrder = [...ids.slice(offset), ...ids.slice(0, offset)]
    this.currentPlayerIndex = 0
    this.moveStepsTaken = 0
    this.playersToActThisCycle = new Set(ids)
    this.phase = 'move'
    this.checkAndSkipBlockedPlayers()
  }

  private endRound(): GameEvent[] {
    const events: GameEvent[] = []
    const alivePlayers = this.players.filter(p => p.alive)
    const roundScores: Record<string, number> = {}
    const n = this.players.length

    if (alivePlayers.length === 1) {
      const winner = alivePlayers[0]!
      this.players.forEach(p => {
        roundScores[p.id] = p.alive ? n - 1 : (p.eliminatedOrder ?? 1) - 1
      })
      events.push({ type: 'round_ended', winnerId: winner.id, roundScores })
    } else {
      this.players.forEach(p => { roundScores[p.id] = 0 })
      events.push({ type: 'round_ended', winnerId: null, roundScores })
    }

    Object.entries(roundScores).forEach(([id, pts]) => {
      this.scores[id] = (this.scores[id] ?? 0) + pts
    })

    if (this.round < this.settings.rounds) {
      this.startRound(this.round + 1)
    } else {
      this.phase = 'finished'
      this.status = 'finished'
      events.push({ type: 'game_ended', scores: { ...this.scores } })
    }

    return events
  }

  // ── Turn advancement ────────────────────────────────────────────────────────

  private advanceGame(): GameEvent[] {
    const events: GameEvent[] = []

    // Mark this player as having acted this cycle
    const currentId = this.turnOrder[this.currentPlayerIndex]!
    this.playersToActThisCycle.delete(currentId)

    if (this.aliveCount() <= 1) {
      events.push(...this.endRound())
      return events
    }

    // Fire cycle phase when all alive players have acted
    if (this.playersToActThisCycle.size === 0) {
      events.push({ type: 'cycle_phase' })
      events.push(...this.processCycle())

      if (this.aliveCount() <= 1) {
        events.push(...this.endRound())
        return events
      }

      this.playersToActThisCycle = new Set(this.players.filter(p => p.alive).map(p => p.id))
    }

    this.advanceCurrentIndex()
    events.push(...this.checkAndSkipBlockedPlayers())
    return events
  }

  private advanceCurrentIndex(): void {
    const n = this.turnOrder.length
    for (let i = 1; i <= n; i++) {
      const idx = (this.currentPlayerIndex + i) % n
      const p = this.playerById(this.turnOrder[idx]!)
      if (p?.alive) { this.currentPlayerIndex = idx; this.moveStepsTaken = 0; return }
    }
  }

  private checkAndSkipBlockedPlayers(): GameEvent[] {
    const events: GameEvent[] = []
    for (let guard = 0; guard < this.players.length; guard++) {
      const player = this.currentLivePlayerOrNull()
      if (!player) break
      if (this.canMoveInAnyDirection(player)) { this.phase = 'move'; break }
      events.push(...this.eliminatePlayer(player.id, 'blocked'))
      if (this.aliveCount() <= 1) { events.push(...this.endRound()); return events }
      this.advanceCurrentIndex()
    }
    return events
  }

  // ── Item helpers ────────────────────────────────────────────────────────────

  private itemCtx(): ItemContext {
    return {
      grid: this.grid,
      gridSize: this.gridSize,
      players: this.players,
      activeVolcanoes: this.activeVolcanoes,
      activeGuidedBombs: this.activeGuidedBombs,
      activePortals: this.activePortals,
      eliminate: (id, reason) => this.eliminatePlayer(id, reason),
      nextId: () => String(++this.idCounter),
    }
  }

  private validateAndUseItem(player: PlayerState, item: ItemType): void {
    if (!player.items.available.includes(item)) throw new Error(`Item ${item} not in loadout`)
    if (player.items.used.includes(item)) throw new Error(`Item ${item} already used`)
    player.items.used.push(item)
  }

  private processCycle(): GameEvent[] {
    return processCycleEffects(this.itemCtx())
  }

  // ── Actions ─────────────────────────────────────────────────────────────────

  private fireBomb(player: PlayerState, direction: Direction): GameEvent[] {
    const delta = directionDelta(direction)
    const cells: Position[] = []
    const events: GameEvent[] = []
    let pos: Position = { ...player.position }

    for (let i = 0; i < BOMB_RANGE; i++) {
      const next: Position = { row: pos.row + delta.row, col: pos.col + delta.col }
      if (!inBounds(next, this.gridSize)) break
      const cell = this.grid[next.row]![next.col]
      if (cell === 'wall_item') break
      this.grid[next.row]![next.col] = 'trail'
      cells.push({ ...next })
      for (const p of this.players) {
        if (p.alive && posEqual(p.position, next)) events.push(...this.eliminatePlayer(p.id, 'bomb'))
      }
      pos = next
    }

    return [{ type: 'bomb_fired', playerId: player.id, direction, cells }, ...events]
  }

  private placeWall(player: PlayerState, direction: Direction): GameEvent[] {
    const cells = wallCells(player.position, direction, this.gridSize)
    for (const c of cells) this.grid[c.row]![c.col] = 'wall_item'
    return [{ type: 'wall_placed', playerId: player.id, cells }]
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  private eliminatePlayer(playerId: string, reason: 'blocked' | 'bomb' | 'volcano'): GameEvent[] {
    const p = this.playerById(playerId)
    if (!p || !p.alive) return []
    p.alive = false
    p.eliminatedOrder = ++this.eliminationCounter
    this.playersToActThisCycle.delete(playerId)
    return [{ type: 'player_eliminated', playerId, reason }]
  }

  private canMoveInAnyDirection(player: PlayerState): boolean {
    return (['up', 'down', 'left', 'right'] as Direction[]).some(dir => {
      const delta = directionDelta(dir)
      const next: Position = { row: player.position.row + delta.row, col: player.position.col + delta.col }
      if (!inBounds(next, this.gridSize)) return false
      const cell = this.grid[next.row]![next.col]
      if (cell !== 'empty' && cell !== 'portal') return false
      if (this.players.some(p => p.alive && p.id !== player.id && posEqual(p.position, next))) return false
      if (this.activeGuidedBombs.some(b => posEqual(b.position, next))) return false
      return true
    })
  }

  private aliveCount(): number { return this.players.filter(p => p.alive).length }
  private playerById(id: string): PlayerState | undefined { return this.players.find(p => p.id === id) }

  private currentLivePlayer(): PlayerState {
    const id = this.turnOrder[this.currentPlayerIndex]
    const p = this.playerById(id!)
    if (!p || !p.alive) throw new Error('Internal: no live current player')
    return p
  }

  private currentLivePlayerOrNull(): PlayerState | null {
    const id = this.turnOrder[this.currentPlayerIndex]
    const p = this.playerById(id!)
    return p?.alive ? p : null
  }
}
