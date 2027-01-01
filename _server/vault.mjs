import { Match } from '../src/game.js'
import { limited, omega, collection } from '../src/solstice.js'
import { treasury } from './treasury.mjs'
import { treasures } from '../src/treasures.js'
import { previewBox } from './mosaic.mjs'
import { prism, editions, ultra } from '../src/piece-sets.js'
import { mail } from './hub.mjs'
import { randomInt } from 'node:crypto'

export function vault(db, ops, read, write, now, ErrorType) {
  db.exec(`CREATE TABLE IF NOT EXISTS game_archive(seq INTEGER PRIMARY KEY,player TEXT,game TEXT,data TEXT,UNIQUE(player,game));
 CREATE INDEX IF NOT EXISTS archive_page ON game_archive(player,seq);
 CREATE TABLE IF NOT EXISTS editions(kind TEXT,serial INTEGER,player TEXT,PRIMARY KEY(kind,serial),UNIQUE(kind,player));
 CREATE TABLE IF NOT EXISTS vaultConfig(id INTEGER PRIMARY KEY,data TEXT);
 CREATE TABLE IF NOT EXISTS recovery(id INTEGER PRIMARY KEY,player TEXT,at INTEGER,day TEXT,data TEXT);
 CREATE INDEX IF NOT EXISTS recoveryPlayer ON recovery(player,id)`)
  const settings = () =>
    JSON.parse(
      db.prepare('SELECT data FROM vaultConfig WHERE id=1').get()?.data || '{"tiers":[],"labels":{}}',
    )
  const player = (id) => db.prepare('SELECT data FROM players WHERE id=?').get(id)
  function backup(id, d, auto = false) {
    if (auto && db.prepare('SELECT 1 FROM recovery WHERE player=? AND day=?').get(id, d.questDate)) return
    const { wins, losses, rating, progress } = JSON.parse(player(id).data)
    const { items, owned, frames } = d
    db.prepare('INSERT INTO recovery(player,at,day,data) VALUES(?,?,?,?)').run(
      id,
      now(),
      d.questDate,
      JSON.stringify({ wins, losses, rating, progress, items, owned, frames }),
    )
    db.prepare(
      'DELETE FROM recovery WHERE player=? AND id NOT IN (SELECT id FROM recovery WHERE player=? ORDER BY id DESC LIMIT 30)',
    ).run(id, id)
  }
  function request(id, b, admin) {
    return ops.atomic(() => {
      const cfg = settings()
      const fail = (status = 409) => {
        throw new ErrorType(status)
      }
      if (b.op === 'archiveList') {
        const before = Number.isSafeInteger(b.before) ? b.before : Number.MAX_SAFE_INTEGER
        const rows = db.prepare('SELECT seq,data FROM game_archive WHERE player=? AND seq<? ORDER BY seq DESC LIMIT 20').all(id,before)
        return { games:rows.map(r=>JSON.parse(r.data)), next:rows.length===20 ? rows.at(-1).seq : null }
      }
      if (b.op === 'archiveSave') {
        const g = b.game
        if (typeof g?.id !== 'string' || !/^[\w-]{1,80}$/.test(g.id) ||
            !Array.isArray(g.moves) || g.moves.length > 2000 ||
            !g.moves.every(m=>typeof m==='string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))) fail(400)
        let match
        try { match = new Match(g) } catch { fail(400) }
        if (!match.over) fail(400)
        db.prepare('INSERT INTO game_archive(player,game,data) VALUES(?,?,?) ON CONFLICT(player,game) DO UPDATE SET data=excluded.data')
          .run(id,g.id,JSON.stringify({...JSON.parse(match.serialize()),result:match.winner,at:Number.isSafeInteger(g.at)?g.at:now()}))
        return { saved:true }
      }
      const d = read(id)
      if (['legends','legendBuy','legendEquip'].includes(b.op)) {
        const sold = db.prepare('SELECT count(*) n FROM editions WHERE kind=?')
        if (b.op !== 'legends') {
          const s = limited.find(x=>x.id === b.item)
          if (!s) fail(400)
          if (b.op === 'legendBuy') {
            const n = sold.get(s.id).n + 1
            if (n > s.limit || b.price !== s.price || d.coins < s.price || d.owned.includes(s.id)) fail()
            db.prepare('INSERT INTO editions VALUES(?,?,?)').run(s.id,n,id)
            const serial = [n,s.limit].map(x=>String(x).padStart(3,'0')).join('/')
            d.serials ??= {}
            d.serials[s.id] = serial
            d.coins -= s.price
            d.owned.push(s.id)
            mail(d,(s.prime ? "Prime" : "Legendák kincstára")+" · "+s.name+' · '+serial,now())
          } else if (s.slot === 'pieces' || !d.owned.includes(s.id)) fail(403)
          if (s.slot !== 'pieces') {
            d.specials ??= {}
            d.specials[s.slot] = b.op==='legendEquip' && b.enabled===false ? null : s.id
          }
          write(id,d)
        }
        const left = Object.fromEntries(limited.map(s=>[s.id,s.limit-sold.get(s.id).n]))
        return {left,omegaSold:d.omegaSold,coins:d.coins,owned:d.owned,serials:d.serials || {},specials:d.specials || {}}
      }
      if (b.op === 'specials' || b.op === 'equipSpecial' || b.op === 'purchaseSpecial') {
        if (b.op !== 'specials') {
          const s = collection.find(x => x.id === b.item && x.id !== 'omega')
          if (!s) fail(400)
          if (b.op === 'purchaseSpecial') {
            if (d.owned.includes(s.id) || b.price !== s.price || d.coins < s.price) fail()
            d.coins -= s.price
            d.owned.push(s.id)
            mail(d,'Új évi különlegességek · ' + s.name,now())
          }
          if (!d.owned.includes(s.id)) fail(403)
          d.specials ??= {}
          d.specials[s.slot] = b.op === 'equipSpecial' && b.enabled === false ? null : s.id
          write(id,d)
        }
        return {coins:d.coins, owned:d.owned, specials:d.specials || {}, omegaSold:d.omegaSold}
      }
      if (b.op === 'language') {
        if (!['hu','en','zh'].includes(b.language)) fail(400)
        d.language = b.language
        write(id,d)
        return { language: d.language }
      }
      if (b.op === 'treasury' || b.op === 'collect') {
        const reward = treasury(d)
        if (b.op === 'collect') {
          if (!reward.coins && !reward.chests) fail()
          d.coins += reward.coins
          d.chests = (d.chests || 0) + reward.chests
          d.bankedWins = d.bankedChests = 0
          if (reward.available) d.collectedWins = d.monthly
          mail(d, 'Kincsek · +' + reward.coins + ' érme · +' + reward.chests + ' láda', now())
          write(id,d)
        }
        const sold = treasures.filter(s => db.prepare('SELECT 1 FROM editions WHERE kind=?').get(s.id)).map(s=>s.id)
        return { ...treasury(d), balance:d.coins, monthly:d.monthly, sold, owned:d.owned,
          receipt:b.op === 'collect' ? reward : null }
      }
      if(b.op==='trial'){
        if(!admin)fail(403)
        return previewBox(d,JSON.parse(player(id).data),b.item,fail)
      }
      const stock = () =>
        editions.map((s) => ({
          id: s.id,
          left: s.limit - db.prepare('SELECT count(*) n FROM editions WHERE kind=?').get(s.id).n,
        }))
      if (['shop', 'buy'].includes(b.op)) {
        if (b.op === 'buy' && b.item === 'dragon') {
          if (!d.secretAccess) fail(403)
          if (d.dragon || b.price !== 250000 || d.coins < 250000) fail()
          d.coins -= 250000
          d.dragon = true
          mail(d, 'Sárkánykirály · Aktív profilkeret', now())
          write(id,d)
        }
        const publicSale = b.op === 'buy' && [omega, prism, ultra, ...treasures].find(s => s.id === b.item)
        if (!publicSale && !admin && !d.secretAccess) fail(403)
        if (b.op === 'buy' && b.item !== 'dragon') {
          const s = publicSale || editions.find((s) => s.id === b.item)
          if (!s || b.price !== s.price || d.coins < s.price || d.owned.includes(s.id)) fail()
          if (s === prism && (d.serials?.prism || d.prismSold)) fail()
          const serial = s === prism ? 2 : db.prepare('SELECT count(*) n FROM editions WHERE kind=?').get(s.id).n + 1
          if (serial > s.limit) fail()
          db.prepare('INSERT INTO editions VALUES(?,?,?)').run(s.id, serial, id)
          d.coins -= s.price
          d.owned.push(s.id)
          ;(d.serials ??= {})[s.id] = String(serial).padStart(3, '0') + '/' + String(s.limit).padStart(3, '0')
          mail(d, s.name + ' · ' + d.serials[s.id], now())
          write(id, d)
          if (publicSale) return {coins:d.coins, owned:d.owned,serials:d.serials}
        }
        return { omegaSold:d.omegaSold, dragon: !!d.dragon, ultraSold: d.ultraSold, stock: stock(), coins: d.coins, serials: d.serials || {}, owned: d.owned, cfg }
      }
      if (!admin) fail(403)
      const text = (v, max) => typeof v === 'string' && v.trim() && v.length <= max && !/[<>]/.test(v)
      let target = id,
        notice = 'Mentve',
        extra
      switch (b.op) {
        case 'config':
          return { cfg, victory: d.victoryText || '', opened: d.founderDay === d.questDate }
        case 'preview':
          return { allowed: true }
        case 'odds':
          if (
            !Array.isArray(b.values) ||
            b.values.length !== 4 ||
            !b.values.every((v) => Number.isInteger(v) && v >= 0 && v <= 100) ||
            b.values[0] + b.values[1] > 100
          )
            fail()
          cfg.odds = b.values
          break
        case 'tier':
          if (
            !text(b.name, 24) ||
            !/^#[0-9a-f]{6}$/i.test(b.color) ||
            cfg.tiers.length >= 30 ||
            cfg.tiers.some((t) => t.name === b.name)
          )
            fail()
          cfg.tiers.push({ name: b.name, color: b.color })
          break
        case 'label':
          if (
            !editions.some((s) => s.id === b.item) ||
            !Number.isInteger(b.index) ||
            b.index < -1 ||
            b.index >= cfg.tiers.length
          )
            fail()
          cfg.labels[b.item] = b.index
          break
        case 'victory':
          if (b.text !== '' && !text(b.text, 100)) fail()
          d.victoryText = b.text
          write(id, d)
          break
        case 'founder':
          if (d.founderDay === d.questDate) fail()
          d.founderDay = d.questDate
          const coins = randomInt(1, 21)
          d.coins += coins
          d.keys++
          extra = { coins, balance: d.coins, keys: d.keys }
          notice = 'Alapító láda · ' + coins + ' érme + 1 kincseskulcs'
          mail(d, notice, now())
          write(id, d)
          break
        case 'access':
        case 'letter':
        case 'backup':
        case 'restore':
        case 'history': {
          target = b.target
          if (typeof target !== 'string' || !player(target)) fail()
          const t = read(target)
          if (b.op === 'history')
            return {
              history: db
                .prepare('SELECT id,at,data FROM recovery WHERE player=? ORDER BY id DESC')
                .all(target)
                .map((r) => {
                  const a = JSON.parse(r.data)
                  return {
                    id: r.id,
                    at: r.at,
                    wins: a.wins || 0,
                    losses: a.losses || 0,
                    count: a.items.length + a.owned.length + a.frames.length,
                  }
                }),
            }
          if (b.op === 'access') {
            t.secretAccess = b.allow === true
            mail(
              t,
              t.secretAccess ? 'Meghívást kaptál a Titkos boltba!' : 'A titkos bolti meghívásod lejárt.',
              now(),
            )
          }
          if (b.op === 'letter') {
            if (!text(b.text, 360)) fail()
            mail(t, b.text.trim(), now())
            t.mail[0].official = true
            notice = 'Üzenet elküldve'
          }
          if (b.op === 'backup') backup(target, t)
          if (b.op === 'restore') {
            const row = db
              .prepare('SELECT data FROM recovery WHERE id=? AND player=?')
              .get(b.snapshot, target)
            if (!row) fail()
            backup(target, t)
            const { items, owned, frames, ...stats } = JSON.parse(row.data)
            for (const [k, list] of Object.entries({ items, owned, frames }))
              t[k] = [...new Set([...t[k], ...list])]
            const profile = JSON.parse(player(target).data)
            db.prepare('UPDATE players SET data=?,version=version+1 WHERE id=?').run(
              JSON.stringify({ ...profile, ...stats }),
              target,
            )
            mail(t, 'Profil helyreállítva. Frissítsd az oldalt!', now())
            notice = 'Helyreállítva'
          }
          write(target, t)
          break
        }
        default:
          fail()
      }
      if (['tier', 'label', 'odds'].includes(b.op))
        db.prepare('INSERT OR REPLACE INTO vaultConfig VALUES(1,?)').run(JSON.stringify(cfg))
      db.prepare('INSERT INTO actions(at,kind,player,label,detail) VALUES(?,?,?,?,?)').run(
        now(),
        b.op,
        target,
        JSON.parse(player(target).data).name || 'Játékos',
        notice,
      )
      return { notice, ...extra }
    })
  }
  return { request, settings, backup }
}
