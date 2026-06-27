<template>
  <div id="app">
    <!-- Menu -->
    <div v-if="screen === 'menu'" class="center-screen">
      <h1 class="title">WarBlock</h1>
      <p class="subtitle">Jeu de plateau 2D au tour par tour</p>
      <div class="menu-buttons">
        <button class="btn-primary" @click="startGame">Jouer contre l'IA</button>
        <button class="btn-online" @click="goOnline">Jouer en ligne</button>
      </div>
      <div class="rules-preview">
        <p>🎮 Clique les cases adjacentes pour avancer (1–5 pas)</p>
        <p>💣 Bombe : ligne de 5 cases — traverse tout sauf mur</p>
        <p>🧱 Mur : 3 cases perpendiculaires — bloque bombes et déplacements</p>
        <p>☠️ Tu es éliminé si tu es encerclé ou touché par une bombe</p>
      </div>
    </div>

    <!-- Game vs AI (full viewport) -->
    <div v-else-if="screen === 'game'" class="game-wrapper">
      <GameScreen
        :key="gameKey"
        @game-over="onGameOver"
        @abandon="screen = 'menu'"
      />
    </div>

    <!-- Game over (vs AI) -->
    <div v-else-if="screen === 'gameover'" class="center-screen">
      <h2 class="title">Partie terminée</h2>
      <div class="final-scores">
        <div
          v-for="(pts, id) in finalScores"
          :key="id"
          class="score-row"
          :class="{ winner: pts === maxScore }"
        >
          <span>{{ id === 'p1' ? 'Toi' : 'IA' }}</span>
          <span>{{ pts }} pt{{ pts > 1 ? 's' : '' }}</span>
          <span v-if="pts === maxScore">🏆</span>
        </div>
      </div>
      <button class="btn-primary" @click="startGame">Rejouer</button>
      <button class="btn-secondary" @click="screen = 'menu'">Menu</button>
    </div>

    <!-- Connecting -->
    <div v-else-if="screen === 'connecting'" class="center-screen">
      <p class="subtitle">Connexion au serveur…</p>
      <p v-if="connectError" class="error-msg">{{ connectError }}</p>
      <button class="btn-secondary" @click="screen = 'menu'">Annuler</button>
    </div>

    <!-- Auth -->
    <div v-else-if="screen === 'auth'" class="center-screen">
      <AuthScreen
        @logged-in="onLoggedIn"
        @guest="onGuest"
      />
      <button class="btn-secondary" style="margin-top:8px" @click="leaveOnline">← Retour</button>
    </div>

    <!-- Lobby -->
    <div v-else-if="screen === 'lobby'" class="center-screen">
      <LobbyScreen
        :initial-name="myUsername || undefined"
        @back="leaveOnline"
        @game-start="onOnlineGameStart"
      />
    </div>

    <!-- Online game (full viewport) -->
    <div v-else-if="screen === 'online-game'" class="game-wrapper">
      <OnlineGameScreen
        :key="onlineGameKey"
        :init-state="onlineInitState"
        :my-engine-id="onlineEngineId"
        @leave="leaveOnline"
        @game-over="onOnlineGameOver"
      />
    </div>

    <!-- Online game over -->
    <div v-else-if="screen === 'online-gameover'" class="center-screen">
      <h2 class="title">Partie terminée</h2>
      <div class="final-scores">
        <div
          v-for="(pts, id) in finalScores"
          :key="id"
          class="score-row"
          :class="{ winner: pts === maxScore }"
        >
          <span>{{ id }}</span>
          <span>{{ pts }} pt{{ pts > 1 ? 's' : '' }}</span>
          <span v-if="pts === maxScore">🏆</span>
        </div>
      </div>
      <button class="btn-primary" @click="screen = 'lobby'">Relancer</button>
      <button class="btn-secondary" @click="leaveOnline">Menu</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import GameScreen from './components/GameScreen.vue'
import LobbyScreen from './components/LobbyScreen.vue'
import OnlineGameScreen from './components/OnlineGameScreen.vue'
import AuthScreen from './components/AuthScreen.vue'
import { gameSocket } from './services/socket'
import type { FullGameState, S2CMessage } from '@warblock/shared'

type Screen = 'menu' | 'game' | 'gameover' | 'connecting' | 'auth' | 'lobby' | 'online-game' | 'online-gameover'

const screen          = ref<Screen>('menu')
const finalScores     = ref<Record<string, number>>({})
const gameKey         = ref(0)
const onlineGameKey   = ref(0)
const connectError    = ref('')
const onlineInitState = ref<FullGameState | null>(null)
const onlineEngineId  = ref('')
const myUsername      = ref('')

