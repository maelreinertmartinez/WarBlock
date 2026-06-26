<template>
  <div class="game-layout">

    <!-- ── Mobile-only top bar ── -->
    <header class="mobile-header">
      <span class="mh-round">Manche {{ state.round }}/3</span>
      <span class="mh-scores">
        <span :style="{ color: PLAYER_COLORS[0] }">{{ state.players[0]?.name }}</span>
        <strong class="mh-nums">
          {{ state.scores[state.players[0]?.id ?? ''] ?? 0 }}
          –
          {{ state.scores[state.players[1]?.id ?? ''] ?? 0 }}
        </strong>
        <span :style="{ color: PLAYER_COLORS[1] }">{{ state.players[1]?.name }}</span>
      </span>
    </header>

    <!-- ── Grid viewport (zoom + pan) ── -->
    <div class="grid-area">
      <div
        ref="viewportRef"
        class="grid-viewport"
        @wheel.prevent="onWheel"
        @mousedown="onMouseDown"
        @touchstart.passive="onTouchStart"
        @touchmove.prevent="onTouchMove"
        @touchend="onTouchEnd"
      >
        <div class="canvas-positioner" :style="canvasPositionerStyle">
          <GameCanvas
            :state="state"
            :overlay="overlay"
            @cell-click="onCellClick"
          />
        </div>
      </div>
      <div v-if="toast" class="toast">{{ toast }}</div>
    </div>

    <!-- ── Control panel ── -->
    <aside class="control-panel">

      <!-- Desktop HUD (hidden on mobile) -->
      <div class="panel-hud">
        <div class="panel-round">Manche {{ state.round }}/3</div>
        <div class="panel-scores">
          <span :style="{ color: PLAYER_COLORS[0] }">{{ state.players[0]?.name }}</span>
          <strong class="panel-score-nums">
            {{ state.scores[state.players[0]?.id ?? ''] ?? 0 }}
            –
            {{ state.scores[state.players[1]?.id ?? ''] ?? 0 }}
          </strong>
          <span :style="{ color: PLAYER_COLORS[1] }">{{ state.players[1]?.name }}</span>
        </div>
      </div>

      <!-- Status text -->
      <div class="panel-status">
        <template v-if="aiThinking">🤖 IA réfléchit…</template>
        <template v-else-if="isHumanTurn && state.phase === 'move' && state.moveStepsTaken === 0">
          Clique une case adjacente (max 5)
        </template>
        <template v-else-if="isHumanTurn && state.phase === 'move' && state.moveStepsTaken > 0">
          {{ state.moveStepsTaken }}/5 — déplace encore ou choisis une action
        </template>
        <template v-else-if="isHumanTurn && state.phase === 'action' && !selectedAction">
          Choisis une action
        </template>
        <template v-else-if="isHumanTurn && state.phase === 'action' && selectedAction && !pendingActionPreview">
          1er clic → prévisualiser
        </template>
        <template v-else-if="isHumanTurn && state.phase === 'action' && pendingActionPreview">
          2e clic → confirmer
        </template>
      </div>

      <!-- Separator -->
      <div class="panel-sep" />

      <!-- Actions -->
      <div class="panel-actions">
        <button
          class="action-item"
          :class="{
            active: isActionPhase && selectedAction === 'bomb',
            inactive: !isActionPhase
          }"
          :disabled="!isActionPhase"
          @click="toggleAction('bomb')"
        >
          <span class="action-icon">💣</span>
          <span class="action-label">Bombe</span>
        </button>
        <button
          class="action-item"
          :class="{
            active: isActionPhase && selectedAction === 'wall',
            inactive: !isActionPhase
          }"
          :disabled="!isActionPhase"
          @click="toggleAction('wall')"
        >
          <span class="action-icon">🧱</span>
          <span class="action-label">Mur</span>
        </button>
        <button
          class="action-item pass-item"
          :class="{ inactive: !isActionPhase }"
          :disabled="!isActionPhase"
          @click="doAction({ type: 'pass' })"
        >
          <span class="action-icon">⏭</span>
          <span class="action-label">Passer</span>
        </button>
      </div>

      <!-- Separator -->
      <div class="panel-sep" />

      <!-- Items (Phase 4) -->
      <template v-if="humanItems.available.length">
        <div class="panel-consumables-header">Items :</div>
        <div class="panel-actions">
          <button
            v-for="item in humanItems.available"
            :key="item"
            class="action-item"
            :class="{
              active: selectedAction === item,
              inactive: humanItems.used.includes(item) || isItemDisabled(item),
            }"
            :disabled="!isActionPhase || humanItems.used.includes(item) || isItemDisabled(item)"
            @click="useItem(item)"
          >
            <span class="action-icon">{{ ITEM_META[item].icon }}</span>
            <span class="action-label">{{ ITEM_META[item].label }}</span>
            <span v-if="humanItems.used.includes(item)" class="item-used-badge">✓</span>
          </button>
          <!-- Guided bomb controls -->
          <template v-if="hasActiveGuidedBomb">
            <button
              class="action-item"
              :class="{ active: selectedAction === 'move_guided_bomb' }"
              :disabled="!isActionPhase || activeGuidedBombTurnsLeft <= 0"
              @click="toggleAction('move_guided_bomb')"
            >
              <span class="action-icon">➡️</span>
              <span class="action-label">Déplacer ({{ activeGuidedBombTurnsLeft }})</span>
            </button>
            <button
              class="action-item"
              :disabled="!isActionPhase"
              @click="doAction({ type: 'explode_guided_bomb' })"
            >
              <span class="action-icon">💥</span>
              <span class="action-label">Exploser</span>
            </button>
          </template>
        </div>
      </template>

      <!-- Abandon (mobile inline) -->
      <button class="btn-abandon-inline" @click="emit('abandon')">Abandonner</button>

    </aside>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import GameCanvas from './GameCanvas.vue'
