import { GameEngine } from '@warblock/engine'
import type { Direction, FullGameState, GameEvent, ItemType, PlayerAction, Position } from '@warblock/shared'

const ALL_ITEMS: ItemType[] = ['volcano', 'teleporter', 'mega_bomb', 'guided_bomb']

type EngineId = 'p1' | 'p2'

export class GameSession {
  readonly engine: GameEngine
  private engineIdMap: Map<string, EngineId>

  constructor(p1Id: string, p1Name: string, p2Id: string, p2Name: string) {
    this.engine = new GameEngine(`game-${Date.now()}`)
    this.engineIdMap = new Map([[p1Id, 'p1'], [p2Id, 'p2']])
    this.engine.addPlayer({ id: 'p1', name: p1Name })
    this.engine.addPlayer({ id: 'p2', name: p2Name })
    this.engine.setPlayerItems('p1', ALL_ITEMS)
    this.engine.setPlayerItems('p2', ALL_ITEMS)
    this.engine.start()
  }

  getState(): FullGameState {
    return this.engine.getState() as FullGameState
  }

  isCurrentTurn(serverPlayerId: string): boolean {
    const s = this.getState()
    const eid = this.engineIdMap.get(serverPlayerId)
    return s.turnOrder[s.currentPlayerIndex] === eid
  }

  move(serverPlayerId: string, direction: Direction, steps: number): GameEvent[] {
    const eid = this.eid(serverPlayerId)
    return this.engine.move(eid, direction, steps)
  }

  movePath(serverPlayerId: string, path: Position[]): GameEvent[] {
    const eid = this.eid(serverPlayerId)
    return this.engine.movePath(eid, path)
  }

  moveStep(serverPlayerId: string, to: Position): GameEvent[] {
    const eid = this.eid(serverPlayerId)
    return this.engine.moveStep(eid, to)
  }

  performAction(serverPlayerId: string, action: PlayerAction): GameEvent[] {
    const eid = this.eid(serverPlayerId)
    return this.engine.performAction(eid, action)
  }

  getEngineId(serverPlayerId: string): string {
    return this.eid(serverPlayerId)
  }

  private eid(serverPlayerId: string): EngineId {
    const id = this.engineIdMap.get(serverPlayerId)
    if (!id) throw new Error('Unknown player')
    return id
  }
}
