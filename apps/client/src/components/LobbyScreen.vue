<template>
  <div class="lobby">
    <h2 class="lobby-title">Jouer en ligne</h2>

    <!-- Name input -->
    <div v-if="!authed" class="name-section">
      <p class="lobby-hint">Choisis ton pseudo pour continuer</p>
      <div class="name-row">
        <input
          v-model="nameInput"
          class="name-input"
          placeholder="Pseudo (max 24 car.)"
          maxlength="24"
          @keydown.enter="auth"
        />
        <button class="btn-primary" :disabled="!nameInput.trim()" @click="auth">Confirmer</button>
      </div>
    </div>

    <!-- Lobby content (after auth) -->
    <template v-else>
      <p class="lobby-hint">Connecté en tant que <strong>{{ playerName }}</strong></p>

      <!-- Waiting room -->
      <div v-if="inRoom" class="waiting-box">
        <p>Salle <code class="room-code">{{ currentRoomId }}</code>
          <span class="player-count">({{ roomPlayers.length }}/{{ roomSettings.maxPlayers }})</span>
        </p>

        <div class="room-settings-summary">
          <span>{{ roomSettings.rounds }} manche{{ roomSettings.rounds > 1 ? 's' : '' }}</span>
          <span>·</span>
          <span>{{ roomSettings.maxSteps }} pas max</span>
          <span>·</span>
          <span>Grille {{ roomSettings.gridSize === 'auto' ? 'auto' : roomSettings.gridSize + '×' + roomSettings.gridSize }}</span>
          <span>·</span>
          <span>{{ roomSettings.allowedItems.length }} item{{ roomSettings.allowedItems.length > 1 ? 's' : '' }}</span>
        </div>

        <div class="player-list">
          <div v-for="p in roomPlayers" :key="p.id" class="player-slot">
            <span class="player-dot" :class="p.id === roomHostId ? 'host' : ''">●</span>
            {{ p.name }}<span v-if="p.id === roomHostId" class="host-label"> (hôte)</span>
          </div>
          <div v-for="i in emptySlots" :key="'empty-' + i" class="player-slot empty">
            En attente…
          </div>
        </div>

        <button
          v-if="isHost && roomPlayers.length >= 2"
          class="btn-primary btn-start"
          @click="startGame"
        >
          ▶ Lancer la partie
        </button>
        <p v-else-if="isHost" class="waiting-msg">En attente d'au moins un autre joueur…</p>
        <p v-else class="waiting-msg">En attente du lancement par l'hôte…</p>

        <button class="btn-secondary" @click="leaveRoom">Quitter la salle</button>
      </div>

      <!-- Room list -->
      <template v-else>
        <div class="lobby-actions">
          <!-- Settings panel -->
          <details class="settings-panel">
            <summary class="settings-summary">⚙ Paramètres de la partie</summary>
            <div class="settings-grid">
              <label class="setting-label">Joueurs</label>
              <select v-model="newSettings.maxPlayers" class="setting-input">
                <option :value="2">2</option>
                <option :value="3">3</option>
                <option :value="4">4</option>
              </select>

              <label class="setting-label">Manches</label>
              <select v-model="newSettings.rounds" class="setting-input">
                <option :value="1">1</option>
                <option :value="3">3</option>
                <option :value="5">5</option>
              </select>

              <label class="setting-label">Pas max</label>
              <select v-model="newSettings.maxSteps" class="setting-input">
                <option :value="1">1</option>
                <option :value="3">3</option>
                <option :value="5">5</option>
              </select>

              <label class="setting-label">Grille</label>
              <select v-model="newSettings.gridSize" class="setting-input">
                <option value="auto">Auto</option>
                <option :value="15">15×15</option>
                <option :value="19">19×19</option>
                <option :value="21">21×21</option>
              </select>

              <label class="setting-label" style="align-self:start">Items</label>
              <div class="items-checkboxes">
                <label v-for="item in ALL_ITEMS" :key="item" class="item-check">
                  <input type="checkbox" :value="item" v-model="newSettings.allowedItems" />
                  {{ ITEM_LABELS[item] }}
                </label>
              </div>
            </div>
          </details>

          <div class="create-row">
            <button class="btn-primary" @click="createRoom">➕ Créer une partie</button>
            <button class="btn-secondary" @click="refreshRooms">↻ Actualiser</button>
          </div>
        </div>

        <div class="room-list">
          <p v-if="rooms.length === 0" class="no-rooms">Aucune salle ouverte — crée la tienne !</p>
          <div v-for="room in rooms" :key="room.id" class="room-row">
            <span class="room-host">{{ room.hostName }}</span>
            <code class="room-code">{{ room.id }}</code>
            <span class="room-slots">{{ room.playerCount }}/{{ room.maxPlayers }}</span>
            <button class="btn-join" @click="joinRoom(room.id)">Rejoindre</button>
          </div>
        </div>
      </template>

      <p v-if="errorMsg" class="error-msg">{{ errorMsg }}</p>
    </template>

    <button class="btn-back" @click="emit('back')">← Retour au menu</button>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, reactive, onMounted, onUnmounted } from 'vue'
