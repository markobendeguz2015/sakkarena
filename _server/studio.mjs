import { mail } from './hub.mjs'
import { cities } from '../src/catalog.js'
import { giftableSets } from '../src/piece-sets.js'

export function studio({
  db,
  now,
  get,
  put,
  str,
  num,
  fail,
  player,
  read,
  write,
  grant,
  reward,
  uid,
  log,
  banned,
}) {
  db.exec(`CREATE TABLE IF NOT EXISTS lastLogin(player TEXT PRIMARY KEY,at INTEGER);
 CREATE TABLE IF NOT EXISTS receipts(id INTEGER PRIMARY KEY,player TEXT,at INTEGER,spec TEXT,undone INTEGER DEFAULT 0);
 CREATE INDEX IF NOT EXISTS byRecipient ON receipts(player,undone,id);
 CREATE TABLE IF NOT EXISTS customRanks(id TEXT PRIMARY KEY,name TEXT UNIQUE,a TEXT,b TEXT)`)
  const ranks = () => db.prepare('SELECT * FROM customRanks ORDER BY rowid DESC').all()
  const active = () => {
    const event = get('limited')
    return event?.until > now() ? event : null
  }
  function challenge(d) {
    const q = get('weekly')
    if (!q) return
    const w = d.week
    if (w[q.metric] >= q.goal && !w.claimed) {
      w.claimed = true
      d.pass.xp+=100
      d.chests = (d.chests || 0) + q.count
      mail(d, q.name + ' · +' + q.count + ' kincsesláda', now())
    }
  }
  function run(b) {
    const id = b.id
    const target = player(id)
    switch (b.op) {
      case 'record': {
        if (!target) fail()
        const { name, wins, losses, rating } = JSON.parse(target.data)
        const d = read(id)
        return {
          name,
          wins,
          losses,
          rating,
          coins: d.coins,
          chests: d.chests,
          owned: d.owned,
          items: d.items,
          frames: d.frames,
          badges: d.badges,
          rank: d.rank,
          run: d.run,
          best: d.best,
          banned: banned(id),
          last: db.prepare('SELECT at FROM lastLogin WHERE player=?').get(id)?.at,
          receipts: db
            .prepare('SELECT id,at,spec FROM receipts WHERE player=? AND undone=0 ORDER BY id DESC')
            .all(id)
            .map((r) => ({ id: r.id, at: r.at, label: JSON.parse(r.spec).label })),
        }
      }
      case 'undoGift': {
        if (!target) fail()
        const receipt = db
          .prepare('SELECT * FROM receipts WHERE player=? AND id=? AND undone=0')
          .get(id, num(b.receipt, Number.MAX_SAFE_INTEGER))
        if (!receipt) fail(409)
        const r = JSON.parse(receipt.spec),
          d = read(id)
        if (r.amount) {
          if (!(d[r.item] >= r.amount)) fail(409)
          d[r.item] -= r.amount
        } else {
          const list = d[r.key] || []
          const index = list.findIndex((x) => (r.key === 'badges' ? x.id === r.item.id : x === r.item))
          if (index < 0) fail(409)
          list.splice(index, 1)
          for (const key of ['effect', 'frame', 'title', 'aura'])
            if (d[key] === r.item) d[key] = key === 'frame' ? -1 : ''
        }
        db.prepare('UPDATE receipts SET undone=1 WHERE id=?').run(receipt.id)
        mail(d, 'Admin · Visszavonva · ' + r.label, now())
        write(id, d)
        return { label: r.label }
      }
      case 'bulk':
      case 'letter': {
        const spec = b.op === 'bulk' ? reward(b) : null
        const text = spec ? '' : str(b.text, 500)
        if (b.all !== true && !target) fail()
        const ids = b.all === true ? db.prepare('SELECT id FROM players').all() : [{ id }]
        let count = 0
        for (const row of ids) {
          const d = read(row.id)
          if (spec) {
            if (
              spec.key &&
              d[spec.key]?.some((x) => (spec.key === 'badges' ? x.id === spec.item.id : x === spec.item))
            )
              continue
            grant(row.id, spec, 'Admin')
          } else {
            mail(d, 'SakkArena • Hivatalos · ' + text, now())
            write(row.id, d)
          }
          count++
        }
        return { count, label: spec?.label || 'Üzenet' }
      }
      case 'newRank': {
        const name = str(b.name, 22)
        if (
          !/^[\p{L}\d -]+$/u.test(name) ||
          /galaxis|alapító|admin|fejlesztő|tulajdonos/i.test(name) ||
          ![b.a, b.b].every((c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c))
        )
          fail()
        if (
          !db.prepare('INSERT OR IGNORE INTO customRanks VALUES(?,?,?,?)').run(uid(), name, b.a, b.b)
            .changes
        )
          fail(409)
        return { ranks: ranks(), label: name }
      }
      case 'assignRank': {
        if (!target) fail()
        const d = read(id)
        const rank = ranks().find((r) => r.id === b.rank)
        if (!rank && b.rank !== '') fail()
        d.rank = rank || null
        mail(d, 'Rang · ' + (rank?.name || 'Győzelmek szerinti rang'), now())
        write(id, d)
        return { label: rank?.name || 'Alaprang' }
      }
      case 'audit':
        return {
          rows: db
            .prepare('SELECT * FROM actions ORDER BY id DESC LIMIT 50 OFFSET ?')
            .all(num(b.offset ?? 0, 10000000, 0)),
        }
      case 'teams':
        return {
          teams: db
            .prepare('SELECT code,name FROM clans ORDER BY name')
            .all()
            .map((c) => ({
              ...c,
              members: db
                .prepare(
                  "SELECT player id,json_extract(data,'$.name') name FROM members JOIN players ON players.id=members.player WHERE code=?",
                )
                .all(c.code),
            })),
        }
      case 'renameClan':
      case 'deleteClan':
      case 'kick': {
        const code = str(b.code)
        const clan = db.prepare('SELECT name FROM clans WHERE code=?').get(code)
        if (!clan) fail(409)
        if (b.op === 'renameClan') {
          const name = str(b.name, 24)
          if (
            !/^[\p{L}\d -]{3,24}$/u.test(name) ||
            !db.prepare('UPDATE OR IGNORE clans SET name=? WHERE code=?').run(name, code).changes
          )
            fail(409)
        } else {
          if (b.op === 'kick') {
            if (
              !target ||
              !db.prepare('DELETE FROM members WHERE code=? AND player=?').run(code, id).changes
            )
              fail(409)
          } else db.prepare('DELETE FROM members WHERE code=?').run(code)
          db.prepare(
            'DELETE FROM clans WHERE code=? AND NOT EXISTS(SELECT 1 FROM members WHERE code=?)',
          ).run(code, code)
        }
        return { label: clan.name }
      }
      case 'weekly': {
        if (!['games', 'wins'].includes(b.metric)) fail()
        put(
          'weekly',
          b.stop
            ? null
            : {
                name: str(b.name, 42),
                metric: b.metric,
                goal: num(b.goal, 1000),
                count: num(b.count, 1000),
              },
        )
        return {}
      }
      case 'limited': {
        if (b.stop) {
          put('limited', null)
          return {}
        }
        if (!Object.hasOwn(cities, b.item) && !giftableSets.some((s) => s.id === b.item)) fail()
        put('limited', {
          id: uid(),
          name: str(b.name, 42),
          until: now() + num(b.hours, 8760) * 3600000,
          prize: reward(b),
        })
        return {}
      }
      case 'stealth':
        if (typeof b.on !== 'boolean') fail()
        put('stealth', b.on)
        return {}
    }
  }
  return { run, ranks, active, challenge }
}
