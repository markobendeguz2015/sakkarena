import { signedSets, weeklySet } from '../src/lots.js'
import { mail } from './hub.mjs'

const local = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' })
function period(time) {
  const day = new Date(local.format(time))
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7))
  const id = 'lot' + day.toISOString().slice(0, 10).replaceAll('-', '')
  day.setUTCDate(day.getUTCDate() + 7)
  return { id, end: day.toISOString().slice(0, 10) }
}

export function auctions(db, ops, read, write, now, ErrorType) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS weeklyBid(item TEXT PRIMARY KEY, bidder TEXT NOT NULL, amount INTEGER NOT NULL)',
  )
  function award(id, d, s) {
    db.prepare('INSERT INTO editions VALUES(?,1,?)').run(s.id, id)
    d.owned.push(s.id)
    ;(d.serials ??= {})[s.id] = '001/001'
    mail(d, (s.signed ? '♛ Alapítói aláírás · ' : 'Nyertes licit · ') + s.name + ' · 001/001', now())
    write(id, d)
  }
  function settle() {
    const { id } = period(now())
    const expired = db.prepare('SELECT * FROM weeklyBid WHERE item < ?')
    if (!expired.get(id)) return
    ops.atomic(() => {
      for (const row of expired.all(id)) {
        award(row.bidder, read(row.bidder), weeklySet(row.item))
        db.prepare('DELETE FROM weeklyBid WHERE item=?').run(row.item)
      }
    })
  }
  function market(id, b) {
    return ops.atomic(() => {
      const { id: item, end } = period(now())
      const d = read(id)
      const sold = (s) => !!db.prepare('SELECT 1 FROM editions WHERE kind=?').get(s.id)
      const fail = () => {
        throw new ErrorType(409)
      }
      const current = () => db.prepare('SELECT * FROM weeklyBid WHERE item=?').get(item)
      if (b.op === 'signed') {
        const s = signedSets.find((s) => s.id === b.item)
        if (!s || sold(s) || d.coins < s.price || b.price !== s.price) fail()
        d.coins -= s.price
        award(id, d, s)
      }
      if (b.op === 'bid') {
        const prior = current()
        if (
          b.item !== item ||
          !Number.isSafeInteger(b.amount) ||
          b.amount > d.coins ||
          b.amount < (prior ? prior.amount + 100 : 1000) ||
          prior?.bidder === id
        )
          fail()
        if (prior) {
          const other = read(prior.bidder)
          other.coins += prior.amount
          mail(
            other,
            'Túllicitáltak · ' + weeklySet(item).name + ' · Visszakaptál ' + prior.amount + ' érmét.',
            now(),
          )
          write(prior.bidder, other)
        }
        d.coins -= b.amount
        write(id, d)
        db.prepare('INSERT OR REPLACE INTO weeklyBid VALUES(?,?,?)').run(item, id, b.amount)
      }
      const top = current()
      return {
        item,
        end,
        amount: top?.amount || 0,
        leading: top?.bidder === id,
        sold: signedSets.filter(sold).map((s) => s.id),
        coins: d.coins,
        owned: d.owned,
        serials: d.serials || {},
      }
    })
  }
  return { settle, market }
}
