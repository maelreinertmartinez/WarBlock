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

      <!-- Waiting room (created a room, waiting for opponent) -->
      <div v-if="inRoom" class="waiting-box">
        <p>Salle <code class="room-code">{{ currentRoomId }}</code></p>
        <p class="waiting-msg">⏳ En attente d'un adversaire…</p>
        <button class="btn-secondary" @click="leaveRoom">Quitter la salle</button>
      </div>

      <!-- Room list -->
      <template v-else>
        <div class="lobby-actions">
          <button class="btn-primary" @click="createRoom">➕ Créer une partie</button>
          <button class="btn-secondary" @click="refreshRooms">↻ Actualiser</button>
        </div>

        <div class="room-list">
          <p v-if="rooms.length === 0" class="no-rooms">Aucune salle ouverte — crée la tienne !</p>
          <div
            v-for="room in rooms"
            :key="room.id"
            class="room-row"
          >
            <span class="room-host">{{ room.hostName }}</span>
            <code class="room-code">{{ room.id }}</code>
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
import { ref, onMounted, onUnmounted } from 'vue'
import { gameSocket } from '../services/socket'
import type { FullGameState, RoomInfo, S2CMessage } from '@warblock/shared'

const emit = defineEmits<{
  back: []
  'game-start': [payload: { yourPlayerId: string; yourEngineId: string; state: FullGameState }]
}>()

const nameInput  = ref('')
const playerName = ref('')
const authed     = ref(false)
const rooms      = ref<RoomInfo[]>([])
const inRoom     = ref(false)
const currentRoomId = ref('')
const errorMsg   = ref('')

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
  gameSocket.send({ type: 'create_room' })
}

function joinRoom(roomId: string) {
  errorMsg.value = ''
  gameSocket.send({ type: 'join_room', roomId })
}

function leaveRoom() {
  gameSocket.send({ type: 'leave_room' })
  inRoom.value = false
  currentRoomId.value = ''
}

function refreshRooms() {
  gameSocket.send({ type: 'auth', name: playerName.value })
}

onMounted(() => {
  unsubs.push(
    gameSocket.on<Extract<S2CMessage, { type: 'room_list' }>>('room_list', msg => {
      rooms.value = msg.rooms
    }),
    gameSocket.on<Extract<S2CMessage, { type: 'room_created' }>>('room_created', msg => {
      currentRoomId.value = msg.roomId
      inRoom.value = true
    }),
    gameSocket.on<Extract<S2CMessage, { type: 'room_joined' }>>('room_joined', msg => {
      currentRoomId.value = msg.roomId
      inRoom.value = true
    }),
    gameSocket.on<Extract<S2CMessage, { type: 'room_left' }>>('room_left', () => {
      inRoom.value = false
      currentRoomId.value = ''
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

.lobby-actions { display: flex; gap: 10px; }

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
