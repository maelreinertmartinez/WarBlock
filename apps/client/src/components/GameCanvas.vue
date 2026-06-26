<template>
  <canvas
    ref="canvasEl"
    :width="SIZE"
    :height="SIZE"
    :key="SIZE"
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
import type { CanvasOverlay } from '../game/gameUtils'

const CELL = 36

const props = defineProps<{
  state: FullGameState
  overlay?: CanvasOverlay
}>()

const gridSize = computed(() => props.state.gridSize)
const SIZE = computed(() => gridSize.value * CELL)

const C = {
  bg:       '#0d1117',
  empty:    '#161b22',
  trail:    '#0f3460',
  wallItem: '#e94560',
  volcano:  '#7c2d12',
  portal:   '#4c1d95',
  gridLine: '#21262d',
  players:  ['#4cc9f0', '#f72585', '#7209b7', '#3a0ca3'] as const,
}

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
  const gs = gridSize.value
  if (row < 0 || row >= gs || col < 0 || col >= gs) return null
  return { row, col }
}

function onMouseMove(e: MouseEvent) { emit('cell-hover', cellFromEvent(e)) }
function onMouseLeave()             { emit('cell-hover', null) }
function onClick(e: MouseEvent)     {
  const cell = cellFromEvent(e)
  if (cell) emit('cell-click', cell)
}

// ---------------------------------------------------------------------------
// Render helpers
// ---------------------------------------------------------------------------

function fillCell(ctx: CanvasRenderingContext2D, p: Position, color: string, inset = 1) {
  ctx.fillStyle = color
  ctx.fillRect(p.col * CELL + inset, p.row * CELL + inset, CELL - inset * 2, CELL - inset * 2)
}

function strokeCell(ctx: CanvasRenderingContext2D, p: Position, color: string, lw = 2) {
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.strokeRect(p.col * CELL + 2, p.row * CELL + 2, CELL - 4, CELL - 4)
}

// ---------------------------------------------------------------------------
// Draw
// ---------------------------------------------------------------------------

function draw() {
  const ctx = canvasEl.value?.getContext('2d')
  if (!ctx) return
  const { grid, players, turnOrder, currentPlayerIndex, activeGuidedBombs, activePortals } = props.state
  const o = props.overlay

  const gs = gridSize.value
  const sz = SIZE.value
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, sz, sz)

  // ── Cells ──
  for (let r = 0; r < gs; r++) {
    for (let c = 0; c < gs; c++) {
      const cell = grid[r]![c]
      const pos = { row: r, col: c }
      if (cell === 'trail') {
        fillCell(ctx, pos, C.trail)
        ctx.fillStyle = '#0a2647'
        ctx.fillRect(c * CELL + 6, r * CELL + 6, CELL - 12, CELL - 12)
      } else if (cell === 'wall_item') {
        fillCell(ctx, pos, C.wallItem)
      } else if (cell === 'volcano') {
        fillCell(ctx, pos, C.volcano)
        ctx.fillStyle = '#f97316'
        ctx.fillRect(c * CELL + 8, r * CELL + 8, CELL - 16, CELL - 16)
      } else if (cell === 'portal') {
        fillCell(ctx, pos, C.portal)
        ctx.fillStyle = '#a78bfa'
        ctx.fillRect(c * CELL + 8, r * CELL + 8, CELL - 16, CELL - 16)
      } else {
        fillCell(ctx, pos, C.empty)
      }
    }
  }

  // ── Overlay: trail preview ──
  if (o?.trailPreview.length) {
    for (const p of o.trailPreview) {
      fillCell(ctx, p, 'rgba(79,172,254,0.3)')
      strokeCell(ctx, p, 'rgba(79,172,254,0.7)')
    }
  }

  // ── Overlay: amber action targets ──
  if (o?.actionTargets?.length) {
    for (const p of o.actionTargets) {
      fillCell(ctx, p, 'rgba(251,191,36,0.2)')
      strokeCell(ctx, p, '#fbbf24')
    }
  }

  // ── Overlay: step targets (green) ──
  if (o?.stepTargets.length) {
    for (const p of o.stepTargets) {
      fillCell(ctx, p, 'rgba(74,222,128,0.2)')
      strokeCell(ctx, p, '#4ade80')
    }
  }

  // ── Overlay: action preview ──
  if (o?.actionPreview) {
    const { type, cells, layers } = o.actionPreview

    // Extra layers (e.g. volcano growth rings) drawn first
    if (layers) {
      for (const layer of layers) {
        for (const p of layer.cells) {
          fillCell(ctx, p, `rgba(249,115,22,${layer.alpha})`)
          strokeCell(ctx, p, `rgba(251,146,60,${Math.min(1, layer.alpha * 1.5)})`)
        }
      }
    }

    for (const p of cells) {
      if (type === 'bomb') {
        fillCell(ctx, p, 'rgba(233,69,96,0.4)')
        strokeCell(ctx, p, '#e94560')
      } else if (type === 'mega_bomb') {
        fillCell(ctx, p, 'rgba(233,69,96,0.5)')
        strokeCell(ctx, p, '#fb923c')
      } else if (type === 'volcano') {
        fillCell(ctx, p, 'rgba(124,45,18,0.8)')
        strokeCell(ctx, p, '#f97316')
      } else if (type === 'teleporter') {
        fillCell(ctx, p, 'rgba(76,29,149,0.6)')
        strokeCell(ctx, p, '#a78bfa')
      } else if (type === 'guided_bomb') {
        fillCell(ctx, p, 'rgba(234,179,8,0.5)')
        strokeCell(ctx, p, '#eab308')
      } else if (type === 'move_guided_bomb') {
        fillCell(ctx, p, 'rgba(234,179,8,0.3)')
        strokeCell(ctx, p, '#fbbf24')
      } else {
        fillCell(ctx, p, 'rgba(250,204,21,0.4)')
        strokeCell(ctx, p, '#facc15')
      }
    }
  }

  // ── Grid lines ──
  ctx.strokeStyle = C.gridLine
  ctx.lineWidth = 1
  for (let i = 0; i <= gs; i++) {
    ctx.beginPath(); ctx.moveTo(i * CELL, 0);    ctx.lineTo(i * CELL, sz); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, i * CELL); ctx.lineTo(sz, i * CELL); ctx.stroke()
  }

  // ── Active guided bombs ──
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const bomb of (activeGuidedBombs ?? [])) {
    ctx.font = `${Math.floor(CELL * 0.55)}px serif`
    ctx.fillText('💣', bomb.position.col * CELL + CELL / 2, bomb.position.row * CELL + CELL / 2)
  }

  // ── Active portals ──
  for (const portal of (activePortals ?? [])) {
    ctx.font = `${Math.floor(CELL * 0.45)}px serif`
    for (const pos of [portal.posA, portal.posB]) {
      ctx.fillText('🌀', pos.col * CELL + CELL / 2, pos.row * CELL + CELL / 2)
    }
  }

  // ── Players ──
  const currentId = turnOrder[currentPlayerIndex]
  players.forEach((p, i) => {
    if (!p.alive) return
    const pos = (o?.pendingPos && p.id === currentId) ? o.pendingPos : p.position
    const cx = pos.col * CELL + CELL / 2
    const cy = pos.row * CELL + CELL / 2

    ctx.beginPath()
    ctx.arc(cx, cy, CELL * 0.38, 0, Math.PI * 2)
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