import { GameEngine } from '@warblock/engine'
import { computeAIMove, computeAIAction } from '../game/AIPlayer'
import type { Direction, FullGameState, PlayerAction, Position, ItemType } from '@warblock/shared'
import { getUnlockedItems } from '@warblock/engine'
import {
  inBounds, dirDelta, adjacentDirection, hoverDirection,
  bombPreviewCells, wallPreviewCells, megaBombPreviewCells,
  volcanoPreviewLayers, teleporterPreviewCells,
  EMPTY_OVERLAY,
} from '../game/gameUtils'
import type { CanvasOverlay } from '../game/gameUtils'

const HUMAN_ID = 'p1'
const AI_ID    = 'p2'
const AI_DELAY_MOVE   = 700
const AI_DELAY_ACTION = 450
const PLAYER_COLORS   = ['#4cc9f0', '#f72585', '#7209b7', '#3a0ca3']

const emit = defineEmits<{
  'game-over': [scores: Record<string, number>]
  'abandon': []
}>()

const GAMES_PLAYED = 10  // unlock all items — wire to persistence later
const ALL_ITEMS: ItemType[] = ['volcano', 'teleporter', 'mega_bomb', 'guided_bomb']

const engine = new GameEngine('local')
engine.addPlayer({ id: HUMAN_ID, name: 'Toi' })
engine.addPlayer({ id: AI_ID, name: 'IA' })
engine.setPlayerItems(HUMAN_ID, ALL_ITEMS)
engine.start()

const state      = ref<FullGameState>(engine.getState() as FullGameState)
const toast      = ref('')
const aiThinking = ref(false)

type ActionMode = 'bomb' | 'wall' | ItemType | 'move_guided_bomb' | null
const selectedAction = ref<ActionMode>(null)
/** Direction chosen on first canvas click (action phase) — second click confirms */
const pendingActionPreview = ref<{ direction: Direction; cells: Position[]; layers?: { cells: Position[]; alpha: number }[] } | null>(null)

