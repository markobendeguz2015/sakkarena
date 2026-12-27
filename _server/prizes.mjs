import { christmasActive, winterActive, winterPacks, holidaySets, holidayItems } from '../src/holiday.js'
import { exoticSets } from '../src/piece-sets.js'
import { randomInt } from 'node:crypto'
import { catalog, hasItem } from '../src/catalog.js'
import { chestBundles, chests, achievements, road, levelPrize, merchant } from '../src/prizes.js'
import { Chess } from '../vendor/chess.js'
import { puzzles } from '../src/puzzles.js'

export function prepare(d) {
  const year = Number(d.questDate.slice(0, 4)) - (d.questDate.slice(5, 7) < '07' ? 1 : 0)
  if (d.pass?.year !== year) d.pass = { year, xp: 0, level: 0 }
  d.joinedOn ??= d.questDate
  d.earned ??= []
  d.claims ??= []
  // Preserve progress from the former mystic guarantee as a one-time credit.
  d.sinceExotic ??= d.sinceMystic || 0
  delete d.sinceMystic
  d.keys ??= 0
  delete d.apples
  delete d.protectNext
  d.playCount ??= 0
}
export function gameRewards(d, g, i, won, points) {
  const mate = won && g.match.game.isCheckmate()
  const moves = g.match?.history || []
  const side = i ? 'b' : 'w'
  const queenLost = moves.some((m) => {
    const pieces = m.after?.split(' ')[0] || ''
    return !pieces.includes(i ? 'q' : 'Q') && pieces.includes(i ? 'Q' : 'q')
  })
  if(won && moves.length) {
    const left=g.match.limit-g.match.times[side]
    const goals=[!moves.some(m=>m.color!==side && m.captured),points[1-i]-points[i]>=500,left>0 && left<1000]
    d.feats??=[]
    goals.forEach((ok,index)=>{if(ok&&!d.feats.includes(index))d.feats.push(index)})
  }
  d.playCount++
  d.unbeaten = won || !g.winner ? (d.unbeaten || 0) + 1 : 0
  d.pass.xp += won ? 30 : g.winner ? 5 : 15
  if (d.week.games === 15) d.pass.xp += 100
  if (won && d.week.wins === 10) d.pass.xp += 100
  const goals = [
    mate && moves.length && g.match.times.w + g.match.times.b <= 30000,
    won && points[1 - i] - points[i] >= 300,
    (d.mates || 0) + Number(mate) >= 50,
    d.unbeaten >= 10,
    mate && moves.at(-1)?.piece === 'p' && !moves.at(-1).promotion,
    won && queenLost,
    d.run >= 20,
  ]
  goals.forEach((ok, j) => {
    if (ok && !d.earned.includes(j)) d.earned.push(j)
  })
  if (mate && moves.at(-1)?.piece === 'n') d.knightSecret = true
  if (won && side === 'b' && moves.length <= 12 && mate) d.darkSecret = true
}

