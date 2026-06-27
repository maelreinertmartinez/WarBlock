<template>
  <div class="auth-screen">
    <h2 class="auth-title">WarBlock</h2>

    <div class="auth-tabs">
      <button :class="['tab', { active: tab === 'login' }]" @click="tab = 'login'">Connexion</button>
      <button :class="['tab', { active: tab === 'register' }]" @click="tab = 'register'">Inscription</button>
    </div>

    <form class="auth-form" @submit.prevent="submit">
      <input
        v-model="username"
        class="auth-input"
        placeholder="Pseudo"
        autocomplete="username"
        required
      />
      <input
        v-model="password"
        class="auth-input"
        type="password"
        placeholder="Mot de passe (min 6 car.)"
        autocomplete="current-password"
        required
      />
      <button class="btn-primary" type="submit" :disabled="loading">
        {{ tab === 'login' ? 'Se connecter' : 'Créer un compte' }}
      </button>
    </form>

    <p v-if="errorMsg" class="auth-error">{{ errorMsg }}</p>

    <button class="btn-guest" @click="emit('guest')">Jouer en invité →</button>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { gameSocket } from '../services/socket'
import type { S2CMessage } from '@warblock/shared'

const emit = defineEmits<{
  'logged-in': [payload: { userId: string; username: string; token: string }]
  guest: []
}>()

const tab      = ref<'login' | 'register'>('login')
const username = ref('')
const password = ref('')
const errorMsg = ref('')
const loading  = ref(false)

let unsub: (() => void) | null = null

function submit() {
  if (loading.value) return
  errorMsg.value = ''
  loading.value = true

  unsub?.()
  unsub = gameSocket.on<Extract<S2CMessage, { type: 'auth_ok' }>>('auth_ok', msg => {
    loading.value = false
    unsub?.(); unsub = null
    emit('logged-in', { userId: msg.userId, username: msg.username, token: msg.token })
  })
  const errUnsub = gameSocket.on<Extract<S2CMessage, { type: 'auth_error' }>>('auth_error', msg => {
    loading.value = false
    errorMsg.value = msg.message
    errUnsub()
  })

  if (tab.value === 'login') {
    gameSocket.send({ type: 'login', username: username.value.trim(), password: password.value })
  } else {
    gameSocket.send({ type: 'register', username: username.value.trim(), password: password.value })
  }
}
</script>

<style scoped>
.auth-screen {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  padding: 60px 24px;
  max-width: 360px;
  margin: 0 auto;
  color: #c9d1d9;
  font-family: 'Segoe UI', system-ui, sans-serif;
}

.auth-title {
  font-size: 2.4rem;
  font-weight: 900;
  color: #4cc9f0;
  letter-spacing: 3px;
  margin: 0;
}

.auth-tabs {
  display: flex;
  gap: 0;
  border: 1px solid #30363d;
  border-radius: 6px;
  overflow: hidden;
  width: 100%;
}

.tab {
  flex: 1;
  padding: 10px;
  background: transparent;
  border: none;
  color: #8b949e;
  font-size: 0.9rem;
  cursor: pointer;
}
.tab.active { background: #1f6feb; color: #fff; font-weight: 600; }
.tab:hover:not(.active) { background: #21262d; color: #c9d1d9; }

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
}

.auth-input {
  padding: 12px 14px;
  background: #161b22;
  border: 1px solid #30363d;
  border-radius: 6px;
  color: #c9d1d9;
  font-size: 0.95rem;
  outline: none;
  width: 100%;
  box-sizing: border-box;
}
.auth-input:focus { border-color: #388bfd; }

.btn-primary {
  padding: 12px;
  background: #1f6feb;
  color: #fff;
  border: none;
  border-radius: 6px;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  width: 100%;
}
.btn-primary:hover:not(:disabled) { background: #388bfd; }
.btn-primary:disabled { opacity: 0.4; cursor: default; }

.auth-error {
  color: #f85149;
  font-size: 0.88rem;
  text-align: center;
  margin: 0;
}

.btn-guest {
  background: transparent;
  border: none;
  color: #484f58;
  font-size: 0.85rem;
  cursor: pointer;
  padding: 4px 0;
}
.btn-guest:hover { color: #8b949e; }
</style>