// ── Zoom / pan ──────────────────────────────────────────────────────────────
const viewportRef = ref<HTMLElement | null>(null)
const zoom    = ref(1.0)
const panX    = ref(0)
const panY    = ref(0)
let vpW = 0
let vpH = 0
let lastInteractionWasDrag = false

const canvasPositionerStyle = computed(() => {
  const size = Math.min(vpW || 540, vpH || 540) * zoom.value
  const left = (vpW || 540) / 2 - size / 2 + panX.value
  const top  = (vpH || 540) / 2 - size / 2 + panY.value
  return { position: 'absolute' as const, left: `${left}px`, top: `${top}px`, width: `${size}px`, height: `${size}px` }
})

function clampPan() {
  const base = Math.min(vpW, vpH)
  const size = base * zoom.value
  const maxX = Math.max(0, (size - vpW) / 2 + base * 0.15)
  const maxY = Math.max(0, (size - vpH) / 2 + base * 0.15)
  panX.value = Math.max(-maxX, Math.min(maxX, panX.value))
  panY.value = Math.max(-maxY, Math.min(maxY, panY.value))
}

function zoomAt(mx: number, my: number, factor: number) {
  const newZoom = Math.max(0.4, Math.min(4, zoom.value * factor))
  const base    = Math.min(vpW, vpH)
  const oldSize = base * zoom.value
  const newSize = base * newZoom
  const canvasL = vpW / 2 - oldSize / 2 + panX.value
  const canvasT = vpH / 2 - oldSize / 2 + panY.value
  const cx = (mx - canvasL) / oldSize
  const cy = (my - canvasT) / oldSize
  panX.value = mx - cx * newSize - (vpW / 2 - newSize / 2)
  panY.value = my - cy * newSize - (vpH / 2 - newSize / 2)
  zoom.value = newZoom
  clampPan()
}

function onWheel(e: WheelEvent) {
  const rect = viewportRef.value!.getBoundingClientRect()
  zoomAt(e.clientX - rect.left, e.clientY - rect.top, e.deltaY < 0 ? 1.15 : 1 / 1.15)
}

// Desktop drag
function onMouseDown(e: MouseEvent) {
  const startX = e.clientX, startY = e.clientY
  const startPX = panX.value, startPY = panY.value
  let moved = false

  const onMove = (ev: MouseEvent) => {
    const dx = ev.clientX - startX, dy = ev.clientY - startY
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      moved = true
      panX.value = startPX + dx
      panY.value = startPY + dy
      clampPan()
    }
  }
  const onUp = () => {
    lastInteractionWasDrag = moved
    document.removeEventListener('mousemove', onMove)
    document.removeEventListener('mouseup', onUp)
  }
  document.addEventListener('mousemove', onMove)
  document.addEventListener('mouseup', onUp)
}

// Mobile pinch + single-finger drag
let pinchStartDist = 0, pinchStartZoom = 0
let pinchCX = 0, pinchCY = 0
let pinchStartPX = 0, pinchStartPY = 0
let pinchStartBase = 0
let touchStartX = 0, touchStartY = 0
let touchStartPX = 0, touchStartPY = 0
let touchMoved = false

function onTouchStart(e: TouchEvent) {
  if (e.touches.length === 2) {
    const t1 = e.touches[0]!, t2 = e.touches[1]!
    pinchStartDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY)
    pinchStartZoom = zoom.value
    pinchStartBase = Math.min(vpW, vpH)
    const rect = viewportRef.value!.getBoundingClientRect()
    pinchCX = (t1.clientX + t2.clientX) / 2 - rect.left
    pinchCY = (t1.clientY + t2.clientY) / 2 - rect.top
    pinchStartPX = panX.value
    pinchStartPY = panY.value
  } else if (e.touches.length === 1) {
    touchStartX = e.touches[0]!.clientX
    touchStartY = e.touches[0]!.clientY
    touchStartPX = panX.value
    touchStartPY = panY.value
    touchMoved = false
  }
}