export function exoticDrop(d, winner) {
  if (winner !== 5) return
  const pool = exoticSets.filter((s) => !d.owned.includes(s.id))
  if (!pool.length) return
  const set = pool[randomInt(pool.length)]
  d.owned.push(set.id)
  return set
}
export function drawChest(d, key, random = randomInt, purchased = false) {
  const options = [0],
    pool = [1, 2, 3, 4, 5]
  while (options.length < 4) options.push(...pool.splice(random(pool.length), 1))
  let winner
  if ((d.sinceExotic || 0) >= 40) {
    winner = 5
  } else if (purchased && d.odds) {
    const [exotic,mythic]=d.odds
    const n=random(100)
    const rest=random(70)
    winner=n<exotic?5:n<exotic+mythic?4:rest<40?0:rest<58?1:rest<66?2:3
  } else if (purchased) {
    const ticket = random(100)
    winner = ticket < 10 ? 5 : ticket < 30 ? 4 : ticket < 70 ? 0 : ticket < 88 ? 1 : ticket < 96 ? 2 : 3
  } else if (d.odds ? random(100)<d.odds[2] : random(4) === 0 && options.includes(5)) {
    // Three of five non-wood chests appear. 3/5 × 1/4 = 15% overall.
    winner = 5
  } else {
    const weights = key ? [0, 0, 1, 1, 1, 0] : [55, 25, 12, 5, 2, 0]
    const choices = options.flatMap((i) => Array(weights[i]).fill(i))
    winner = choices[random(choices.length)]
  }
  if (!options.includes(winner)) options[1 + random(3)] = winner
  d.sinceExotic = winner === 5 ? 0 : (d.sinceExotic || 0) + 1
  return { options, winner }
}
export function roll(d, player, key, purchased, forced) {
  const { options, winner } =
    forced === undefined
      ? drawChest(d, key, randomInt, purchased)
      : { options: [0, 1, 2, forced], winner: forced }
  const [name, , min, max, tier] = chests[winner]
  const coins = randomInt(1, 21)
  const week = Math.floor((Date.parse(d.questDate) / 86400000 + 3) / 7)
  if (d.chestWeek?.week !== week) d.chestWeek = { week, count: 0 }
  const eligible = purchased ? winner >= 4 : d.chestWeek.count < 5
  let item, set
  if (eligible && tier) {
    const [low, high] = [
      [500, 1000],
      [1000, 2000],
      [2000, 5000],
      [5000, Infinity],
    ][winner - 2]
    const available = Object.keys(catalog).filter(
      (k) =>
        !catalog[k].chestOnly && catalog[k].price > low && catalog[k].price <= high && !hasItem(k, player, d),
    )
    if (available.length) {
      item = available[randomInt(available.length)]
      d.items.push(item)
    }
  }
  if (eligible) set = exoticDrop(d, winner)
  if (!purchased && (item || set)) d.chestWeek.count++
  d.coins += coins
  return {
    coins, item, set: set?.id,
    options,
    winner,
    notice:
      name +
      ' · ' +
      [coins && coins + ' Arénaérme', item && catalog[item].name, set && set.name + ' bábukészlet']
        .filter(Boolean)
        .join(' + '),
  }
}

