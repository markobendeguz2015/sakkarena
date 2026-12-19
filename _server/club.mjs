import { randomInt } from 'node:crypto'
import { frames, giftableSets } from '../src/piece-sets.js'

const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' })
export function pattern(times) {
  // Ignore opening theory, premoves and individual outliers.
  const sample = times.slice(8)
  if (sample.length < 16) return
  const median = [...sample].sort((a, b) => a - b)[Math.floor(sample.length / 2)]
  if (median < 900 || median > 20000) return
  const close = sample.filter((t) => Math.abs(t - median) <= 180).length
  if (close >= sample.length * 0.9) return { median, close, count: sample.length }
}
export function club(db, now, ErrorType) {
  db.exec(`CREATE TABLE IF NOT EXISTS cosmetics(player TEXT PRIMARY KEY REFERENCES players(id),data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL)`)
  const read = (id) =>
    JSON.parse(
      db.prepare('SELECT data FROM cosmetics WHERE player=?').get(id)?.data ||
        '{"owned":[],"frames":[],"frame":-1}',
    )
  const write = (id, data) =>
    db.prepare('INSERT OR REPLACE INTO cosmetics VALUES(?,?)').run(id, JSON.stringify(data))
  function review(g) {
    for (const [i, s] of g.seats.entries()) {
      const result = pattern(g.durations[i])
      if (!result) continue
      const item = {
        ...result,
        at: now(),
        side: i,
        names: g.seats.map((p) => p.player.info.name),
        moves: g.match.history.map((m) => m.san).join(' '),
        registered: !!s.player.identity?.registered,
      }
      db.prepare('INSERT INTO reviews(data) VALUES(?)').run(JSON.stringify(item))
      db.exec('DELETE FROM reviews WHERE id <= (SELECT max(id)-100 FROM reviews)')
    }
  }
  function request(path, body, id, admin) {
    const data = read(id),
      today = date.format(now())
    if (path === '/club') return { ...data, ready: data.day !== today }
    if (path === '/spin') {
      if (data.day === today) throw new ErrorType(409)
      const remaining = frames.map((_, i) => i).filter((i) => !data.frames.includes(i))
      const prize = remaining.length ? remaining[randomInt(remaining.length)] : randomInt(frames.length)
      if (remaining.length) data.frames.push(prize)
      data.frame = prize
      data.day = today
      write(id, data)
      return { ...data, ready: false }
    }
    if (path === '/frame') {
      if (body.frame !== -1 && !data.frames.includes(body.frame)) throw new ErrorType(403)
      data.frame = body.frame
      write(id, data)
      return {}
    }
    if (!admin) throw new ErrorType(403)
    if (path === '/reviews')
      return {
        items: db
          .prepare('SELECT * FROM reviews ORDER BY id DESC')
          .all()
          .map((r) => ({ id: r.id, ...JSON.parse(r.data) })),
      }
    if (path === '/dismiss' && Number.isSafeInteger(body.id)) {
      db.prepare('DELETE FROM reviews WHERE id=?').run(body.id)
      return {}
    }
    if (path === '/players') {
      const q = typeof body.q === 'string' ? body.q.trim().toLowerCase() : ''
      if (!q || q.length > 43) throw new ErrorType(400)
      const results = []
      for (const r of db
        .prepare("SELECT id,json_extract(data,'$.name') AS name FROM players ORDER BY rowid DESC")
        .iterate()) {
        if (r.name.toLowerCase().includes(q) || r.id.toLowerCase().startsWith(q)) results.push(r)
        if (results.length >= 25) break
      }
      return { results }
    }
    if (
      path === '/gift' &&
      typeof body.id === 'string' &&
      db.prepare('SELECT id FROM players WHERE id=?').get(body.id)
    ) {
      const target = read(body.id)
      const key = giftableSets.some((s) => s.id === body.item)
        ? 'owned'
        : Number.isInteger(body.item) && frames[body.item]
          ? 'frames'
          : null
      if (!key) throw new ErrorType(400)
      if (target[key].includes(body.item)) throw new ErrorType(409)
      target[key].push(body.item)
      write(body.id, target)
      return {}
    }
    throw new ErrorType(400)
  }
  return { read, request, review }
}