function onTouchMove(e: TouchEvent) {
  if (e.touches.length === 2) {
    const t1 = e.touches[0]!, t2 = e.touches[1]!
    const dist  = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY)
    const scale = dist / pinchStartDist
    const newZoom = Math.max(0.4, Math.min(4, pinchStartZoom * scale))
    const oldSize = pinchStartBase * pinchStartZoom
    const newSize = pinchStartBase * newZoom
    const canvasL = vpW / 2 - oldSize / 2 + pinchStartPX
    const canvasT = vpH / 2 - oldSize / 2 + pinchStartPY
    const cx = (pinchCX - canvasL) / oldSize
    const cy = (pinchCY - canvasT) / oldSize
    panX.value = pinchCX - cx * newSize - (vpW / 2 - newSize / 2)
    panY.value = pinchCY - cy * newSize - (vpH / 2 - newSize / 2)
    zoom.value = newZoom
    clampPan()
  } else if (e.touches.length === 1) {
    const dx = e.touches[0]!.clientX - touchStartX
    const dy = e.touches[0]!.clientY - touchStartY
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      touchMoved = true
      panX.value = touchStartPX + dx
      panY.value = touchStartPY + dy
      clampPan()
    }
  }
}

function onTouchEnd() {
  lastInteractionWasDrag = touchMoved
  touchMoved = false
}

let resizeObserver: ResizeObserver | null = null

let toastTimer = 0

const currentPlayerId = computed(() => state.value.turnOrder[state.value.currentPlayerIndex])
const isHumanTurn     = computed(() => currentPlayerId.value === HUMAN_ID)
const isActionPhase   = computed(() =>
  isHumanTurn.value && !aiThinking.value &&
  (state.value.phase === 'action' || (state.value.phase === 'move' && state.value.moveStepsTaken >= 1))
)

const humanPlayer = computed(() => state.value.players.find(p => p.id === HUMAN_ID))

const overlay = computed((): CanvasOverlay => {
  if (!isHumanTurn.value || aiThinking.value) return EMPTY_OVERLAY
  const s = state.value

  if (s.phase === 'move') {
    const playerPos = humanPlayer.value?.position
    if (!playerPos) return EMPTY_OVERLAY
    const stepTargets: Position[] = []
    if (s.moveStepsTaken < 5) {
      for (const d of (['up', 'down', 'left', 'right'] as Direction[])) {
        const dv = dirDelta(d)
        const next: Position = { row: playerPos.row + dv.row, col: playerPos.col + dv.col }
        const cellType = s.grid[next.row]?.[next.col]
        const isOccupied = s.players.some(p => p.alive && p.id !== HUMAN_ID && p.position.row === next.row && p.position.col === next.col)
        const hasBomb = s.activeGuidedBombs.some(b => b.position.row === next.row && b.position.col === next.col)
        if (inBounds(next) && (cellType === 'empty' || cellType === 'portal') && !isOccupied && !hasBomb)
          stepTargets.push(next)
      }
    }
    if (selectedAction.value && s.moveStepsTaken >= 1) {
      const mode = selectedAction.value
      // Teleporter: show all destinations immediately (no direction click needed)
      if (mode === 'teleporter') {
        return { ...EMPTY_OVERLAY, actionPreview: { type: 'teleporter', cells: teleporterPreviewCells(playerPos, s.grid) } }
      }
      if (pendingActionPreview.value) {
        return { ...EMPTY_OVERLAY, actionPreview: { type: mode, cells: pendingActionPreview.value.cells, layers: pendingActionPreview.value.layers } }
      }
      const refPos = mode === 'move_guided_bomb'
        ? (s.activeGuidedBombs.find(b => b.ownerId === HUMAN_ID)?.position ?? playerPos)
        : playerPos
      const actionTargets: Position[] = []
      for (const d2 of (['up', 'down', 'left', 'right'] as Direction[])) {
        const dv2 = dirDelta(d2)
        const first: Position = { row: refPos.row + dv2.row, col: refPos.col + dv2.col }
        if (inBounds(first)) actionTargets.push(first)
      }
      return { trailPreview: [], pendingPos: null, stepTargets: [], actionTargets, actionPreview: null }
    }
    return { trailPreview: [], pendingPos: null, stepTargets, actionTargets: [], actionPreview: null }
  }

  if (s.phase === 'action' && selectedAction.value) {
    const playerPos = humanPlayer.value?.position
    if (!playerPos) return EMPTY_OVERLAY
    const mode = selectedAction.value

    // Teleporter: show all destinations immediately
    if (mode === 'teleporter') {
      return { ...EMPTY_OVERLAY, actionPreview: { type: 'teleporter', cells: teleporterPreviewCells(playerPos, s.grid) } }
    }

    if (pendingActionPreview.value) {
      return {
        ...EMPTY_OVERLAY,
        actionPreview: {
          type: mode,
          cells: pendingActionPreview.value.cells,
          layers: pendingActionPreview.value.layers,
        },
      }
    }

    const refPos = mode === 'move_guided_bomb'
      ? (s.activeGuidedBombs.find(b => b.ownerId === HUMAN_ID)?.position ?? playerPos)
      : playerPos
    const actionTargets: Position[] = []
    for (const d of (['up', 'down', 'left', 'right'] as Direction[])) {
      const dv = dirDelta(d)
      const first: Position = { row: refPos.row + dv.row, col: refPos.col + dv.col }
      if (inBounds(first)) actionTargets.push(first)
    }
    return { ...EMPTY_OVERLAY, actionTargets }
  }

  return EMPTY_OVERLAY
})