export function christmasRoll(d, random = randomInt) {
  const coins = random(1, 21)
  const pool = [
    ...holidayItems.filter((id) => !d.items.includes(id)),
    ...holidaySets.filter((s) => !d.owned.includes(s.id)).map((s) => s.id),
  ]
  let item
  if (random(100) < (d.odds?.[3] ?? 20) && pool.length) {
    item = pool[random(pool.length)]
    ;(holidayItems.includes(item) ? d.items : d.owned).push(item)
  }
  d.coins += coins
  const set = holidaySets.find((s) => s.id === item)
  return {
    winner: 6,
    options: [0, 1, 4, 6],
    coins, item, set: set?.id,
    notice:
      'Karácsonyi láda · ' + coins + ' Arénaérme' + (item ? ' + ' + (set?.name || catalog[item].name) : ''),
  }
}
export function prizeAction(d, b, player, fail) {
  if (!christmasActive(d.questDate) && (b.action === 'christmas' || (b.action === 'winterBuy' && String(b.pack) === 'christmas'))) fail()
  if (b.action === 'winterBuy') {
    const pack = Object.hasOwn(winterPacks, b.pack) && winterPacks[b.pack]
    if (!winterActive || !pack || b.price !== pack.price || d.coins < pack.price) fail()
    d.coins -= pack.price
    d[pack.inventory] = (d[pack.inventory] || 0) + pack.count
    return { notice: pack.name + ' · Megvásárolva' }
  }
  if (b.count !== undefined && ![1, 5, 100, 1000].includes(b.count)) fail()
  if (b.count > 1) {
    const inventories = {
      open: 'chests',
      purchased: 'purchasedChests',
      key: 'keys',
      exotic: 'exoticChests',
      mythic: 'mythicChests',
      christmas: 'christmasChests',
    }
    const inventory = Object.hasOwn(inventories, b.action) && inventories[b.action]
    if (!inventory || !(d[inventory] >= b.count)) fail()
    const results = Array.from({ length: b.count }, () => prizeAction(d, { ...b, count: 1 }, player, fail))
    if (b.count >= 100) {
      const coins = results.reduce((sum, r) => sum + r.coins, 0)
      const prizes = results.flatMap(r => [catalog[r.item]?.name, [...exoticSets, ...holidaySets].find(s => s.id === r.set)?.name]).filter(Boolean)
      return { results, notice: [b.count + ' láda · ' + coins + ' Arénaérme', ...prizes].join(' · ') }
    }
    return { results, notice: results.map((r) => r.notice).join(' · ') }
  }
  if (['exotic', 'mythic', 'christmas'].includes(b.action)) {
    const pack = winterPacks[b.action]
    if (!(d[pack.inventory] > 0)) fail()
    d[pack.inventory]--
    return b.action === 'christmas' ? christmasRoll(d) : roll(d, player, false, true, pack.winner)
  }
  const today = d.questDate
  switch (b.action) {
    case 'bundle': {
      const price = chestBundles.get(b.quantity)
      if (!price || b.price !== price || d.coins < price) fail()
      d.coins -= price
      d.purchasedChests = (d.purchasedChests || 0) + b.quantity
      return { notice: 'Vásárlás · +' + b.quantity + ' láda · −' + price + ' érme' }
    }
    case 'purchased':
      if (!(d.purchasedChests > 0)) fail()
      d.purchasedChests--
      return roll(d, player, false, true)
    case 'daily':
    case 'open':
    case 'key':
      if (b.action === 'daily') {
        if (d.dailyOpened === today) fail()
        d.dailyOpened = today
      } else if (b.action === 'key') {
        if (!d.keys) fail()
        d.keys--
      } else {
        if (!d.chests) fail()
        d.chests--
      }
      return roll(d, player, b.action === 'key')
    case 'puzzle': {
      const day = Math.floor(Date.parse(today) / 86400000)
      if (d.puzzle === today || !Number.isInteger(b.day) || Math.abs(b.day - day) > 1) fail()
      const game = new Chess(puzzles[b.day % puzzles.length])
      if (!game.moves({ verbose: true }).some((m) => m.lan === b.move && m.san.endsWith('#'))) fail()
      d.puzzle = today
      d.pass.xp += 20
      d.chests = (d.chests || 0) + 1
      return { notice: '+20 XP · +1 kincsesláda' }
    }
    case 'pass': {
      const n = d.pass.level + 1
      if (n > 50 || d.pass.xp < n * 100 || b.level !== n) fail()
      d.pass.level = n
      if (n === 50) {
        if (!d.owned.includes('zenith')) d.owned.push('zenith')
        else d.keys += 5
      } else if (n % 10 === 0) d.keys += 2
      else if (n % 5 === 0) d.keys++
      else if (n % 3 === 0) d.chests = (d.chests || 0) + 1
      else d.coins += 25
      return { notice: n + '. szint · ' + levelPrize(n) }
    }
    case 'card': {
      if (d.card === today || ![0, 1, 2].includes(b.choice)) fail()
      d.card = today
      const reward = (randomInt(5) + b.choice) % 5
      if (reward === 0) {
        d.keys++
        return { notice: '+1 kincseskulcs' }
      }
      if (reward === 1) {
        d.keys++
        return { notice: '+1 kincseskulcs' }
      }
      d.coins += reward * 10
      return { notice: '+' + reward * 10 + ' érme' }
    }
    case 'bonus': {
      if (d.claims.includes(b.key)) fail()
      let amount = 0
      for (const i of d.earned) if (b.key === 'achievement' + i) amount = achievements[i][2]
      for (const n of road) if (b.key === 'road' + n && d.playCount >= n) amount = n * 2
      if (b.key === 'knightSecret' && d.knightSecret) amount = 100
      if (b.key === 'darkSecret' && d.darkSecret) amount = 150
      if (b.key === 'year' + today && d.joinedOn !== today && d.joinedOn.slice(5) === today.slice(5))
        amount = 500
      if (!amount) fail()
      d.claims.push(b.key)
      d.coins += amount
      return { notice: '+' + amount + ' érme' }
    }
    case 'merchant': {
      const id = merchant(today)
      if (!id || b.item !== id || hasItem(id, player, d)) fail()
      const price = Math.ceil(catalog[id].price / 2)
      if (d.coins < price || b.price !== price) fail()
      d.coins -= price
      d.items.push(id)
      return { notice: 'Megszerezted · ' + catalog[id].name }
    }
    default:
      fail()
  }
}
