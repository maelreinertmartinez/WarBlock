export interface Player {
    id: string;
    name: string;
}
export type Direction = 'up' | 'down' | 'left' | 'right';
export type CellType = 'empty' | 'trail' | 'wall_item';
export interface Position {
    row: number;
    col: number;
}
export interface PlayerState {
    id: string;
    name: string;
    position: Position;
    alive: boolean;
    /** 1 = first eliminated this round, null = still alive or won */
    eliminatedOrder: number | null;
}
export type PlayerAction = {
    type: 'bomb';
    direction: Direction;
} | {
    type: 'wall';
    direction: Direction;
} | {
    type: 'pass';
};
export type GameEvent = {
    type: 'player_moved';
    playerId: string;
    from: Position;
    to: Position;
    trail: Position[];
} | {
    type: 'player_eliminated';
    playerId: string;
    reason: 'blocked' | 'bomb';
} | {
    type: 'bomb_fired';
    playerId: string;
    direction: Direction;
    cells: Position[];
} | {
    type: 'wall_placed';
    playerId: string;
    cells: Position[];
} | {
    type: 'round_ended';
    winnerId: string | null;
    roundScores: Record<string, number>;
} | {
    type: 'game_ended';
    scores: Record<string, number>;
};
export interface FullGameState {
    id: string;
    grid: CellType[][];
    gridSize: number;
    players: PlayerState[];
    /** Cumulative scores across all rounds */
    scores: Record<string, number>;
    /** Player IDs in turn order for the current round */
    turnOrder: string[];
    currentPlayerIndex: number;
    phase: 'waiting' | 'move' | 'action' | 'finished';
    /** Current manche (1–3) */
    round: number;
    status: 'waiting' | 'running' | 'finished';
}
/** Kept for backward compatibility with Phase 0 stubs */
export interface GameState {
    id: string;
    players: Player[];
    turn: number;
    status: 'waiting' | 'running' | 'finished';
}
//# sourceMappingURL=types.d.ts.map