watch([() => state.value.phase, () => state.value.currentPlayerIndex], () => {
  selectedAction.value       = null
  pendingActionPreview.value = null
})

function showToast(msg: string) {
  toast.value = msg
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => { toast.value = '' }, 2500)
}

type Events = ReturnType<typeof engine.performAction>

function refresh(events: Events) {
  state.value = engine.getState() as FullGameState
  for (const ev of events) {
    if (ev.type === 'round_ended') {
      const w = ev.winnerId
      showToast(w ? (w === HUMAN_ID ? '✅ Tu gagnes la manche !' : '🤖 L\'IA gagne la manche !') : '🤝 Égalité !')
    }
    if (ev.type === 'game_ended') {
      const s = ev.scores
      showToast(s[HUMAN_ID]! > s[AI_ID]! ? '🏆 Victoire !' : s[HUMAN_ID]! < s[AI_ID]! ? '💀 Défaite…' : '🤝 Égalité !')
      setTimeout(() => emit('game-over', ev.scores), 1800)
      return
    }
  }
  if (state.value.status === 'running' && !isHumanTurn.value && !aiThinking.value) runAI()
}

function onCellClick(cell: Position) {
  if (lastInteractionWasDrag) { lastInteractionWasDrag = false; return }
  if (!isHumanTurn.value || aiThinking.value) return
  if (state.value.phase === 'move') handleMoveClick(cell)
  else if (state.value.phase === 'action') handleActionClick(cell)
}

function handleMoveClick(cell: Position) {
  // If an action/item is selected, all clicks go to action handler
  if (selectedAction.value) { handleActionClick(cell); return }
  const playerPos = humanPlayer.value?.position
  if (!playerPos) return
  if (!adjacentDirection(playerPos, cell)) return
  try { refresh(engine.moveStep(HUMAN_ID, cell)) } catch (e) { showToast((e as Error).message) }
}

