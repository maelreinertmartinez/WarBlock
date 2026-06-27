<template>
  <div class="friends-panel">
    <div class="friends-header">
      <span>Amis</span>
      <span class="friends-count">{{ accepted.length }}</span>
    </div>

    <!-- Add friend -->
    <div class="add-row">
      <input v-model="addInput" class="add-input" placeholder="Pseudo à ajouter" @keydown.enter="addFriend" />
      <button class="btn-add" :disabled="!addInput.trim()" @click="addFriend">+</button>
    </div>

    <!-- Pending requests received -->
    <div v-if="pendingReceived.length" class="section">
      <p class="section-title">Demandes reçues</p>
      <div v-for="f in pendingReceived" :key="f.id" class="friend-row">
        <span class="friend-name">{{ f.username }}</span>
        <button class="btn-accept" @click="accept(f.id)">✓</button>
        <button class="btn-remove" @click="remove(f.id)">✕</button>
      </div>
    </div>

    <!-- Pending sent -->
    <div v-if="pendingSent.length" class="section">
      <p class="section-title">Demandes envoyées</p>
      <div v-for="f in pendingSent" :key="f.id" class="friend-row">
        <span class="dot" style="color:#8b949e">●</span>
        <span class="friend-name muted">{{ f.username }}</span>
        <button class="btn-remove" @click="remove(f.id)">✕</button>
      </div>
    </div>

    <!-- Friends list -->
    <div v-if="accepted.length" class="section">
      <div v-for="f in accepted" :key="f.id" class="friend-row">
        <span class="dot" :class="f.online ? 'online' : 'offline'">●</span>
        <span class="friend-name">{{ f.username }}</span>
        <button class="btn-remove" @click="remove(f.id)">✕</button>
      </div>
    </div>

    <p v-if="!accepted.length && !pendingReceived.length && !pendingSent.length" class="empty-msg">
      Aucun ami pour l'instant
    </p>

    <p v-if="errorMsg" class="error-msg">{{ errorMsg }}</p>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { gameSocket } from '../services/socket'
import type { FriendEntry, S2CMessage } from '@warblock/shared'

const props = defineProps<{ friends: FriendEntry[] }>()
const emit  = defineEmits<{ 'update': [friends: FriendEntry[]] }>()

const addInput = ref('')
const errorMsg = ref('')

const accepted       = computed(() => props.friends.filter(f => f.status === 'accepted'))
const pendingReceived = computed(() => props.friends.filter(f => f.status === 'pending' && f.direction === 'received'))
const pendingSent     = computed(() => props.friends.filter(f => f.status === 'pending' && f.direction === 'sent'))

const unsubs: Array<() => void> = []

onMounted(() => {
  unsubs.push(
    gameSocket.on<Extract<S2CMessage, { type: 'friend_list' }>>('friend_list', msg => {
      emit('update', msg.friends)
    }),
    gameSocket.on<Extract<S2CMessage, { type: 'friend_request' }>>('friend_request', msg => {
      gameSocket.send({ type: 'friend_list' })
    }),
    gameSocket.on<Extract<S2CMessage, { type: 'friend_online' | 'friend_offline' }>>('friend_online', () => {
      gameSocket.send({ type: 'friend_list' })
    }),
    gameSocket.on<Extract<S2CMessage, { type: 'friend_online' | 'friend_offline' }>>('friend_offline', () => {
      gameSocket.send({ type: 'friend_list' })
    }),
    gameSocket.on<Extract<S2CMessage, { type: 'error' }>>('error', msg => {
      errorMsg.value = msg.message
      setTimeout(() => { errorMsg.value = '' }, 3000)
    }),
  )
  gameSocket.send({ type: 'friend_list' })
})

onUnmounted(() => unsubs.forEach(u => u()))

function addFriend() {
  const name = addInput.value.trim()
  if (!name) return
  gameSocket.send({ type: 'friend_add', username: name })
  addInput.value = ''
}

function accept(fromId: string) {
  gameSocket.send({ type: 'friend_accept', fromId })
}

function remove(friendId: string) {
  gameSocket.send({ type: 'friend_remove', friendId })
}
</script>

<style scoped>
.friends-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  background: #161b22;
  border: 1px solid #30363d;
  border-radius: 8px;
  width: 100%;
}

.friends-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.9rem;
  font-weight: 600;
  color: #c9d1d9;
}

.friends-count {
  background: #21262d;
  border-radius: 10px;
  padding: 1px 7px;
  font-size: 0.75rem;
  color: #8b949e;
}

.add-row {
  display: flex;
  gap: 6px;
}

.add-input {
  flex: 1;
  padding: 7px 10px;
  background: #21262d;
  border: 1px solid #30363d;
  border-radius: 4px;
  color: #c9d1d9;
  font-size: 0.85rem;
  outline: none;
}
.add-input:focus { border-color: #388bfd; }

.btn-add {
  padding: 7px 12px;
  background: #238636;
  color: #fff;
  border: none;
  border-radius: 4px;
  font-size: 0.9rem;
  cursor: pointer;
  font-weight: 700;
}
.btn-add:disabled { opacity: 0.4; cursor: default; }
.btn-add:hover:not(:disabled) { background: #2ea043; }

.section { display: flex; flex-direction: column; gap: 4px; }

.section-title {
  font-size: 0.75rem;
  color: #484f58;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  margin: 0;
}

.friend-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 0;
}

.dot { font-size: 0.6rem; }
.dot.online  { color: #3fb950; }
.dot.offline { color: #484f58; }

.friend-name { flex: 1; font-size: 0.88rem; }
.friend-name.muted { color: #8b949e; }

.btn-accept {
  padding: 3px 8px;
  background: #238636;
  color: #fff;
  border: none;
  border-radius: 4px;
  font-size: 0.8rem;
  cursor: pointer;
}
.btn-accept:hover { background: #2ea043; }

.btn-remove {
  padding: 3px 7px;
  background: transparent;
  color: #484f58;
  border: 1px solid #30363d;
  border-radius: 4px;
  font-size: 0.75rem;
  cursor: pointer;
}
.btn-remove:hover { color: #f85149; border-color: #f85149; }

.empty-msg { color: #484f58; font-size: 0.85rem; text-align: center; }
.error-msg { color: #f85149; font-size: 0.82rem; }
</style>
