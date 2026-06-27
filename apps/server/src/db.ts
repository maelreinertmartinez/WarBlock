import Database from 'better-sqlite3'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dir = dirname(fileURLToPath(import.meta.url))
const DB_PATH = process.env.DB_PATH ?? join(__dir, '..', 'warblock.db')

const db = new Database(DB_PATH)

db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id        TEXT PRIMARY KEY,
    username  TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password  TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS friendships (
    id          TEXT PRIMARY KEY,
    from_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status      TEXT NOT NULL CHECK(status IN ('pending', 'accepted')),
    created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
    UNIQUE(from_id, to_id)
  );
`)

// ── Prepared statements (not exported — use wrapper functions below) ─────────

const $createUser        = db.prepare('INSERT INTO users (id, username, password) VALUES (?, ?, ?)')
const $findUserByUsername = db.prepare('SELECT id, username, password FROM users WHERE username = ? COLLATE NOCASE')
const $findUserById      = db.prepare('SELECT id, username FROM users WHERE id = ?')
const $createSession     = db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)')
const $findSession       = db.prepare('SELECT user_id FROM sessions WHERE token = ?')
const $deleteSession     = db.prepare('DELETE FROM sessions WHERE token = ?')
const $sendFriendRequest = db.prepare("INSERT OR IGNORE INTO friendships (id, from_id, to_id, status) VALUES (?, ?, ?, 'pending')")
const $acceptFriendRequest = db.prepare("UPDATE friendships SET status = 'accepted' WHERE from_id = ? AND to_id = ? AND status = 'pending'")
const $removeFriend      = db.prepare('DELETE FROM friendships WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)')
const $getFriends        = db.prepare(`
  SELECT
    CASE WHEN from_id = ? THEN to_id ELSE from_id END AS id,
    u.username,
    f.status,
    CASE WHEN from_id = ? THEN 'sent' ELSE 'received' END AS direction
  FROM friendships f
  JOIN users u ON u.id = CASE WHEN from_id = ? THEN to_id ELSE from_id END
  WHERE from_id = ? OR to_id = ?`)

// ── Typed query functions ────────────────────────────────────────────────────

export interface UserRow { id: string; username: string; password: string }
export interface UserInfo { id: string; username: string }
export interface SessionRow { user_id: string }
export interface FriendRow { id: string; username: string; status: string; direction: string }

export const stmts = {
  createUser(id: string, username: string, password: string): void {
    $createUser.run(id, username, password)
  },
  findUserByUsername(username: string): UserRow | undefined {
    return $findUserByUsername.get(username) as UserRow | undefined
  },
  findUserById(id: string): UserInfo | undefined {
    return $findUserById.get(id) as UserInfo | undefined
  },
  createSession(token: string, userId: string): void {
    $createSession.run(token, userId)
  },
  findSession(token: string): SessionRow | undefined {
    return $findSession.get(token) as SessionRow | undefined
  },
  deleteSession(token: string): void {
    $deleteSession.run(token)
  },
  sendFriendRequest(id: string, fromId: string, toId: string): void {
    $sendFriendRequest.run(id, fromId, toId)
  },
  acceptFriendRequest(fromId: string, toId: string): number {
    return ($acceptFriendRequest.run(fromId, toId) as { changes: number }).changes
  },
  removeFriend(userId: string, otherId: string): void {
    $removeFriend.run(userId, otherId, otherId, userId)
  },
  getFriends(userId: string): FriendRow[] {
    return $getFriends.all(userId, userId, userId, userId, userId) as FriendRow[]
  },
}