function handleActionClick(cell: Position) {
  if (!selectedAction.value) return
  const playerPos = humanPlayer.value?.position
  if (!playerPos) return
  const mode = selectedAction.value

  // For move_guided_bomb, direction is relative to the bomb's position
  const refPos = mode === 'move_guided_bomb'
    ? (state.value.activeGuidedBombs.find(b => b.ownerId === HUMAN_ID)?.position ?? playerPos)
    : playerPos

  // Teleporter: 1-click confirm — destinations shown immediately in overlay
  if (mode === 'teleporter') {
    const dir = hoverDirection(playerPos, cell)
    if (!dir) return
    doAction({ type: 'use_teleporter', direction: dir })
    selectedAction.value = null
    return
  }

  const dir = hoverDirection(refPos, cell)
  if (!dir) return

  if (!pendingActionPreview.value) {
    let cells: Position[] = []
    let layers = undefined
    if (mode === 'bomb') {
      cells = bombPreviewCells(state.value.grid, playerPos, dir)
    } else if (mode === 'wall') {
      cells = wallPreviewCells(playerPos, dir)
    } else if (mode === 'mega_bomb') {
      cells = megaBombPreviewCells(state.value.grid, playerPos, dir)
    } else if (mode === 'volcano') {
      const d = dirDelta(dir)
      const center = { row: playerPos.row + d.row, col: playerPos.col + d.col }
      cells = inBounds(center) ? [center] : []
      layers = volcanoPreviewLayers(center)
    } else if (mode === 'guided_bomb') {
      const d = dirDelta(dir)
      const target = { row: playerPos.row + d.row, col: playerPos.col + d.col }
      cells = inBounds(target) ? [target] : []
    } else if (mode === 'move_guided_bomb') {
      const d = dirDelta(dir)
      const target = { row: refPos.row + d.row, col: refPos.col + d.col }
      cells = inBounds(target) ? [target] : []
    }
    pendingActionPreview.value = { direction: dir, cells, layers }
  } else {
    const confirmedDir = pendingActionPreview.value.direction
    if (mode === 'bomb' || mode === 'wall') {
      doAction({ type: mode, direction: confirmedDir })
    } else if (mode === 'volcano')          doAction({ type: 'use_volcano',     direction: confirmedDir })
    else if (mode === 'mega_bomb')          doAction({ type: 'use_mega_bomb',   direction: confirmedDir })
    else if (mode === 'guided_bomb')        doAction({ type: 'use_guided_bomb', direction: confirmedDir })
    else if (mode === 'move_guided_bomb')   doAction({ type: 'move_guided_bomb', direction: confirmedDir })
    pendingActionPreview.value = null
    selectedAction.value = null
  }
}

function toggleAction(type: NonNullable<ActionMode>) {
  if (!isActionPhase.value) return
  if (selectedAction.value === type) {
    selectedAction.value = null
    pendingActionPreview.value = null
  } else {
    selectedAction.value = type
    pendingActionPreview.value = null
  }
}

const ITEM_META: Record<ItemType, { icon: string; label: string; needsDir: boolean }> = {
  volcano:     { icon: '🌋', label: 'Volcan',      needsDir: true  },
  teleporter:  { icon: '🌀', label: 'Téléporteur', needsDir: false },
  mega_bomb:   { icon: '💥', label: 'Mega Bombe',  needsDir: true  },
  guided_bomb: { icon: '🚀', label: 'Bombe guidée', needsDir: true  },
}

const humanItems = computed(() => {
  const player = humanPlayer.value
  if (!player) return { available: [] as ItemType[], used: [] as ItemType[] }
  return player.items
})

const humanOnBorder = computed(() => {
  const pos = humanPlayer.value?.position
  if (!pos) return false
  const g = state.value.gridSize
  return pos.row === 0 || pos.row === g - 1 || pos.col === 0 || pos.col === g - 1
})

function isItemDisabled(item: ItemType): boolean {
  if (item === 'teleporter') return !humanOnBorder.value
  return false
}

const hasActiveGuidedBomb = computed(() =>
  state.value.activeGuidedBombs.some(b => b.ownerId === HUMAN_ID),
)

const activeGuidedBombTurnsLeft = computed(() =>
  state.value.activeGuidedBombs.find(b => b.ownerId === HUMAN_ID)?.turnsLeft ?? 0,
)

function useItem(item: ItemType) {
  if (!isActionPhase.value) return
  if (humanItems.value.used.includes(item)) return
  toggleAction(item)
}