import { gameSocket } from '../services/socket'
import type { FullGameState, ItemType, RoomInfo, RoomSettings, S2CMessage } from '@warblock/shared'
import { DEFAULT_ROOM_SETTINGS } from '@warblock/shared'

const emit = defineEmits<{
  back: []
  'game-start': [payload: { yourPlayerId: string; yourEngineId: string; state: FullGameState }]
}>()

const ALL_ITEMS: ItemType[] = ['volcano', 'teleporter', 'mega_bomb', 'guided_bomb']
const ITEM_LABELS: Record<ItemType, string> = {
  volcano: 'Volcan', teleporter: 'Téléporteur', mega_bomb: 'Mega Bombe', guided_bomb: 'Bombe guidée',
}

const nameInput  = ref('')
const playerName = ref('')
const myPlayerId = ref('')
const authed     = ref(false)
const rooms      = ref<RoomInfo[]>([])
const inRoom     = ref(false)
const currentRoomId = ref('')
const roomHostId    = ref('')
const roomPlayers   = ref<Array<{ id: string; name: string }>>([])
const errorMsg      = ref('')

const newSettings = reactive<RoomSettings>({ ...DEFAULT_ROOM_SETTINGS })
const roomSettings = ref<RoomSettings>({ ...DEFAULT_ROOM_SETTINGS })

const isHost     = computed(() => myPlayerId.value === roomHostId.value)
const emptySlots = computed(() => {
  const n = roomSettings.value.maxPlayers - roomPlayers.value.length
  return Array.from({ length: Math.max(0, n) }, (_, i) => i)
})

const unsubs: Array<() => void> = []

function auth() {
  const name = nameInput.value.trim()
  if (!name) return
  playerName.value = name
  authed.value = true
  gameSocket.send({ type: 'auth', name })
}

function createRoom() {
  errorMsg.value = ''
  gameSocket.send({ type: 'create_room', settings: { ...newSettings } })
}

function joinRoom(roomId: string) {
  errorMsg.value = ''
  gameSocket.send({ type: 'join_room', roomId })
}

function leaveRoom() {
  gameSocket.send({ type: 'leave_room' })
  inRoom.value = false
  currentRoomId.value = ''
  roomPlayers.value = []
}

function startGame() {
  gameSocket.send({ type: 'start_game' })
}

function refreshRooms() {
  gameSocket.send({ type: 'auth', name: playerName.value })
}

onMounted(() => {
  unsubs.push(
    gameSocket.on<Extract<S2CMessage, { type: 'welcome' }>>('welcome', msg => {
      myPlayerId.value = msg.playerId
    }),
    gameSocket.on<Extract<S2CMessage, { type: 'room_list' }>>('room_list', msg => {
      rooms.value = msg.rooms
    }),
    gameSocket.on<Extract<S2CMessage, { type: 'room_created' }>>('room_created', msg => {
      currentRoomId.value = msg.roomId
      inRoom.value = true
    }),
    gameSocket.on<Extract<S2CMessage, { type: 'room_joined' }>>('room_joined', msg => {
      currentRoomId.value = msg.roomId
      roomHostId.value = msg.hostId
      roomSettings.value = msg.settings
      roomPlayers.value = msg.players
      inRoom.value = true
    }),
    gameSocket.on<Extract<S2CMessage, { type: 'room_left' }>>('room_left', () => {
      inRoom.value = false
      currentRoomId.value = ''
      roomPlayers.value = []
    }),
    gameSocket.on<Extract<S2CMessage, { type: 'game_start' }>>('game_start', msg => {
      emit('game-start', { yourPlayerId: msg.yourPlayerId, yourEngineId: msg.yourEngineId, state: msg.state })
    }),
    gameSocket.on<Extract<S2CMessage, { type: 'error' }>>('error', msg => {
      errorMsg.value = msg.message
      setTimeout(() => { errorMsg.value = '' }, 3000)
    }),
  )
})

onUnmounted(() => unsubs.forEach(u => u()))
</script>

<style scoped>
.lobby {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 40px 20px;
  max-width: 480px;
  margin: 0 auto;
  color: #c9d1d9;
  font-family: 'Segoe UI', system-ui, sans-serif;
}

