import { randomBytes } from 'node:crypto'
import { eloChange, initialRating } from '../src/profile.js'

// Lobby identities stay server-side. A friend request refers to a live, temporary
// lobby ID. Subsequent actions use a relationship ID scoped to its two members.
export function createCommunity(db, digest, now) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS friends (
      ref TEXT PRIMARY KEY, sender TEXT NOT NULL, target TEXT NOT NULL,
      senderName TEXT NOT NULL, targetName TEXT NOT NULL, accepted INTEGER NOT NULL DEFAULT 0,
      UNIQUE(sender,target)
    );
    CREATE INDEX IF NOT EXISTS friends_target ON friends(target);
    CREATE TABLE IF NOT EXISTS standings (
      player TEXT PRIMARY KEY REFERENCES players(id),
      name TEXT NOT NULL, points INTEGER NOT NULL, games INTEGER NOT NULL, wins INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS standings_points ON standings(points DESC, wins DESC);
  `)
  const account = db.prepare('SELECT player FROM sessions WHERE digest=? AND expires>?')
  const standing = db.prepare('SELECT points FROM standings WHERE player=?')
  const write = db.prepare(`INSERT INTO standings VALUES (?, ?, ?, 1, ?)
    ON CONFLICT(player) DO UPDATE SET name=excluded.name, points=excluded.points,
    games=games+1, wins=wins+excluded.wins`)
  const relations = db.prepare('SELECT * FROM friends WHERE sender=? OR target=?')
  const get = db.prepare('SELECT * FROM friends WHERE ref=? AND (sender=? OR target=?)')
  function identify(msg) {
    if (typeof msg.session === 'string' && /^[\w-]{43}$/.test(msg.session)) {
      const row = account.get(digest('session:' + msg.session), now())
      if (row) return { id: row.player, registered: true }
    }
    if (typeof msg.guest === 'string' && /^[a-f0-9-]{36}$/.test(msg.guest))
      return { id: digest('guest:' + msg.guest), registered: false }
    return null
  }
  function friends(id) {
    if (!id) return []
    return relations.all(id, id).map((row) => {
      const sent = row.sender === id
      return {
        ref: row.ref,
        peer: sent ? row.target : row.sender,
        name: sent ? row.targetName : row.senderName,
        state: row.accepted ? 'friends' : sent ? 'sent' : 'incoming',
      }
    })
  }
  function edit(player, msg, target) {
    const id = player.identity?.id
    if (!id) return false
    if (msg.action === 'request') {
      const to = target?.identity?.id
      if (!to || id === to || !target.visible || !player.visible) return false
      const mine = friends(id)
      if (mine.length >= 100 || mine.some((f) => f.peer === to) || friends(to).length >= 100) return false
      db.prepare('INSERT INTO friends (ref,sender,target,senderName,targetName) VALUES (?,?,?,?,?)').run(
        randomBytes(12).toString('hex'),
        id,
        to,
        player.info.name,
        target.info.name,
      )
      return true
    }
    if (typeof msg.ref !== 'string') return false
    const row = get.get(msg.ref, id, id)
    if (!row) return false
    if (msg.action === 'remove') return !!db.prepare('DELETE FROM friends WHERE ref=?').run(row.ref).changes
    if (msg.action !== 'accept' || row.target !== id || row.accepted) return false
    db.prepare('UPDATE friends SET accepted=1,targetName=? WHERE ref=?').run(player.info.name, row.ref)
    return true
  }
  const points = (id) => standing.get(id)?.points ?? initialRating
  // Only the authoritative competition engine calls this. Never use a rating,
  // win count or game result submitted by the profile editor.
  function score(white, black, winner) {
    const ids = [white, black].map((p) => p.identity?.registered && p.identity.id)
    if (!ids[0] || !ids[1] || ids[0] === ids[1]) return
    const a = points(ids[0]),
      b = points(ids[1])
    const raw = eloChange(a, b, winner ? Number(winner === 'w') : 0.5)
    const delta = Math.max(-a, b - 4000, Math.min(4000 - a, b, raw))
    db.exec('BEGIN IMMEDIATE')
    try {
      write.run(ids[0], white.info.name, a + delta, Number(winner === 'w'))
      write.run(ids[1], black.info.name, b - delta, Number(winner === 'b'))
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    return [
      { points: a + delta, delta },
      { points: b - delta, delta: -delta },
    ]
  }
  function leaders(id, page) {
    const total = db.prepare('SELECT count(*) AS n FROM standings').get().n
    const pages = Math.max(1, Math.ceil(total / 25))
    page = Number.isSafeInteger(page) ? Math.min(pages - 1, Math.max(0, page)) : 0
    const rows = db
      .prepare(
        `SELECT name,points,games,wins,player=? AS me FROM standings
      ORDER BY points DESC,wins DESC,player LIMIT 25 OFFSET ?`,
      )
      .all(id || '', page * 25)
    const mine =
      id &&
      db
        .prepare(
          `SELECT position,points FROM
      (SELECT player, points, row_number() OVER (ORDER BY points DESC,wins DESC,player) AS position FROM standings)
      WHERE player=?`,
        )
        .get(id)
    return { type: 'leaders', total, pages, page, rows, mine }
  }
  return { identify, points, friends, edit, score, leaders }
}