function doAction(action: PlayerAction) {
  if (!isHumanTurn.value) return
  if (state.value.phase !== 'action' && state.value.phase !== 'move') return
  try { refresh(engine.performAction(HUMAN_ID, action)) } catch (e) { showToast((e as Error).message) }
}

function runAI() {
  if (aiThinking.value || state.value.status !== 'running') return
  aiThinking.value = true
  setTimeout(() => {
    if (state.value.status !== 'running') { aiThinking.value = false; return }
    const { direction, steps } = computeAIMove(state.value, AI_ID)
    try { engine.move(AI_ID, direction, steps) } catch { aiThinking.value = false; return }
    state.value = engine.getState() as FullGameState
    setTimeout(() => {
      if (state.value.status !== 'running') { aiThinking.value = false; return }
      const events = engine.performAction(AI_ID, computeAIAction(state.value, AI_ID))
      aiThinking.value = false
      refresh(events)
    }, AI_DELAY_ACTION)
  }, AI_DELAY_MOVE)
}

const DIR_KEY: Record<string, Direction> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
}
let kbdSteps = 0
let kbdActionMode: 'bomb' | 'wall' | null = null

function handleKey(e: KeyboardEvent) {
  if (state.value.status !== 'running' || !isHumanTurn.value || aiThinking.value) return
  if (state.value.phase === 'move') {
    const n = parseInt(e.key)
    if (n >= 1 && n <= 5) { kbdSteps = n; return }
    if (DIR_KEY[e.key] && kbdSteps > 0) {
      try { refresh(engine.move(HUMAN_ID, DIR_KEY[e.key]!, kbdSteps)) } catch (err) { showToast((err as Error).message) }
      kbdSteps = 0
    }
  }
  if (state.value.phase === 'action') {
    if (e.key === 'b' || e.key === 'B') { kbdActionMode = 'bomb'; return }
    if (e.key === 'w' || e.key === 'W') { kbdActionMode = 'wall'; return }
    if ((e.key === ' ' || e.key === 'Enter') && !kbdActionMode) { doAction({ type: 'pass' }); return }
    if (DIR_KEY[e.key] && kbdActionMode) { doAction({ type: kbdActionMode, direction: DIR_KEY[e.key]! }); kbdActionMode = null }
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKey)
  if (!isHumanTurn.value) runAI()
  resizeObserver = new ResizeObserver(entries => {
    const rect = entries[0]!.contentRect
    vpW = rect.width
    vpH = rect.height
    clampPan()
  })
  if (viewportRef.value) {
    resizeObserver.observe(viewportRef.value)
    vpW = viewportRef.value.clientWidth
    vpH = viewportRef.value.clientHeight
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKey)
  clearTimeout(toastTimer)
  resizeObserver?.disconnect()
})
</script>

<style scoped>
/* ── Layout ── */
.game-layout {
  display: flex;
  flex-direction: row;
  width: 100%;
  height: 100%;
  background: #0d1117;
  font-family: 'Segoe UI', monospace, sans-serif;
  color: #c9d1d9;
}

.mobile-header { display: none; }

