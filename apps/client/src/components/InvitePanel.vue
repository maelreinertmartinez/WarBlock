<template>
  <div class="invite-section">
    <p class="section-label">Invitations reçues</p>
    <p v-if="rooms.length === 0" class="no-rooms">Aucune invitation en attente</p>
    <div v-for="room in rooms" :key="room.id" class="room-row">
      <span class="room-host">{{ room.hostName }}</span>
      <code class="room-code">{{ room.id }}</code>
      <span class="room-slots">{{ room.playerCount }}/{{ room.maxPlayers }}</span>
      <button class="btn-join" @click="emit('join', room.id)">Rejoindre</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { RoomInfo } from '@warblock/shared'

defineProps<{ rooms: RoomInfo[] }>()
const emit = defineEmits<{ join: [roomId: string] }>()
</script>

<style scoped>
.invite-section { width: 100%; display: flex; flex-direction: column; }

.section-label {
  font-size: 0.75rem; color: #484f58;
  text-transform: uppercase; letter-spacing: 0.8px; margin: 0 0 6px; width: 100%;
}

.no-rooms { color: #484f58; font-size: 0.9rem; text-align: center; }

.room-row {
  display: flex; align-items: center; gap: 12px;
  padding: 10px 16px; background: #161b22;
  border: 1px solid #30363d; border-radius: 6px; margin-bottom: 6px;
}

.room-host { flex: 1; font-size: 0.95rem; }

.room-code {
  font-family: monospace; background: #21262d;
  padding: 2px 8px; border-radius: 4px;
  color: #4cc9f0; font-size: 0.85rem; letter-spacing: 2px;
}

.room-slots { font-size: 0.85rem; color: #8b949e; }

.btn-join {
  padding: 6px 16px; background: #238636; color: #fff;
  border: none; border-radius: 4px; font-size: 0.85rem; cursor: pointer;
}
.btn-join:hover { background: #2ea043; }
</style>
