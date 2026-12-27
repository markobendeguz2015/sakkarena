import { randomInt } from 'node:crypto'
import { catalog, hasItem } from '../src/catalog.js'
import { available, costs, pyramid, annual, specialBoxes, relics, trials, feats } from '../src/mosaic.js'
import { christmasRoll, roll } from './prizes.mjs'

function special(d, key) {
  const coins = randomInt(1, 21)
  d.coins += coins
  const pool = relics.filter((s) => !d.owned.includes(s.id))
  const set = pool.length ? pool[randomInt(pool.length)] : null
  if (set) d.owned.push(set.id)
  else d.keys++
  return {
    winner: 5,
    label: specialBoxes[key],
    coins,
    set: set?.id,
    notice: coins + ' érme + ' + (set ? set.name + ' · ' + set.rarity : '1 kincseskulcs'),
  }
}

export function previewBox(data, player, n, fail) {
  if (!Number.isInteger(n) || !trials[n]) fail()
  const d = structuredClone(data)
  let result
  if (n < 6) result = roll(d, player, false, false, n)
  else if (n === 6) result = christmasRoll(d)
  else if (n <= 10) result = roll(d, player, n === 10, n === 9)
  else if (n === 11) {
    const coins = randomInt(1, 21)
    result = { winner: 5, coins, founder: true, notice: coins + ' érme + 1 kincseskulcs' }
  } else result = special(d, Object.keys(specialBoxes)[n - 12])
  return { ...result, label: trials[n], notice: 'Próba · ' + result.notice }
}

export function mosaic(d, b, player, fail) {
  const { kind, item } = b
  const spend = (k) => {
    if (available(d, k) < costs[k]) fail()
    d.spent ??= {}
    d.spent[k] = (d.spent[k] || 0) + costs[k]
  }
  if (kind === 'date') {
    if (d.birthday || typeof item !== 'string' || !/^\d\d-\d\d$/.test(item)) fail()
    const date = new Date('2000-' + item)
    if (!Number.isFinite(+date) || date.toISOString().slice(5, 10) !== item) fail()
    d.birthday = item
    return { notice: 'Születésnap mentve.' }
  }
  if (typeof kind === 'string' && Object.hasOwn(specialBoxes, kind)) {
    if (['birthday', 'anniversary'].includes(kind)) {
      if (!annual(d, kind)) fail()
      d[kind + 'Year'] = d.questDate.slice(0, 4)
    } else spend(kind)
    return special(d, kind)
  }
  if (kind === 'pyramid') {
    const index = d.pyramid || 0
    if (!pyramid[index] || d.playCount < pyramid[index] || index !== item) fail()
    d.pyramid = index + 1
    const amount = [25, 50, 100, 200, 500][index]
    d.coins += amount
    return { notice: 'Szerencsepiramis · +' + amount + ' érme' }
  }
  if (kind === 'feat') {
    if (
      !Number.isInteger(item) ||
      !feats[item] ||
      !d.feats?.includes(item) ||
      d.claims.includes('feat' + item)
    )
      fail()
    d.claims.push('feat' + item)
    d.coins += feats[item][2]
    return { notice: feats[item][0] + ' · +' + feats[item][2] + ' érme' }
  }
  if (kind === 'forge') {
    const set = relics.find((s) => s.id === item)
    if (!set || d.owned.includes(item)) fail()
    spend(kind)
    d.owned.push(item)
    return { notice: set.name + ' · Elkészült a készlet!' }
  }
  const eligible = (id) => Object.hasOwn(catalog, id) && !catalog[id].chestOnly && !hasItem(id, player, d)
  if (kind === 'draw') {
    d.offer = d.offer?.filter(eligible)
    if (d.offer?.length || available(d, 'choice') < costs.choice) fail()
    const pool = Object.keys(catalog).filter(eligible)
    if (!pool.length) fail()
    d.offer = []
    while (pool.length && d.offer.length < 3) d.offer.push(pool.splice(randomInt(pool.length), 1)[0])
    return { notice: 'Válassz egy tárgyat!' }
  }
  if (!['choice', 'ticket'].includes(kind) || typeof item !== 'string' || !eligible(item)) fail()
  if (kind === 'choice' && !d.offer?.includes(item)) fail()
  spend(kind)
  if (kind === 'choice') delete d.offer
  d.items.push(item)
  return { notice: catalog[item].name + ' · Megszerezted!' }
}
