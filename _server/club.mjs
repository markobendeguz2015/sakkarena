import { rollTreasury } from './treasury.mjs'
import { bosses } from '../src/academy.js'
import { auctions } from './auction.mjs'
import { vault } from './vault.mjs'
import { engineRatings } from '../src/profile.js'
import { advanceDaily, computerProgress } from './daily.mjs'
import { designer } from './designer.mjs'
import { prepare, gameRewards } from './prizes.mjs'
import { setupHub, week, finish, advancePersonal, mail } from './hub.mjs'
import { titles, auras, secrets, seasonItems, archive } from '../src/seasons.js'
import { operations } from './operations.mjs'
import { catalog, effects, hasItem, cost } from '../src/catalog.js'
import { randomInt } from 'node:crypto'
import { frames } from '../src/piece-sets.js'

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
export function club(db, now, ErrorType, owner) {
  db.exec(`CREATE TABLE IF NOT EXISTS cosmetics(player TEXT PRIMARY KEY REFERENCES players(id),data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL)`)
  db.exec(
    'CREATE TABLE IF NOT EXISTS computer_results(player TEXT NOT NULL, game TEXT NOT NULL, PRIMARY KEY(player,game))',
  )
  const read = (id) =>
    JSON.parse(
      db.prepare('SELECT data FROM cosmetics WHERE player=?').get(id)?.data ||
        '{"owned":[],"frames":[],"frame":-1}',
    )
  const write = (id, data) =>
    db.prepare('INSERT OR REPLACE INTO cosmetics VALUES(?,?)').run(id, JSON.stringify(data))
  const ops = operations(db, now, ErrorType, owner, snapshot, write)
  const special = vault(db,ops,snapshot,write,now,ErrorType)
  const auction = auctions(db,ops,snapshot,write,now,ErrorType)
  const hub = setupHub(db, snapshot, write, ops, now, ErrorType)
  const design = designer(db, visit, write, ErrorType)
  function snapshot(id) {
    const data = read(id)
    const month = date.format(now()).slice(0, 7)
    rollTreasury(data, month)
    data.coins ??= 0
    data.items ??= []
    for (const key of Object.keys(catalog)) {
      if (!data.items.includes(key) && hasItem(key, null, data)) data.items.push(key)
    }
    if (data.questDate !== date.format(now())) {
      data.questDate = date.format(now())
      data.played = false
      data.victory = false
    }
    week(data)
    prepare(data)
    data.odds = special.settings().odds
    data.omegaSold = !!db.prepare("SELECT 1 FROM editions WHERE kind='omega'").get()
    data.prismSold = !!db.prepare("SELECT 1 FROM editions WHERE kind='prism' AND serial=2").get()
    if (owner && db.prepare('SELECT 1 FROM players WHERE id=? AND address=?').get(id,owner)) {
      data.dragon = true
      ;(data.serials ??= {}).prism = '001/002'
      data.legacy ??= []
      if (!data.legacy.includes(month)) data.legacy.unshift(month)
    }
    data.ultraSold = !!db.prepare("SELECT 1 FROM editions WHERE kind='ultra'").get()
    return data
  }
  function visit(id) {
    const data = snapshot(id)
    const day = Math.floor(Date.parse(data.questDate) / 86400000)
    special.backup(id,data,true)
    if (data.loginDay !== day) {
      data.chain = data.loginDay === day - 1 ? data.chain + 1 : 1
      data.loginDay = day
      data.bonus = (data.chain % 7 === 0 ? 105 : 5) * ops.multiplier()
      data.coins += data.bonus
      if (data.chain >= 7 && !data.owned.includes('seven')) data.owned.push('seven')
      write(id, data)
    }
    return data
  }
  function review(g) {
    ops.record()
    const ids = g.seats.map((s) => s.player.identity?.registered && s.player.identity.id)
    if (ids.every(Boolean) && ids[0] !== ids[1]) {
      for (const player of ids) {
        const record = snapshot(player)
        const won = g.winner?.player.identity.id === player
        finish(record, won, now())
        if (g.match?.history?.length >= 2) {
          advancePersonal(record, won, now())
          gameRewards(record, g, ids.indexOf(player), won, g.points || [350, 350])
          const count = advanceDaily(record, g.match.history, player === ids[0] ? 'w' : 'b')
          if (count) mail(record, 'Napi kihívás · +' + count + ' kincsesláda', now())
        }
        ops.challenge(record)
        if (won) db.prepare('UPDATE members SET wins=wins+1 WHERE player=?').run(player)
        if (!record.played) {
          record.played = true
          record.coins += 10 * ops.multiplier()
        }
        write(player, record)
      }
    }
    if (g.winner && ids.every(Boolean) && ids[0] !== ids[1]) {
      const id = g.winner.player.identity.id
      const data = snapshot(id)
      data.wins = (data.wins || 0) + 1
      data.coins += (10 + (data.victory ? 0 : 15)) * ops.multiplier()
      data.victory = true
      data.monthly++
      if ([1, 3].includes(g.match.options.minutes)) data.fast = (data.fast || 0) + 1
      if (g.match.game.isCheckmate()) data.mates = (data.mates || 0) + 1
      for (const r of [...titles, ...auras, ...secrets, ...seasonItems(data.month)])
        if (data[r.key] >= r.goal && !data.owned.includes(r.id)) data.owned.push(r.id)
      write(id, data)
    }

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
    if (path === '/vault' && ['market','signed','bid'].includes(body.op)) return auction.market(id,body)
    if (path === '/vault') return special.request(id,body,admin)
    if (path === '/design') return design(body, id, admin)
    if (['/claimEvent', '/admin', '/gift', '/redeem', '/report', '/pulse'].includes(path))
      return ops.handle(path, body, id, admin)
    if (path === '/hub') {
      visit(id)
      return hub(id, body)
    }
    const data = visit(id),
      today = date.format(now())
    if (path === '/computerProgress') {
      return ops.atomic(() => {
        const count = computerProgress(data, body, ErrorType, (match) => {
          if (db.prepare('SELECT 1 FROM computer_results WHERE player=? AND game=?').get(id, match.id)) return
          db.prepare('INSERT INTO computer_results VALUES(?,?)').run(id, match.id)
          const won = match.winner === match.options.side
          finish(data, won, now())
          advancePersonal(data, won, now())
          const i = match.options.side === 'w' ? 0 : 1
          const profile = JSON.parse(db.prepare('SELECT data FROM players WHERE id=?').get(id).data)
          const points = [350, 350]
          points[i] = profile.rating || 350
          points[1 - i] = engineRatings[match.options.level]
          gameRewards(data, { match, winner: match.winner }, i, won, points)
          ops.challenge(data)
          if (!data.played) {
            data.played = true
            data.coins += 10 * ops.multiplier()
          }
          if (won) {
            if (match.bossId !== undefined && match.game.isCheckmate()) {
              const boss = bosses[match.bossId]
              data.bossWins ??= []
              if (!data.bossWins.includes(match.bossId)) {
                data.bossWins.push(match.bossId)
                data.chests = (data.chests || 0) + boss.chests
                mail(data, 'FinalBoss · ' + boss.name + ' legyőzve · +' + boss.chests + ' láda', now())
              }
            }
            data.wins = (data.wins || 0) + 1
            data.monthly++
            data.coins += (10 + (data.victory ? 0 : 15)) * ops.multiplier()
            data.victory = true
            if ([1, 3].includes(match.options.minutes)) data.fast = (data.fast || 0) + 1
            if (match.game.isCheckmate()) {
              data.mates = (data.mates || 0) + 1
              if (data.puzzle !== data.questDate) {
                data.puzzle = data.questDate
                data.pass.xp += 20
                data.chests = (data.chests || 0) + 1
                mail(data, 'Napi feladvány vagy matt gép ellen · +20 XP · +1 láda', now())
              }
            }
            db.prepare('UPDATE members SET wins=wins+1 WHERE player=?').run(id)
          }
          for (const r of [...titles, ...auras, ...secrets, ...seasonItems(data.month)])
            if (data[r.key] >= r.goal && !data.owned.includes(r.id)) data.owned.push(r.id)
        })
        if (count) mail(data, 'Napi kihívás · +' + count + ' kincsesláda', now())
        write(id, data)
        return { count, progress: data.dailyTasks, rewards: data }
      })
    }
    if (path === '/club')
      return { ...data, ready: data.day !== today, ...ops.campaign(), double: ops.multiplier() === 2 }
    if (path === '/buy') {
      const idItem = body.item
      if (typeof idItem !== 'string' || !Object.hasOwn(catalog, idItem) || catalog[idItem].chestOnly)
        throw new ErrorType(400)
      const price = cost(idItem, ops.campaign().sale, data)
      if (body.quotedPrice !== undefined && body.quotedPrice !== price) throw new ErrorType(409)
      if (data.items.includes(idItem) || data.coins < price) throw new ErrorType(409)
      data.coins -= price
      data.items.push(idItem)
      ops.atomic(() => {
        write(id, data)
        ops.sold(idItem)
      })
      return { ...data, ...ops.campaign(), double: ops.multiplier() === 2 }
    }
    if (path === '/effect') {
      if (body.item !== '' && (!data.items.includes(body.item) || !Object.hasOwn(effects, body.item)))
        throw new ErrorType(403)
      data.effect = body.item
      write(id, data)
      return { ...data, ...ops.campaign(), double: ops.multiplier() === 2 }
    }
    if (path === '/spin') {
      if (data.day === today) throw new ErrorType(409)
      const remaining = frames.map((_, i) => i).filter((i) => !data.frames.includes(i))
      const prize = remaining.length ? remaining[randomInt(remaining.length)] : randomInt(frames.length)
      if (remaining.length) data.frames.push(prize)
      data.day = today
      write(id, data)
      return { ...data, prize, ready: false }
    }
    if (path === '/frame') {
      if (body.frame !== -1 && !data.frames.includes(body.frame)) throw new ErrorType(403)
      data.frame = body.frame
      write(id, data)
      return {}
    }
    if (path === '/style') {
      for (const [key, list] of [
        ['title', [...titles, ...archive(data.owned, 'title')]],
        ['aura', auras],
      ]) {
        const value = body[key]
        if (value !== '' && (!data.owned.includes(value) || !list.some((r) => r.id === value)))
          throw new ErrorType(403)
        data[key] = value
      }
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
      db.prepare("INSERT INTO actions(at,kind,player,label,detail) VALUES(?,'dismiss',?,'Admin',?)").run(
        now(),
        id,
        String(body.id),
      )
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
    throw new ErrorType(400)
  }
  return { read: snapshot, visit, request, review, ops, settle: auction.settle }
}
