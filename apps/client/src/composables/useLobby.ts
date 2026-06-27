import { ref, computed, reactive, onMounted, onUnmounted } from 'vue'
import { gameSocket } from '../services/socket'
import type { FriendEntry, FullGameState, RoomInfo, RoomSettings, S2CMessage } from '@warblock/shared'
import { DEFAULT_ROOM_SETTINGS } from '@warblock/shared'

export function useLobby(
  initialName: string | undefined,
  onGameStart: (payload: { yourPlayerId: string; yourEngineId: string; state: FullGameState }) => void,
) {
  const nameInput     = ref('')
  const playerName    = ref(initialName ?? '')
  const myPlayerId    = ref('')
  const authed        = ref(!!initialName)
  const rooms         = ref<RoomInfo[]>([])
  const inRoom        = ref(false)
  const currentRoomId = ref('')
  const roomHostId    = ref('')
  const roomPlayers   = ref<Array<{ id: string; name: string }>>([])
  const errorMsg      = ref('')
  const friends       = ref<FriendEntry[]>([])
  const invitedIds    = ref(new Set<string>())

  const newSettings  = reactive<RoomSettings>({ ...DEFAULT_ROOM_SETTINGS })
  const roomSettings = ref<RoomSettings>({ ...DEFAULT_ROOM_SETTINGS })

  const isHost = computed(() => myPlayerId.value === roomHostId.value)
  const emptySlots = computed(() => {
    const n = roomSettings.value.maxPlayers - roomPlayers.value.length
    return Array.from({ length: Math.max(0, n) }, (_, i) => i)
  })
  const invitableFriends = computed(() =>
    friends.value.filter(f => f.status === 'accepted' && f.online && !roomPlayers.value.some(p => p.name === f.username))
  )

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
    invitedIds.value = new Set()
  }

  function startGame() {
    gameSocket.send({ type: 'start_game' })
  }

  function inviteFriend(friendId: string) {
    invitedIds.value = new Set([...invitedIds.value, friendId])
    gameSocket.send({ type: 'invite_friend', friendId })
  }

  function joinByCode(code: string) {
    gameSocket.send({ type: 'join_room_code', code })
  }

  function refreshRooms() {
    gameSocket.send({ type: 'auth', name: playerName.value })
  }

  function showError(msg: string, duration = 3000) {
    errorMsg.value = msg
    setTimeout(() => { errorMsg.value = '' }, duration)
  }

  const unsubs: Array<() => void> = []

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
        onGameStart({ yourPlayerId: msg.yourPlayerId, yourEngineId: msg.yourEngineId, state: msg.state })
      }),
      gameSocket.on<Extract<S2CMessage, { type: 'error' }>>('error', msg => {
        showError(msg.message)
      }),
      gameSocket.on<Extract<S2CMessage, { type: 'room_invite' }>>('room_invite', msg => {
        showError(`🎮 ${msg.hostName} t'invite à jouer !`, 5000)
      }),
    )
  })

  onUnmounted(() => unsubs.forEach(u => u()))

  return {
    nameInput, playerName, myPlayerId, authed,
    rooms, inRoom, currentRoomId, roomHostId, roomPlayers,
    errorMsg, friends, invitedIds,
    newSettings, roomSettings,
    isHost, emptySlots, invitableFriends,
    auth, createRoom, joinRoom, leaveRoom, startGame,
    inviteFriend, joinByCode, refreshRooms,
  }
}
