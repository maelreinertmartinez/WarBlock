import { randomUUID } from 'crypto'
import bcrypt from 'bcryptjs'
import { stmts } from './db.js'

const BCRYPT_ROUNDS = 10

export interface AuthUser {
  id: string
  username: string
}

export function register(username: string, password: string): { token: string; user: AuthUser } {
  const trimmed = username.trim()
  if (trimmed.length < 2 || trimmed.length > 24) throw new Error('Pseudo entre 2 et 24 caractères')
  if (!/^[a-zA-Z0-9_\-]+$/.test(trimmed)) throw new Error('Pseudo : lettres, chiffres, _ et - uniquement')
  if (password.length < 6) throw new Error('Mot de passe minimum 6 caractères')

  const existing = stmts.findUserByUsername(trimmed)
  if (existing) throw new Error('Ce pseudo est déjà pris')

  const id = randomUUID()
  const hash = bcrypt.hashSync(password, BCRYPT_ROUNDS)
  stmts.createUser(id, trimmed, hash)

  const token = randomUUID()
  stmts.createSession(token, id)
  return { token, user: { id, username: trimmed } }
}

export function login(username: string, password: string): { token: string; user: AuthUser } {
  const row = stmts.findUserByUsername(username.trim())
  if (!row || !bcrypt.compareSync(password, row.password)) throw new Error('Identifiants incorrects')

  const token = randomUUID()
  stmts.createSession(token, row.id)
  return { token, user: { id: row.id, username: row.username } }
}

export function verifyToken(token: string): AuthUser | null {
  const session = stmts.findSession(token)
  if (!session) return null
  const user = stmts.findUserById(session.user_id)
  return user ?? null
}

export function logout(token: string): void {
  stmts.deleteSession(token)
}
