<template>
  <canvas
    ref="canvasEl"
    :width="SIZE"
    :height="SIZE"
    class="game-canvas"
    :style="{ cursor: canvasCursor }"
    @mousemove="onMouseMove"
    @mouseleave="onMouseLeave"
    @click="onClick"
  />
</template>

<script setup lang="ts">
import { ref, watch, onMounted, computed } from 'vue'
import type { FullGameState, Position } from '@warblock/shared'
import { GRID_SIZE } from '@warblock/shared'
import type { CanvasOverlay } from '../game/gameUtils'

const CELL = 36
const SIZE = GRID_SIZE * CELL

const C = {
  bg:       '#0d1117',
  empty:    '#161b22',
  trail:    '#0f3460',
  wallItem: '#e94560',
  gridLine: '#21262d',
  players:  ['#4cc9f0', '#f72585', '#7209b7', '#3a0ca3'] as const,
}

const props = defineProps<{
  state: FullGameState
  overlay?: CanvasOverlay
}>()

const emit = defineEmits<{
  'cell-click': [pos: Position]
  'cell-hover': [pos: Position | null]
}>()

const canvasEl = ref<HTMLCanvasElement>()

const canvasCursor = computed(() => {
  const o = props.overlay
  if (!o) return 'default'
  if (o.stepTargets.length > 0 || o.actionTargets?.length > 0 || o.actionPreview) return 'pointer'
  return 'default'
})

// ---------------------------------------------------------------------------
// Mouse events
// ---------------------------------------------------------------------------

function cellFromEvent(e: MouseEvent): Position | null {
  const canvas = canvasEl.value
  if (!canvas) return null
  const rect = canvas.getBoundingClientRect()
  const scaleX = canvas.width  / rect.width
  const scaleY = canvas.height / rect.height
  const row = Math.floor((e.clientY - rect.top)  * scaleY / CELL)
  const col = Math.floor((e.clientX - rect.left) * scaleX / CELL)
  if (row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) return null
  return { row, col }
}

function onMouseMove(e: MouseEvent) { emit('cell-hover', cellFromEvent(e)) }
function onMouseLeave()             { emit('cell-hover', null) }
function onClick(e: MouseEvent)     {
  const cell = cellFromEvent(e)
  if (cell) emit('cell-click', cell)
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------

function draw() {
  const ctx = canvasEl.value?.getContext('2d')
  if (!ctx) return
  const { grid, players, turnOrder, currentPlayerIndex } = props.state
  const o = props.overlay

  // Background
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, SIZE, SIZE)

  // Cells
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const cell = grid[r]![c]
      const x = c * CELL
      const y = r * CELL
      if (cell === 'trail') {
        ctx.fillStyle = C.trail
        ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2)
        ctx.fillStyle = '#0a2647'
        ctx.fillRect(x + 6, y + 6, CELL - 12, CELL - 12)
      } else if (cell === 'wall_item') {
        ctx.fillStyle = C.wallItem
        ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2)
      } else {
        ctx.fillStyle = C.empty
        ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2)
      }
    }
  }

  // Overlay: pending trail cells (blue tint)
  if (o?.trailPreview.length) {
    for (const p of o.trailPreview) {
      const x = p.col * CELL
      const y = p.row * CELL
      ctx.fillStyle = 'rgba(79,172,254,0.3)'
      ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2)
      ctx.strokeStyle = 'rgba(79,172,254,0.7)'
      ctx.lineWidth = 2
      ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4)
    }
  }

  // Overlay: action targets — direction indicators before first click (amber)
  if (o?.actionTargets?.length) {
    for (const p of o.actionTargets) {
      const x = p.col * CELL
      const y = p.row * CELL
      ctx.fillStyle = 'rgba(251,191,36,0.2)'
      ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2)
      ctx.strokeStyle = '#fbbf24'
      ctx.lineWidth = 2
      ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4)
    }
  }

  // Overlay: step targets (green — cells the player can click to move)
  if (o?.stepTargets.length) {
    for (const p of o.stepTargets) {
      const x = p.col * CELL
      const y = p.row * CELL
      ctx.fillStyle = 'rgba(74,222,128,0.2)'
      ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2)
      ctx.strokeStyle = '#4ade80'
      ctx.lineWidth = 2
      ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4)
    }
  }

  // Overlay: action preview
  if (o?.actionPreview) {
    const { type, cells } = o.actionPreview
    for (const p of cells) {
      const x = p.col * CELL
      const y = p.row * CELL
      if (type === 'bomb') {
        ctx.fillStyle = 'rgba(233,69,96,0.4)'
        ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2)
        ctx.strokeStyle = '#e94560'
        ctx.lineWidth = 2
        ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4)
      } else {
        ctx.fillStyle = 'rgba(250,204,21,0.4)'
        ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2)
        ctx.strokeStyle = '#facc15'
        ctx.lineWidth = 2
        ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4)
      }
    }
  }

  // Grid lines
  ctx.strokeStyle = C.gridLine
  ctx.lineWidth = 1
  for (let i = 0; i <= GRID_SIZE; i++) {
    ctx.beginPath(); ctx.moveTo(i * CELL, 0);    ctx.lineTo(i * CELL, SIZE); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0,        i * CELL); ctx.lineTo(SIZE, i * CELL); ctx.stroke()
  }

  // Players (use pendingPos for the current player if available)
  const currentId = turnOrder[currentPlayerIndex]
  players.forEach((p, i) => {
    if (!p.alive) return
    const pos = (o?.pendingPos && p.id === currentId) ? o.pendingPos : p.position
    const cx = pos.col * CELL + CELL / 2
    const cy = pos.row * CELL + CELL / 2
    const radius = CELL * 0.38

    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.fillStyle = C.players[i % C.players.length]!
    ctx.fill()

    ctx.fillStyle = '#fff'
    ctx.font = `bold ${Math.floor(CELL * 0.4)}px monospace`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(i + 1), cx, cy)
  })
}

onMounted(draw)
watch(() => props.state,   draw)
watch(() => props.overlay, draw, { deep: true })
</script>

<style scoped>
.game-canvas {
  display: block;
  width: 100%;
  height: 100%;
  border: 1px solid #30363d;
  border-radius: 4px;
  touch-action: none;
}
</style>