const maxScore = computed(() => Math.max(...Object.values(finalScores.value)))

// ── Local vs AI ──────────────────────────────────────────────────────────────
function startGame() {
  gameKey.value++
  screen.value = 'game'
}

function onGameOver(scores: Record<string, number>) {
  finalScores.value = scores
  screen.value = 'gameover'
}

// ── Online ────────────────────────────────────────────────────────────────────
async function goOnline() {
  screen.value = 'connecting'
  connectError.value = ''
  try {
    if (!gameSocket.connected) await gameSocket.connect()
    // Try auto-login with saved token
    const savedToken = localStorage.getItem('wb_token')
    if (savedToken) {
      gameSocket.on<Extract<S2CMessage, { type: 'auth_ok' }>>('auth_ok', msg => {
        myUsername.value = msg.username
        gameSocket.send({ type: 'auth', name: msg.username })
        screen.value = 'lobby'
      })
      gameSocket.on<Extract<S2CMessage, { type: 'auth_error' }>>('auth_error', () => {
        localStorage.removeItem('wb_token')
        screen.value = 'auth'
      })
      gameSocket.send({ type: 'login_token', token: savedToken })
    } else {
      screen.value = 'auth'
    }
  } catch (e) {
    connectError.value = (e as Error).message
  }
}

function onLoggedIn(payload: { userId: string; username: string; token: string }) {
  localStorage.setItem('wb_token', payload.token)
  myUsername.value = payload.username
  gameSocket.send({ type: 'auth', name: payload.username })
  screen.value = 'lobby'
}

function onGuest() {
  myUsername.value = ''
  screen.value = 'lobby'
}

function onOnlineGameStart(payload: { yourPlayerId: string; yourEngineId: string; state: FullGameState }) {
  onlineInitState.value = payload.state
  onlineEngineId.value  = payload.yourEngineId
  onlineGameKey.value++
  screen.value = 'online-game'
}

function onOnlineGameOver(scores: Record<string, number>) {
  finalScores.value = scores
  screen.value = 'online-gameover'
}

function leaveOnline() {
  gameSocket.disconnect()
  screen.value = 'menu'
}
</script>

<style>
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

body {
  background: #0d1117;
  color: #c9d1d9;
  font-family: 'Segoe UI', system-ui, sans-serif;
  margin: 0;
  padding: 0;
  min-height: 100vh;
}

#app { width: 100%; height: 100vh; display: flex; flex-direction: column; }

.center-screen {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 40px 20px;
  max-width: 600px;
  margin: 0 auto;
}

.game-wrapper {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.title {
  font-size: 2.5rem;
  font-weight: 800;
  color: #4cc9f0;
  letter-spacing: 2px;
}

.subtitle { color: #8b949e; font-size: 1rem; }

.menu-buttons { display: flex; flex-direction: column; gap: 10px; width: 100%; max-width: 280px; }

.rules-preview {
  margin-top: 8px;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: #8b949e;
  font-size: 0.85rem;
  max-width: 380px;
}

.error-msg { color: #f85149; font-size: 0.88rem; }

.btn-primary {
  padding: 12px 32px;
  background: #1f6feb;
  color: #fff;
  border: none;
  border-radius: 6px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  width: 100%;
}
.btn-primary:hover { background: #388bfd; }

.btn-online {
  padding: 12px 32px;
  background: #238636;
  color: #fff;
  border: none;
  border-radius: 6px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  width: 100%;
}
.btn-online:hover { background: #2ea043; }

.btn-secondary {
  padding: 10px 24px;
  background: transparent;
  color: #8b949e;
  border: 1px solid #30363d;
  border-radius: 6px;
  font-size: 0.9rem;
  cursor: pointer;
}
.btn-secondary:hover { background: #21262d; color: #c9d1d9; }

.btn-abandon {
  padding: 4px 12px;
  background: transparent;
  color: #6e7681;
  border: 1px solid #30363d;
  border-radius: 4px;
  font-size: 0.75rem;
  cursor: pointer;
}
.btn-abandon:hover { background: #21262d; }

.final-scores {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 240px;
}

.score-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  background: #161b22;
  border: 1px solid #30363d;
  border-radius: 6px;
  font-size: 1rem;
}
.score-row span:nth-child(2) { margin-left: auto; font-weight: 700; }
.score-row.winner { border-color: #ffd700; background: #1c1810; }
</style>