.lobby-title { font-size: 1.8rem; font-weight: 800; color: #4cc9f0; margin: 0; }

.lobby-hint  { color: #8b949e; font-size: 0.9rem; margin: 0; }

.name-section { display: flex; flex-direction: column; align-items: center; gap: 12px; width: 100%; }

.name-row { display: flex; gap: 8px; width: 100%; }

.name-input {
  flex: 1;
  padding: 10px 14px;
  background: #161b22;
  border: 1px solid #30363d;
  border-radius: 6px;
  color: #c9d1d9;
  font-size: 0.95rem;
  outline: none;
}
.name-input:focus { border-color: #388bfd; }

.lobby-actions { display: flex; flex-direction: column; gap: 10px; width: 100%; }

.create-row { display: flex; gap: 8px; }

.select-players {
  padding: 10px 12px;
  background: #161b22;
  border: 1px solid #30363d;
  border-radius: 6px;
  color: #c9d1d9;
  font-size: 0.9rem;
  cursor: pointer;
}

.player-count { color: #8b949e; font-size: 0.85rem; margin-left: 8px; }

.player-list { width: 100%; display: flex; flex-direction: column; gap: 6px; }

.player-slot {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: #21262d;
  border-radius: 4px;
  font-size: 0.9rem;
}
.player-slot.empty { color: #484f58; font-style: italic; }

.player-dot { font-size: 0.7rem; color: #8b949e; }
.player-dot.host { color: #f0c040; }

.host-label { color: #f0c040; font-size: 0.8rem; }

.btn-start { width: 100%; font-size: 1rem; padding: 12px; }

.room-slots { font-size: 0.85rem; color: #8b949e; }

.room-list {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.no-rooms { color: #484f58; font-size: 0.9rem; text-align: center; }

.room-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  background: #161b22;
  border: 1px solid #30363d;
  border-radius: 6px;
}
.room-host { flex: 1; font-size: 0.95rem; }
.room-code {
  font-family: monospace;
  background: #21262d;
  padding: 2px 8px;
  border-radius: 4px;
  color: #4cc9f0;
  font-size: 0.85rem;
  letter-spacing: 2px;
}

.settings-panel {
  width: 100%;
  background: #161b22;
  border: 1px solid #30363d;
  border-radius: 6px;
  overflow: hidden;
}
.settings-summary {
  padding: 10px 14px;
  cursor: pointer;
  font-size: 0.9rem;
  color: #8b949e;
  user-select: none;
}
.settings-summary:hover { color: #c9d1d9; }
.settings-grid {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px 12px;
  padding: 12px 14px;
  align-items: center;
}
.setting-label { font-size: 0.85rem; color: #8b949e; white-space: nowrap; }
.setting-input {
  padding: 6px 10px;
  background: #21262d;
  border: 1px solid #30363d;
  border-radius: 4px;
  color: #c9d1d9;
  font-size: 0.85rem;
  cursor: pointer;
  width: 100%;
}
.items-checkboxes { display: flex; flex-direction: column; gap: 4px; }
.item-check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.85rem;
  color: #c9d1d9;
  cursor: pointer;
}
.item-check input { accent-color: #1f6feb; cursor: pointer; }

.room-settings-summary {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 0.8rem;
  color: #8b949e;
  justify-content: center;
}

.waiting-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 24px;
  background: #161b22;
  border: 1px solid #30363d;
  border-radius: 8px;
  width: 100%;
}
.waiting-msg { color: #8b949e; font-size: 0.9rem; }

.error-msg { color: #f85149; font-size: 0.88rem; }

.btn-primary {
  padding: 10px 24px;
  background: #1f6feb;
  color: #fff;
  border: none;
  border-radius: 6px;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
}
.btn-primary:hover:not(:disabled) { background: #388bfd; }
.btn-primary:disabled { opacity: 0.4; cursor: default; }

.btn-secondary {
  padding: 10px 20px;
  background: transparent;
  color: #8b949e;
  border: 1px solid #30363d;
  border-radius: 6px;
  font-size: 0.9rem;
  cursor: pointer;
}
.btn-secondary:hover { background: #21262d; color: #c9d1d9; }

.btn-join {
  padding: 6px 16px;
  background: #238636;
  color: #fff;
  border: none;
  border-radius: 4px;
  font-size: 0.85rem;
  cursor: pointer;
}
.btn-join:hover { background: #2ea043; }

.btn-back {
  padding: 8px 20px;
  background: transparent;
  color: #484f58;
  border: none;
  font-size: 0.85rem;
  cursor: pointer;
}
.btn-back:hover { color: #8b949e; }
</style>