/* ── Grid area ── */
.grid-area {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.grid-viewport {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.grid-viewport:active { cursor: grabbing; }

.canvas-positioner { position: absolute; }

.toast {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  padding: 8px 20px;
  background: #1f2937;
  border: 1px solid #374151;
  border-radius: 6px;
  font-size: 1rem;
  font-weight: 600;
  color: #f9fafb;
  pointer-events: none;
  white-space: nowrap;
  z-index: 10;
}

/* ── Control panel (desktop right column) ── */
.control-panel {
  width: 180px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: #0d1117;
  border-left: 1px solid #30363d;
  overflow-y: auto;
}

.panel-hud {
  padding: 16px 14px 12px;
}
.panel-round {
  font-size: 1rem;
  font-weight: 700;
  color: #4cc9f0;
  margin-bottom: 8px;
}
.panel-scores {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.85rem;
}
.panel-score-nums {
  font-size: 1.4rem;
  font-weight: 800;
  color: #c9d1d9;
  text-align: center;
  letter-spacing: 2px;
}

.panel-status {
  padding: 8px 14px;
  font-size: 0.82rem;
  color: #8b949e;
  min-height: 32px;
}

.btn-confirm {
  margin: 0 12px 10px;
  padding: 8px;
  background: #1f6feb;
  color: #fff;
  border: none;
  border-radius: 6px;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  text-align: center;
}
.btn-confirm:hover { background: #388bfd; }

.panel-sep {
  height: 6px;
  background: #000;
  flex-shrink: 0;
}

.panel-consumables-header {
  padding: 10px 14px 4px;
  font-size: 0.82rem;
  color: #8b949e;
}

.panel-actions {
  display: flex;
  flex-direction: column;
  padding: 4px 0;
}

.action-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  background: transparent;
  border: none;
  border-bottom: 1px solid #21262d;
  color: #c9d1d9;
  font-size: 0.9rem;
  cursor: pointer;
  text-align: left;
  transition: background 0.12s;
}
.action-item:hover:not(:disabled) { background: #161b22; }
.action-item.active { background: #1f3a5f; color: #79c0ff; }
.action-item.inactive { opacity: 0.35; cursor: default; }
.action-item.pass-item { color: #8b949e; }
.item-used-badge { font-size: 10px; color: #3fb950; margin-left: 2px; }

.action-icon { font-size: 1.2rem; flex-shrink: 0; }
.action-label { font-size: 0.88rem; }

.btn-abandon-inline {
  margin-top: auto;
  padding: 8px 14px;
  background: transparent;
  color: #484f58;
  border: none;
  border-top: 1px solid #21262d;
  font-size: 0.78rem;
  cursor: pointer;
  text-align: left;
}
.btn-abandon-inline:hover { color: #6e7681; }

/* ── Mobile layout ── */
@media (max-width: 640px) {
  .game-layout {
    flex-direction: column;
  }

  .mobile-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 14px;
    background: #0d1117;
    border-bottom: 1px solid #30363d;
    flex-shrink: 0;
  }
  .mh-round { font-size: 0.85rem; color: #8b949e; }
  .mh-scores {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.82rem;
  }
  .mh-nums { font-size: 1rem; color: #c9d1d9; margin: 0 4px; }

  .grid-area { flex: 1; min-height: 0; }

  /* Bottom bar replaces right panel */
  .control-panel {
    width: 100%;
    height: auto;
    border-left: none;
    border-top: 1px solid #30363d;
    flex-direction: row;
    align-items: stretch;
    overflow-x: auto;
    overflow-y: hidden;
    flex-shrink: 0;
  }

  .panel-hud { display: none; }
  .panel-status {
    display: none; /* too narrow on mobile */
  }
  .btn-confirm {
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0;
    border-radius: 0;
    min-width: 90px;
    font-size: 0.75rem;
    padding: 6px 8px;
    border-right: 1px solid #30363d;
  }

  .panel-sep {
    width: 6px;
    height: auto;
    background: #000;
    flex-shrink: 0;
  }

  .panel-consumables-header {
    padding: 4px 8px;
    font-size: 0.7rem;
    writing-mode: vertical-lr;
    text-orientation: mixed;
    transform: rotate(180deg);
    display: flex;
    align-items: center;
  }

  .panel-actions {
    flex-direction: row;
    padding: 0;
  }

  .action-item {
    flex-direction: column;
    gap: 3px;
    padding: 8px 12px;
    border-bottom: none;
    border-right: 1px solid #21262d;
    min-width: 56px;
    justify-content: center;
    align-items: center;
  }
  .action-icon { font-size: 1.4rem; }
  .action-label { font-size: 0.68rem; }

  .btn-abandon-inline {
    margin-top: 0;
    border-top: none;
    border-left: 1px solid #21262d;
    margin-left: auto;
    padding: 8px 10px;
    font-size: 0.7rem;
    writing-mode: vertical-lr;
    text-orientation: mixed;
    transform: rotate(180deg);
  }
}
</style>
