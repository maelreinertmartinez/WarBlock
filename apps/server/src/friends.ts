import { randomUUID } from 'crypto'
import type { FriendEntry } from '@warblock/shared'
import { stmts } from './db.js'

export function sendRequest(fromId: string, toUsername: string, onlineIds: Set<string>): FriendEntry[] {
  const target = stmts.findUserByUsername(toUsername.trim())
  if (!target) throw new Error(`Joueur "${toUsername}" introuvable`)
  if (target.id === fromId) throw new Error('Tu ne peux pas t\'ajouter toi-même')
  stmts.sendFriendRequest(randomUUID(), fromId, target.id)
  return getFriendList(fromId, onlineIds)
}

export function acceptRequest(toId: string, fromId: string, onlineIds: Set<string>): FriendEntry[] {
  const changes = stmts.acceptFriendRequest(fromId, toId)
  if (changes === 0) throw new Error('Demande introuvable')
  return getFriendList(toId, onlineIds)
}

export function removeFriend(userId: string, otherId: string, onlineIds: Set<string>): FriendEntry[] {
  stmts.removeFriend(userId, otherId)
  return getFriendList(userId, onlineIds)
}

export function getFriendList(userId: string, onlineIds: Set<string>): FriendEntry[] {
  const rows = stmts.getFriends(userId)
  return rows.map(r => ({
    id: r.id,
    username: r.username,
    status: r.status as 'pending' | 'accepted',
    direction: r.direction as 'sent' | 'received',
    online: onlineIds.has(r.id),
  }))
}
