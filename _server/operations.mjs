import { liveEconomy } from './owner.mjs'
import { studio } from './studio.mjs'
import { mail } from './hub.mjs'
import { randomBytes } from 'node:crypto'
import { catalog } from '../src/catalog.js'
import { copiedSet, giftableSets, frames } from '../src/piece-sets.js'
import { titles, auras, cups, seasonItems } from '../src/seasons.js'

const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' })
const uid = () => randomBytes(10).toString('hex').toUpperCase()
export function operations(db, now, ErrorType, owner, read, write) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS options(key TEXT PRIMARY KEY,value TEXT);
 CREATE TABLE IF NOT EXISTS actions(id INTEGER PRIMARY KEY,at INTEGER,kind TEXT,player TEXT,label TEXT,detail TEXT);
 CREATE INDEX IF NOT EXISTS action_kind ON actions(kind,player,at);
 CREATE TABLE IF NOT EXISTS promos(code TEXT PRIMARY KEY,expires INTEGER,remaining INTEGER,reward TEXT);
 CREATE TABLE IF NOT EXISTS claimed(code TEXT,player TEXT,PRIMARY KEY(code,player));
 CREATE TABLE IF NOT EXISTS sanctions(player TEXT PRIMARY KEY,until INTEGER,reason TEXT);
 CREATE TABLE IF NOT EXISTS complaints(id INTEGER PRIMARY KEY,at INTEGER,player TEXT,subject TEXT,reason TEXT,closed INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS daily(date TEXT PRIMARY KEY,games INTEGER);
 CREATE TABLE IF NOT EXISTS sales(item TEXT PRIMARY KEY,total INTEGER);
 CREATE TABLE IF NOT EXISTS badges(id TEXT PRIMARY KEY,name TEXT UNIQUE);
 `)
  const get = (key) =>
    JSON.parse(db.prepare('SELECT value FROM options WHERE key=?').get(key)?.value || 'null')
  const put = (key, value) =>
    db.prepare('INSERT OR REPLACE INTO options VALUES(?,?)').run(key, JSON.stringify(value))
  const fail = (status = 400) => {
    throw new ErrorType(status)
  }
  function str(value, max = 240) {
    if (typeof value !== 'string' || !value.trim() || value.length > max) fail()
    return value.trim()
  }
  function num(value, max, min = 1) {
    if (!Number.isSafeInteger(value) || value < min || value > max) fail()
    return value
  }
  const player = (id) =>
    typeof id === 'string' && db.prepare('SELECT address,data FROM players WHERE id=?').get(id)
  const badges = () => db.prepare('SELECT * FROM badges ORDER BY rowid DESC').all()
  function atomic(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  function log(kind, id, label, detail = '') {
    const name = JSON.parse(player(id)?.data || '{}').name || 'Játékos'
    db.prepare('INSERT INTO actions(at,kind,player,label,detail) VALUES(?,?,?,?,?)').run(
      now(),
      kind,
      id,
      name,
      label + (detail ? ' · ' + detail : ''),
    )
  }
  const peers = new Map()
  const banned = (id) =>
    !!id && !!db.prepare('SELECT 1 FROM sanctions WHERE player=? AND until>?').get(id, now())
  function blocked(id) {
    if (id && owner && player(id)?.address === owner) return false
    return !!get('maintenance') || banned(id)
  }
  function pulse(id, guest) {
    const key = id || (typeof guest === 'string' && /^[a-f0-9-]{36}$/.test(guest) ? guest : null)
    for (const [k, t] of peers) if (t < now() - 45000) peers.delete(k)
    if (key && peers.size < 10000) peers.set(key, now())
    const warning = id
      ? db
          .prepare(
            "SELECT id,detail FROM actions WHERE kind='warning' AND player=? ORDER BY id DESC LIMIT 1",
          )
          .get(id)
      : null
    const wallet = id ? read(id) : null
    return {
      arrival: get('arrival')?.until > now() ? get('arrival').id : null,
      notice: get('notice'),
      maintenance: !!get('maintenance'),
      warning,
      ...(wallet && { coins: wallet.coins, unread: wallet.unread || 0 }),
    }
  }
  function reward(body) {
    const item = body.item
    if (item === 'chests') {
      const amount = num(body.amount, 1000000)
      return { item, amount, label: amount + ' kincsesláda' }
    }
    if (item === 'coins') {
      const amount = num(body.amount, 1000000)
      return { item, amount, label: amount + ' Arénaérme' }
    }
    if (Number.isInteger(item) && frames[item])
      return { item, key: 'frames', label: frames[item] + ' keret' }
    if (typeof item === 'string' && Object.hasOwn(catalog, item))
      return { item, key: 'items', label: catalog[item].name }
    const badge = badges().find((x) => x.id === item)
    if (badge) return { item: badge, key: 'badges', label: badge.name }
    const entry = [
      ...giftableSets,
      ...titles,
      ...auras,
      ...cups,
      ...seasonItems(day.format(now()).slice(0, 7)),
    ].find((x) => x.id === item)
    if (!entry) fail()
    return { item, key: 'owned', label: entry.name }
  }
  function grant(id, r, source, fallback = false) {
    if (!player(id)) fail()
    const data = read(id)
    if (r.amount) data[r.item] = (data[r.item] || 0) + r.amount
    else {
      const list = (data[r.key] ??= [])
      if (list.some((x) => (r.key === 'badges' ? x.id === r.item.id : x === r.item))) {
        if (!fallback) fail(409)
        return grant(id, { item: 'coins', amount: 100, label: '100 Arénaérme' }, source)
      }
      list.push(r.item)
    }
    mail(data, source + ' · ' + r.label, now())
    write(id, data)
    if (source === 'Admin' && !fallback)
      db.prepare('INSERT INTO receipts(player,at,spec) VALUES(?,?,?)').run(id, now(), JSON.stringify(r))
    log('gift', id, r.label, source)
    return { label: r.label }
  }
  function promo(id, body) {
    const code = str(body.code, 32).toUpperCase()
    const row = db
      .prepare('SELECT * FROM promos WHERE code=? AND expires>? AND remaining>0')
      .get(code, now())
    if (!row || db.prepare('SELECT 1 FROM claimed WHERE code=? AND player=?').get(code, id)) fail(409)
    const result = grant(id, JSON.parse(row.reward), 'Ajándékkód')
    db.prepare('INSERT INTO claimed VALUES(?,?)').run(code, id)
    db.prepare('UPDATE promos SET remaining=remaining-1 WHERE code=?').run(code)
    return result
  }
  function campaign() {
    const deal = get('sale')
    return { doubleUntil: get('double') || 0, sale: deal?.until > now() ? deal : null }
  }
  const tools = studio({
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
  })
  function handle(path, b, id, admin) {
    if (path === '/claimEvent')
      return atomic(() => {
        const event = tools.active(),
          d = read(id)
        if (!event || event.id !== b.event || d.claimedEvent === event.id) fail(409)
        d.claimedEvent = event.id
        write(id, d)
        return grant(id, event.prize, 'Esemény')
      })
    if (admin && path === '/admin' && b.op === 'live') {
      pulse(id)
      const lastMinute = (get('chestActivity') || []).filter(r=>r.time>now()-60000).reduce((sum,r)=>sum+r.count,0)
      return { lastMinute, ...liveEconomy(db,owner), online:peers.size, today:db.prepare('SELECT games FROM daily WHERE date=?').get(day.format(now()))?.games || 0,
        chests:get('chestTotal') || 0, recent:get('rareDrops') || [] }
    }
    if (path !== '/admin' || !admin) return dispatch(path, b, id, admin)
    return atomic(() => {
      const result = tools.run(b) ?? dispatch(path, b, id, admin)
      if (
        !['personalStatus', 'dashboard', 'history', 'inspect', 'codes', 'reports', 'audit', 'teams', 'record'].includes(b.op)
      )
        log(
          b.op,
          typeof b.id === 'string' ? b.id : id,
          [
            b.mode,
            b.name,
            b.item,
            b.on === true ? 'bekapcsolva' : b.on === false ? 'kikapcsolva' : b.stop ? 'leállítva' : null,
            result.label !== b.name ? result.label : null,
            result.count,
          ]
            .filter((x) => x != null)
            .join(' · ')
            .slice(0, 160),
        )
      return result
    })
  }
  function dispatch(path, b, id, admin) {
    if (path === '/pulse') return pulse(id)
    if (path === '/redeem') return atomic(() => promo(id, b))
    if (path === '/report') {
      if (
        db.prepare('SELECT count(*) n FROM complaints WHERE player=? AND at>?').get(id, now() - 86400000)
          .n >= 5
      )
        fail(429)
      db.prepare('INSERT INTO complaints(at,player,subject,reason) VALUES(?,?,?,?)').run(
        now(),
        id,
        str(b.subject, 80),
        str(b.reason, 500),
      )
      return {}
    }
    if (!admin) fail(403)
    if (path === '/gift') return atomic(() => grant(b.id, reward(b), 'Admin'))
    const target = player(b.id)
    switch (b.op) {
      case 'royal': {
        const d = read(id)
        if (!d.legacy) fail(403)
        if (b.joker) {
          const w = d.week
          if (!['games','wins'].includes(b.joker) || w.joker || w[b.joker] >= (b.joker === 'games' ? 15 : 10)) fail(409)
          w.joker = b.joker
        } else {
          if (!['♞','♛','♜','♚'].includes(b.crest) || !/^#[a-f0-9]{6}$/i.test(b.color)) fail()
          d.royal = { crest:b.crest, color:b.color, trail:b.trail === true, eclipse:b.eclipse === true }
        }
        write(id,d)
        return { royal:d.royal, week:d.week }
      }
      case 'copySet': {
        const set = copiedSet(b.item)
        if (!target || !set) fail()
        return grant(b.id, { key: 'owned', item: set.id, label: 'Alapítói másolat · ' + set.name }, 'Admin')
      }
      case 'personalStatus':
      case 'personal':
      case 'cancelPersonal': {
        if (!target) fail()
        const d = read(b.id), p = d.personal, at = now()
        if (b.op === 'personalStatus') return { personal: p || null }
        const active = p && !p.done && (!p.until || at < p.until)
        let label
        if (b.op === 'cancelPersonal') {
          if (!active || b.challenge !== p.id) fail(409)
          delete d.personal
          label = 'A kihívást az Alapító visszavonta.'
        } else {
          if (active) fail(409)
          if (!['games', 'wins'].includes(b.metric)) fail()
          const goal = num(b.goal, 10000), amount = num(b.amount, 1000000)
          const days = num(b.days ?? 0, 365, 0)
          d.personal = { id: uid(), metric: b.metric, goal, amount, count: 0, until: days ? at + days * 86400000 : 0 }
          label = goal + (b.metric === 'wins' ? ' győzelem' : ' befejezett parti') +
            ' · ' + amount + ' Arénaérme · ' + (days ? days + ' nap' : 'Időkorlát nélkül')
        }
        mail(d, 'Az Alapító személyes kihívása · ' + label, at)
        d.mail[0].official = true
        write(b.id, d)
        return { label }
      }
      case 'dashboard': {
        pulse(id)
        return {
          ranks: tools.ranks(),
          weekly: get('weekly'),
          limited: tools.active(),
          stealth: !!get('stealth'),
          players: db.prepare('SELECT count(*) n FROM players').get().n,
          online: peers.size,
          daily: db.prepare('SELECT * FROM daily ORDER BY date DESC LIMIT 30').all(),
          today: day.format(now()),
          sales: db.prepare('SELECT * FROM sales ORDER BY total DESC').all(),
          badges: badges(),
          maintenance: !!get('maintenance'),
          notice: get('notice'),
          cup: get('cup'),
          ...campaign(),
        }
      }
      case 'history':
        return {
          rows: db
            .prepare("SELECT * FROM actions WHERE kind='gift' ORDER BY id DESC LIMIT 50 OFFSET ?")
            .all(num(b.offset ?? 0, 10000000, 0)),
        }
      case 'codes':
        return {
          rows: db
            .prepare('SELECT * FROM promos ORDER BY rowid DESC LIMIT 50')
            .all()
            .map((r) => ({ ...r, label: JSON.parse(r.reward).label })),
        }
      case 'generate': {
        const code = uid()
        db.prepare('INSERT INTO promos VALUES(?,?,?,?)').run(
          code,
          now() + num(b.hours, 8760) * 3600000,
          num(b.limit, 100000),
          JSON.stringify(reward(b)),
        )
        return { code }
      }
      case 'revoke':
        db.prepare('UPDATE promos SET remaining=0 WHERE code=?').run(str(b.code))
        break
      case 'badge': {
        const name = str(b.name, 32)
        if (/admin|tulajdonos|fejlesztő/i.test(name) || badges().length >= 100) fail()
        if (!db.prepare('INSERT OR IGNORE INTO badges VALUES(?,?)').run('badge' + uid(), name).changes)
          fail(409)
        break
      }
      case 'reports':
        return { rows: db.prepare('SELECT * FROM complaints WHERE closed=0 ORDER BY id LIMIT 100').all() }
      case 'resolve':
        db.prepare('UPDATE complaints SET closed=1 WHERE id=?').run(num(b.report, Number.MAX_SAFE_INTEGER))
        break
      case 'inspect':
        if (!target) fail()
        return {
          avatar: JSON.parse(target.data).avatar,
          ban: db.prepare('SELECT * FROM sanctions WHERE player=? AND until>?').get(b.id, now()),
        }
      case 'moderate': {
        if (!target || target.address === owner) fail(403)
        const reason = str(b.reason)
        if (b.mode === 'warn') log('warning', b.id, reason)
        else if (b.mode === 'avatar') {
          const profile = JSON.parse(target.data)
          profile.avatar = 'n'
          db.prepare('UPDATE players SET data=?,version=version+1 WHERE id=?').run(
            JSON.stringify(profile),
            b.id,
          )
          log('warning', b.id, 'Profilképedet eltávolítottuk. ' + reason)
        } else if (b.mode === 'lift') db.prepare('DELETE FROM sanctions WHERE player=?').run(b.id)
        else if (['ban', 'permanent'].includes(b.mode)) {
          db.prepare('INSERT OR REPLACE INTO sanctions VALUES(?,?,?)').run(
            b.id,
            b.mode === 'permanent' ? Number.MAX_SAFE_INTEGER : now() + num(b.hours, 87600) * 3600000,
            reason,
          )
          db.prepare('DELETE FROM sessions WHERE player=?').run(b.id)
        } else fail()
        break
      }
      case 'notice':
        put('notice', b.text ? { id: uid(), text: str(b.text, 360) } : null)
        break
      case 'maintenance':
        if (typeof b.on !== 'boolean') fail()
        put('maintenance', b.on)
        break
      case 'double':
        put('double', b.hours ? now() + num(b.hours, 8760) * 3600000 : 0)
        break
      case 'sale': {
        if (!b.hours) {
          put('sale', null)
          break
        }
        if (b.item !== 'all' && !Object.hasOwn(catalog, b.item)) fail()
        put('sale', {
          item: b.item,
          percent: num(b.percent, 95),
          until: now() + num(b.hours, 8760) * 3600000,
        })
        break
      }
      case 'cup': {
        if (get('cup')) fail(409)
        if (![4, 8, 16].includes(b.size)) fail()
        put('cup', { id: uid(), name: str(b.name, 40), size: b.size, prize: reward(b) })
        break
      }
      case 'cancelCup':
        put('cup', null)
        break
      default:
        fail()
    }
    return {}
  }
  function record() {
    db.prepare('INSERT INTO daily VALUES(?,1) ON CONFLICT(date) DO UPDATE SET games=games+1').run(
      day.format(now()),
    )
  }
  function sold(item) {
    db.prepare('INSERT INTO sales VALUES(?,1) ON CONFLICT(item) DO UPDATE SET total=total+1').run(item)
  }
  return {
    challenge: tools.challenge,
    events: () => ({ weekly: get('weekly'), limited: tools.active() }),
    arrival: () => put('arrival',{id:uid(),until:now()+45000}),
    opened: (name, reveal) => {
      const results = (reveal.results || [reveal]).filter(r=>Number.isInteger(r.winner))
      if (!results.length) return
      put('chestTotal',(get('chestTotal') || 0)+results.length)
      const time = Math.floor(now()/1000)*1000
      const activity = (get('chestActivity') || []).filter(r=>r.time>time-60000)
      if (activity.at(-1)?.time === time) activity.at(-1).count += results.length
      else activity.push({time,count:results.length})
      put('chestActivity',activity)
      const rare = results.filter(r=>r.item || r.set).slice(-6).reverse()
      if (rare.length) {
        put('rareDrops',[...rare.map(r=>({name, at:now(), prize:r.notice})),...(get('rareDrops') || [])].slice(0,6))
      }
    },
    hidden: () => !!get('stealth'),
    appearance: (id) => {
      const {frame,name,wings} = read(id).specials || {}
      return frame || name || wings ? {frame,name,wings} : undefined
    },
    dragon: (id) => !!read(id).dragon,
    rank: (id) => {
      const d = read(id)
      return d.playCount >= 1000 ? {galaxy:true} : d.rank
    },
    isFounder: (id) => !!owner && player(id)?.address === owner,
    handle,
    blocked,
    banned,
    pulse,
    record,
    sold,
    campaign,
    atomic,
    multiplier: () => (get('double') > now() ? 2 : 1),
    maintenance: () => !!get('maintenance'),
    tournament: () => get('cup'),
    start: () => put('cup', null),
    champion: (id, cup) => atomic(() => grant(id, cup.prize, cup.name, true)),
  }
}
