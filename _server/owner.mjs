import { scryptSync, timingSafeEqual } from 'node:crypto'
import { copiedSet, gifts, pieceSets, arenaSet, founderSet } from '../src/piece-sets.js'
import { weeklySet } from '../src/lots.js'

export function verifyPin(verifier, pin) {
  if (typeof pin !== 'string' || pin.length > 64 || !/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(verifier)) return false
  const [salt, hash] = verifier.split(':')
  return timingSafeEqual(scryptSync(pin,salt,32), Buffer.from(hash,'hex'))
}

const ids = new Set([...pieceSets,...gifts].map(s=>s.id).concat('prism'))
export function liveEconomy(db, owner) {
  const people = []
  let total = 0
  for (const row of db.prepare(`SELECT p.address, json_extract(p.data,'$.name') AS name,
    json_extract(p.data,'$.wins') AS wins, json_extract(c.data,'$.coins') AS coins,
    json_extract(c.data,'$.owned') AS owned, json_extract(c.data,'$.legacy') AS legacy FROM players p LEFT JOIN cosmetics c ON c.player=p.id`).iterate()) {
    const sets = new Set(pieceSets.filter(s=>s.wins <= (row.wins || 0)).map(s=>s.id))
    for (const id of JSON.parse(row.owned || '[]')) if (ids.has(id) || copiedSet(id) || weeklySet(id)) sets.add(id)
    if (owner && row.address === owner) {
      sets.add(arenaSet.id).add(founderSet.id).add('prism').add('evolving')
      for (const month of JSON.parse(row.legacy || '[]')) sets.add('royal'+month)
    }
    total += row.coins || 0
    people.push({name: row.name || 'Játékos', coins:row.coins || 0, sets:sets.size})
  }
  const top = key => people.sort((a,b)=>b[key]-a[key]).slice(0,5)
  return {total, rich:top('coins'), collectors:top('sets'), players:people.length}
}
