<template>
  <div class="creator">
    <details class="settings-panel">
      <summary class="settings-summary">⚙ Paramètres de la partie</summary>
      <div class="settings-grid">
        <label class="setting-label">Joueurs</label>
        <select v-model="settings.maxPlayers" class="setting-input">
          <option :value="2">2</option><option :value="3">3</option><option :value="4">4</option>
        </select>

        <label class="setting-label">Manches</label>
        <select v-model="settings.rounds" class="setting-input">
          <option :value="1">1</option><option :value="3">3</option><option :value="5">5</option>
        </select>

        <label class="setting-label">Pas max</label>
        <select v-model="settings.maxSteps" class="setting-input">
          <option :value="1">1</option><option :value="3">3</option><option :value="5">5</option>
        </select>

        <label class="setting-label">Grille</label>
        <select v-model="settings.gridSize" class="setting-input">
          <option value="auto">Auto</option>
          <option :value="15">15×15</option>
          <option :value="19">19×19</option>
          <option :value="21">21×21</option>
        </select>

        <label class="setting-label" style="align-self:start">Items</label>
        <div class="items-checkboxes">
          <label v-for="item in ALL_ITEMS" :key="item" class="item-check">
            <input type="checkbox" :value="item" v-model="settings.allowedItems" />
            {{ ITEM_LABELS[item] }}
          </label>
        </div>
      </div>
    </details>

    <div class="create-row">
      <button class="btn-primary" @click="emit('create')">➕ Créer une partie</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ItemType, RoomSettings } from '@warblock/shared'

const settings = defineModel<RoomSettings>({ required: true })
const emit = defineEmits<{ create: [] }>()

const ALL_ITEMS: ItemType[] = ['volcano', 'teleporter', 'mega_bomb', 'guided_bomb']
const ITEM_LABELS: Record<ItemType, string> = {
  volcano: 'Volcan', teleporter: 'Téléporteur', mega_bomb: 'Mega Bombe', guided_bomb: 'Bombe guidée',
}
</script>

<style scoped>
.creator { display: flex; flex-direction: column; gap: 10px; width: 100%; }
.create-row { display: flex; gap: 8px; }
.settings-panel {
  width: 100%; background: #161b22; border: 1px solid #30363d; border-radius: 6px; overflow: hidden;
}
.settings-summary {
  padding: 10px 14px; cursor: pointer; font-size: 0.9rem; color: #8b949e; user-select: none;
}
.settings-summary:hover { color: #c9d1d9; }
.settings-grid {
  display: grid; grid-template-columns: auto 1fr; gap: 10px 12px; padding: 12px 14px; align-items: center;
}
.setting-label { font-size: 0.85rem; color: #8b949e; white-space: nowrap; }
.setting-input {
  padding: 6px 10px; background: #21262d; border: 1px solid #30363d;
  border-radius: 4px; color: #c9d1d9; font-size: 0.85rem; cursor: pointer; width: 100%;
}
.items-checkboxes { display: flex; flex-direction: column; gap: 4px; }
.item-check { display: flex; align-items: center; gap: 6px; font-size: 0.85rem; color: #c9d1d9; cursor: pointer; }
.item-check input { accent-color: #1f6feb; cursor: pointer; }
.btn-primary {
  padding: 10px 24px; background: #1f6feb; color: #fff; border: none;
  border-radius: 6px; font-size: 0.9rem; font-weight: 600; cursor: pointer;
}
.btn-primary:hover { background: #388bfd; }
</style>
