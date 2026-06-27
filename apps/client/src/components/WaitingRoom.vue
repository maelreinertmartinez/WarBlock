<template>
  <div class="waiting-box">
    <p>Salle <code class="room-code">{{ roomId }}</code>
      <span class="player-count">({{ players.length }}/{{ settings.maxPlayers }})</span>
    </p>

    <div class="room-settings-summary">
      <span>{{ settings.rounds }} manche{{ settings.rounds > 1 ? 's' : '' }}</span>
      <span>·</span>
      <span>{{ settings.maxSteps }} pas max</span>
      <span>·</span>
      <span>Grille {{ settings.gridSize === 'auto' ? 'auto' : settings.gridSize + '×' + settings.gridSize }}</span>
      <span>·</span>
      <span>{{ settings.allowedItems.length }} item{{ settings.allowedItems.length > 1 ? 's' : '' }}</span>
    </div>

    <div class="player-list">
      <div v-for="p in players" :key="p.id" class="player-slot">
        <span class="player-dot" :class="p.id === hostId ? 'host' : ''">●</span>
        {{ p.name }}<span v-if="p.id === hostId" class="host-label"> (hôte)</span>
      </div>
      <div v-for="i in emptySlots" :key="'e-' + i" class="player-slot empty">En attente…</div>
    </div>

    <!-- Invite friends (host only) -->
    <div v-if="isHost && invitableFriends.length" class="invite-friends">
      <p class="section-label">Inviter des amis</p>
      <div v-for="f in invitableFriends" :key="f.id" class="invite-friend-row">
        <span class="dot-online">●</span>
        <span class="friend-name">{{ f.username }}</span>
        <button
          class="btn-invite"
          :disabled="invitedIds.has(f.id)"
          @click="emit('invite', f.id)"
        >{{ invitedIds.has(f.id) ? 'Invité ✓' : 'Inviter' }}</button>
      </div>
    </div>

    <button
      v-if="isHost && players.length >= 2"
      class="btn-primary btn-start"
      @click="emit('start')"
    >▶ Lancer la partie</button>
    <p v-else-if="isHost" class="waiting-msg">En attente d'au moins un autre joueur…</p>
    <p v-else class="waiting-msg">En attente du lancement par l'hôte…</p>

    <button class="btn-secondary" @click="emit('leave')">Quitter la salle</button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { FriendEntry, RoomSettings } from '@warblock/shared'

const props = defineProps<{
  roomId: string
  hostId: string
  myPlayerId: string
  players: Array<{ id: string; name: string }>
  settings: RoomSettings
  invitableFriends: FriendEntry[]
  invitedIds: Set<string>
}>()

const emit = defineEmits<{
  start: []
  leave: []
  invite: [friendId: string]
}>()

const isHost     = computed(() => props.myPlayerId === props.hostId)
const emptySlots = computed(() => {
  const n = props.settings.maxPlayers - props.players.length
  return Array.from({ length: Math.max(0, n) }, (_, i) => i)
})
</script>

<style scoped>
.waiting-box {
  display: flex; flex-direction: column; align-items: center;
  gap: 12px; padding: 24px;
  background: #161b22; border: 1px solid #30363d; border-radius: 8px; width: 100%;
}
.room-code {
  font-family: monospace; background: #21262d; padding: 2px 8px;
  border-radius: 4px; color: #4cc9f0; font-size: 0.85rem; letter-spacing: 2px;
}
.player-count { color: #8b949e; font-size: 0.85rem; margin-left: 8px; }
.room-settings-summary {
  display: flex; gap: 6px; flex-wrap: wrap;
  font-size: 0.8rem; color: #8b949e; justify-content: center;
}
.player-list { width: 100%; display: flex; flex-direction: column; gap: 6px; }
.player-slot {
  display: flex; align-items: center; gap: 8px;
  padding: 8px 12px; background: #21262d; border-radius: 4px; font-size: 0.9rem;
}
.player-slot.empty { color: #484f58; font-style: italic; }
.player-dot { font-size: 0.7rem; color: #8b949e; }
.player-dot.host { color: #f0c040; }
.host-label { color: #f0c040; font-size: 0.8rem; }
.invite-friends {
  width: 100%; display: flex; flex-direction: column; gap: 6px;
  padding: 12px; background: #21262d; border-radius: 6px;
}
.section-label {
  font-size: 0.75rem; color: #484f58;
  text-transform: uppercase; letter-spacing: 0.8px; margin: 0 0 4px;
}
.invite-friend-row { display: flex; align-items: center; gap: 8px; }
.dot-online { color: #3fb950; font-size: 0.6rem; }
.friend-name { flex: 1; font-size: 0.88rem; }
.btn-invite {
  padding: 4px 12px; background: #1f6feb; color: #fff;
  border: none; border-radius: 4px; font-size: 0.8rem; cursor: pointer;
}
.btn-invite:hover:not(:disabled) { background: #388bfd; }
.btn-invite:disabled { opacity: 0.5; cursor: default; }
.waiting-msg { color: #8b949e; font-size: 0.9rem; }
.btn-primary {
  padding: 12px; background: #1f6feb; color: #fff;
  border: none; border-radius: 6px; font-size: 1rem; font-weight: 600; cursor: pointer; width: 100%;
}
.btn-primary:hover { background: #388bfd; }
.btn-start { width: 100%; }
.btn-secondary {
  padding: 10px 20px; background: transparent; color: #8b949e;
  border: 1px solid #30363d; border-radius: 6px; font-size: 0.9rem; cursor: pointer;
}
.btn-secondary:hover { background: #21262d; color: #c9d1d9; }
</style>
