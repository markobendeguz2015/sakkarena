import { holidayComplete } from '../src/holiday.js'
import { randomUUID } from 'node:crypto'
const color = (value) => typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value)
function valid(d) {
  return (
    d &&
    typeof d.name === 'string' &&
    /^[\p{L}\d ._-]{1,32}$/u.test(d.name) &&
    d.name.trim() &&
    ['board', 'scene', 'mate'].includes(d.kind) &&
    color(d.light) &&
    color(d.dark) &&
    Number.isInteger(d.price) &&
    d.price >= 0 &&
    d.price <= 100000 &&
    Number.isInteger(d.tier) &&
    d.tier >= 0 &&
    d.tier < 7 &&
    Array.isArray(d.paths) &&
    d.paths.length <= 160 &&
    d.paths.every(
      (p) =>
        p &&
        color(p.color) &&
        Number.isInteger(p.size) &&
        p.size >= 1 &&
        p.size <= 65 &&
        Array.isArray(p.xy) &&
        p.xy.length >= 2 &&
        p.xy.length % 2 === 0 &&
        p.xy.every((x) => Number.isInteger(x) && x >= 0 && x <= 600),
    )
  )
}
export function designer(db, visit, write, ErrorType) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS designs(id TEXT PRIMARY KEY,body TEXT NOT NULL,public INTEGER NOT NULL)',
  )
  const all = db.prepare('SELECT * FROM designs ORDER BY rowid DESC')
  return (b, user, owner) => {
    if (b.action && b.action !== 'buy' && !owner) throw new ErrorType(403)
    const data = visit(user)
    const fail = () => {
      throw new ErrorType(409)
    }
    const rows = all.all()
    const row = rows.find((r) => r.id === b.id)
    if (b.action === 'save') {
      if (!valid(b.draft) || JSON.stringify(b.draft).length > 18000 || rows.length >= 60) fail()
      const { name, kind, light, dark, paths, price, tier } = b.draft
      db.prepare('INSERT INTO designs VALUES (?,?,0)').run(
        'art' + randomUUID(),
        JSON.stringify({ name, kind, light, dark, paths, price, tier }),
      )
    } else if (b.action === 'publish') {
      if (!row) fail()
      db.prepare('UPDATE designs SET public=1 WHERE id=?').run(row.id)
    } else if (b.action === 'discard') {
      if (!row || row.public) fail()
      db.prepare('DELETE FROM designs WHERE id=?').run(row.id)
    } else if (b.action === 'buy') {
      if (!row?.public || data.items.includes(row.id)) fail()
      const item = JSON.parse(row.body)
      const price = Math.ceil(item.price * (item.tier >= 5 && holidayComplete(data) ? 0.6 : 1))
      if (price !== b.price || price > data.coins) fail()
      data.coins -= price
      data.items.push(row.id)
      write(user, data)
    } else if (b.action) fail()
    return {
      designs: all
        .all()
        .filter((r) => r.public || owner)
        .map((r) => ({ ...JSON.parse(r.body), id: r.id, public: !!r.public })),
    }
  }
}
