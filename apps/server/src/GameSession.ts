import { GameEngine } from '@warblock/engine'
import type { Direction, FullGameState, GameEvent, ItemType, PlayerAction, Position } from '@warblock/shared'

const ALL_ITEMS: ItemType[] = ['volcano', 'teleporter', 'mega_bomb', 'guided_bomb']

export class GameSession {
  readonly engine: GameEngine
  private engineIdMap: Map<string, string>

  constructor(players: Array<{ serverId: string; name: string }>) {
    this.engine = new GameEngine(`game-${Date.now()}`)
    this.engineIdMap = new Map()
    players.forEach((p, i) => {
      const eid = `p${i + 1}`
      this.engineIdMap.set(p.serverId, eid)
      this.engine.addPlayer({ id: eid, name: p.name })
      this.engine.setPlayerItems(eid, ALL_ITEMS)
    })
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
    return this.engine.move(this.eid(serverPlayerId), direction, steps)
  }

  movePath(serverPlayerId: string, path: Position[]): GameEvent[] {
    return this.engine.movePath(this.eid(serverPlayerId), path)
  }

  moveStep(serverPlayerId: string, to: Position): GameEvent[] {
    return this.engine.moveStep(this.eid(serverPlayerId), to)
  }

  performAction(serverPlayerId: string, action: PlayerAction): GameEvent[] {
    return this.engine.performAction(this.eid(serverPlayerId), action)
  }

  getEngineId(serverPlayerId: string): string {
    return this.eid(serverPlayerId)
  }

  private eid(serverPlayerId: string): string {
    const id = this.engineIdMap.get(serverPlayerId)
    if (!id) throw new Error('Unknown player')
    return id
  }
}
