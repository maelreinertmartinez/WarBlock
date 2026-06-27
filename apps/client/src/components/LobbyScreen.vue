<template>
  <div class="lobby">
    <h2 class="lobby-title">Jouer en ligne</h2>

    <!-- Name input — hidden when initialName is provided (authed starts true) -->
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

    <template v-else>
      <p class="lobby-hint">Connecté en tant que <strong>{{ playerName }}</strong></p>

      <WaitingRoom
        v-if="inRoom"
        :room-id="currentRoomId"
        :host-id="roomHostId"
        :my-player-id="myPlayerId"
        :players="roomPlayers"
        :settings="roomSettings"
        :invitable-friends="invitableFriends"
        :invited-ids="invitedIds"
        @start="startGame"
        @leave="leaveRoom"
        @invite="inviteFriend"
      />

      <template v-else>
        <RoomCreator v-model="newSettings" @create="createRoom" />
        <button class="btn-secondary btn-refresh" @click="refreshRooms">↻ Actualiser</button>
        <InvitePanel :rooms="rooms" @join="joinRoom" />
        <JoinByCode @join="joinByCode" />
        <FriendsPanel :friends="friends" @update="friends = $event" />
      </template>

      <p v-if="errorMsg" class="error-msg">{{ errorMsg }}</p>
    </template>

    <button class="btn-back" @click="emit('back')">← Retour au menu</button>
  </div>
</template>

<script setup lang="ts">
import type { FullGameState } from '@warblock/shared'
import { useLobby } from '../composables/useLobby'
import WaitingRoom from './WaitingRoom.vue'
import RoomCreator from './RoomCreator.vue'
import InvitePanel from './InvitePanel.vue'
import JoinByCode from './JoinByCode.vue'
import FriendsPanel from './FriendsPanel.vue'

const props = defineProps<{ initialName?: string }>()
const emit = defineEmits<{
  back: []
  'game-start': [payload: { yourPlayerId: string; yourEngineId: string; state: FullGameState }]
}>()

const {
  nameInput, playerName, myPlayerId, authed,
  rooms, inRoom, currentRoomId, roomHostId, roomPlayers,
  errorMsg, friends, invitedIds,
  newSettings, roomSettings,
  invitableFriends,
  auth, createRoom, joinRoom, leaveRoom, startGame,
  refreshRooms, inviteFriend, joinByCode,
} = useLobby(props.initialName, payload => emit('game-start', payload))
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
.btn-refresh { align-self: flex-start; }

.error-msg { color: #f85149; font-size: 0.88rem; }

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
