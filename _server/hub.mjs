import { randomInt, randomUUID } from 'node:crypto'
import { catalog, cost, hasItem } from '../src/catalog.js'
export function mail(data, text, at) {
  data.mail = [{ text, at }, ...(data.mail || [])].slice(0, 40)
  data.unread = Math.min(40, (data.unread || 0) + 1)
}
export function week(data) {
  const key = Math.floor((Date.parse(data.questDate) / 86400000 + 3) / 7)
  if (data.week?.key !== key) data.week = { key, games: 0, wins: 0 }
  return data.week
}
export function finish(data, won, at) {
  const w = week(data)
  w.games++
  if (won) w.wins++
  data.run = won ? (data.run || 0) + 1 : 0
  data.best = Math.max(data.best || 0, data.run)
  const award = (label, n) => {
    data.chests = (data.chests || 0) + n
    mail(data, label + ' · +' + n + ' kincsesláda', at)
  }
  if (w.games === 5) award('Heti 5 parti', 1)
  if (won && w.wins === 3) award('Heti 3 győzelem', 1)
  if ([3, 5, 10].includes(data.run))
    award(data.run + ' győzelem zsinórban', data.run === 10 ? 3 : data.run === 5 ? 2 : 1)
}
export function setupHub(db, read, write, ops, now, ErrorType) {
  db.exec(`CREATE TABLE IF NOT EXISTS clans(code TEXT PRIMARY KEY,name TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS members(player TEXT PRIMARY KEY REFERENCES players(id),code TEXT REFERENCES clans(code),wins INTEGER DEFAULT 0);
 CREATE INDEX IF NOT EXISTS clan_members ON members(code)`)
  let lookup
  const profile = (id) => {
    lookup ??= db.prepare('SELECT data FROM players WHERE id=?')
    const { name, wins } = JSON.parse(lookup.get(id).data)
    return { name: name && !name.includes('@') ? name : 'Játékos', wins }
  }
  const member = (id) => db.prepare('SELECT code FROM members WHERE player=?').get(id)?.code
  const fail = () => {
    throw new ErrorType(409)
  }
  return (id, b) =>
    ops.atomic(() => {
      const data = read(id)
      const friends = db
        .prepare('SELECT * FROM friends WHERE accepted=1 AND (sender=? OR target=?)')
        .all(id, id)
        .map((f) => ({ ref: f.ref, peer: f.sender === id ? f.target : f.sender }))
        .filter((f) => f.peer !== id && db.prepare('SELECT 1 FROM players WHERE id=?').get(f.peer))
      const sale = ops.campaign().sale
      const code = member(id)
      let notice = ''
      switch (b.action) {
        case 'open': {
          if (!(data.chests > 0)) fail()
          data.chests--
          const player = profile(id)
          const pool = Object.keys(catalog).filter((k) => !hasItem(k, player, data))
          if (pool.length && randomInt(4) === 0) {
            const item = pool[randomInt(pool.length)]
            data.items.push(item)
            notice = 'A ládában találtad · ' + catalog[item].name
          } else {
            const coins = randomInt(20, 61)
            data.coins += coins
            notice = 'A ládában találtad · ' + coins + ' Arénaérme'
          }
          mail(data, notice, now())
          break
        }
        case 'send': {
          const peer = friends.find((f) => f.ref === b.ref)?.peer
          if (!peer || typeof b.item !== 'string' || !Object.hasOwn(catalog, b.item)) fail()
          const price = cost(b.item, sale)
          const target = read(peer)
          if (price !== b.price || price > data.coins || hasItem(b.item, profile(peer), target)) fail()
          target.items.push(b.item)
          data.coins -= price
          ops.sold(b.item)
          mail(target, (profile(id).name || 'Barátod') + ' ajándéka · ' + catalog[b.item].name, now())
          write(peer, target)
          notice = 'Elküldve · ' + catalog[b.item].name + ' → ' + (profile(peer).name || 'Játékos')
          mail(data, notice, now())
          break
        }
        case 'create':
        case 'join': {
          if (code) fail()
          let next = b.code
          if (b.action === 'create') {
            if (
              typeof b.name !== 'string' ||
              !/^([\p{L}\d -]){3,24}$/u.test(b.name.trim()) ||
              db.prepare('SELECT 1 FROM clans WHERE name=?').get(b.name.trim())
            )
              fail()
            next = randomUUID()
            db.prepare('INSERT INTO clans VALUES(?,?)').run(next, b.name.trim())
          }
          if (
            typeof next !== 'string' ||
            !db.prepare('SELECT 1 FROM clans WHERE code=?').get(next) ||
            db.prepare('SELECT count(*) n FROM members WHERE code=?').get(next).n >= 30
          )
            fail()
          db.prepare('INSERT INTO members(player,code) VALUES(?,?)').run(id, next)
          notice = 'Csatlakoztál a klánhoz.'
          break
        }
        case 'leave':
          if (!code || code !== b.code) fail()
          db.prepare('DELETE FROM members WHERE player=?').run(id)
          db.prepare(
            'DELETE FROM clans WHERE code=? AND NOT EXISTS(SELECT 1 FROM members WHERE code=?)',
          ).run(code, code)
          break
        case 'read':
          data.unread = 0
          break
        case undefined:
          break
        default:
          fail()
      }
      if (b.action) write(id, data)
      const current = member(id)
      const clans = db
        .prepare(
          `SELECT code,name,count(*) size,sum(wins) points FROM clans JOIN members USING(code) GROUP BY code ORDER BY code IS ? DESC,points DESC,name LIMIT 100`,
        )
        .all(current ?? null)
      const members = current
        ? db
            .prepare('SELECT player,wins FROM members WHERE code=? ORDER BY wins DESC')
            .all(current)
            .map((m) => ({
              name: profile(m.player).name,
              wins: m.wins,
              rankWins: profile(m.player).wins,
              rank: ops.rank(m.player),
              founder: ops.isFounder(m.player),
            }))
        : []
      return {
        notice,
        rewards: { ...data, sale, ...ops.events() },
        friends: friends.map((f) => ({ ref: f.ref, name: profile(f.peer).name })),
        clans,
        current,
        members,
      }
    })
}
