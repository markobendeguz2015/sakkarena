import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { club } from '../_server/club.mjs'
import { createCommunity } from '../_server/community.mjs'
import { Match } from '../src/game.js'
import { merchant } from '../src/prizes.js'
import { puzzles } from '../src/puzzles.js'
import { Chess } from '../vendor/chess.js'
import { catalog } from '../src/catalog.js'
function setup(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(
    "CREATE TABLE players(id TEXT PRIMARY KEY,data TEXT,address TEXT);INSERT INTO players VALUES('a','{}','owner'),('b','{}','user');CREATE TABLE sessions(player,digest,expires)",
  )
  createCommunity(db)
  let now = Date.parse('2026-03-29T21:59Z')
  const c = club(db, () => now, Error, 'owner')
  const request = (body = {}, id = 'a') => c.request('/hub', body, id)
  const patch = (d) =>
    db
      .prepare('UPDATE cosmetics SET data=? WHERE player=?')
      .run(JSON.stringify({ ...c.visit('a'), ...d }), 'a')
  return { c, request, patch, setDate: value => { now = Date.parse(value) }, monday: () => (now += 120000) }
}
test('daily and earned chests reveal wood plus three distinct types, with one server payout', (t) => {
  const { request, patch, monday } = setup(t)
  patch({ chests: 1 })
  for (const action of ['daily', 'open']) {
    const { reveal } = request({ action, winner: 5 })
    assert.equal(reveal.options[0], 0)
    assert.equal(new Set(reveal.options).size, 4)
    assert.ok(reveal.options.includes(reveal.winner))
    assert.throws(() => request({ action }))
  }
  monday()
  assert.equal(request({ action: 'daily' }).rewards.dailyOpened, '2026-03-30')
})
test('real mate, daily tasks, pass and achievements are credited once', (t) => {
  const { c, request, patch } = setup(t)
  const seats = ['b', 'a'].map((id) => ({ player: { identity: { id, registered: true } } }))
  const match = new Match()
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) match.play(move)
  c.review({ seats, match, winner: seats[1], durations: [[], []], points: [700, 350] })
  const d = request().rewards
  assert.equal(d.chests, 2)
  assert.equal(d.pass.xp, 30)
  assert.deepEqual(d.earned, [0, 1])
  assert.equal(request({ action: 'bonus', key: 'achievement0' }).rewards.coins, d.coins + 100)
  assert.throws(() => request({ action: 'bonus', key: 'achievement0' }))
  assert.throws(() => request({ action: 'pass', level: 1 }))
  patch({ pass: { ...d.pass, xp: 5000, level: 49 } })
  assert.ok(request({ action: 'pass', level: 50 }).rewards.owned.includes('zenith'))
  assert.throws(() => request({ action: 'pass', level: 50 }))
})
test('puzzle validates the move and merchant only sells Monday at the exact price', (t) => {
  const { request, monday, patch } = setup(t)
  const day = Date.parse('2026-03-29') / 86400000
  const move = new Chess(puzzles[day % puzzles.length])
    .moves({ verbose: true })
    .find((m) => m.san.endsWith('#')).lan
  assert.throws(() => request({ action: 'puzzle', day, move: 'bad' }))
  assert.equal(request({ action: 'puzzle', day, move }).rewards.pass.xp, 20)
  assert.throws(() => request({ action: 'puzzle', day, move }))
  patch({ coins: 5000 })
  const item = merchant('2026-03-30'),
    price = Math.ceil(catalog[item].price / 2)
  const deal = { action: 'merchant', item, price }
  assert.throws(() => request(deal))
  monday()
  assert.throws(() => request({ ...deal, price: 0 }))
  assert.ok(request(deal).rewards.items.includes(item))
  assert.throws(() => request(deal))
})
test('designer requires owner, validates colors, hides drafts and sells published work once', (t) => {
  const { c } = setup(t)
  const call = (b, owner = false) => c.request('/design', b, owner ? 'a' : 'b', owner)
  const draft = {
    name: 'Teszt',
    price: 2,
    kind: 'board',
    tier: 2,
    light: '#ffee55',
    dark: '#334455',
    paths: [],
  }
  assert.throws(() => call({ action: 'save', draft }))
  assert.throws(() => call({ action: 'save', draft: { ...draft, dark: 'invalid' } }, true))
  const id = call({ action: 'save', draft }, true).designs[0].id
  assert.equal(call({}).designs.length, 0)
  assert.throws(() => call({ action: 'publish', id }))
  call({ action: 'publish', id }, true)
  assert.throws(() => call({ action: 'buy', id, price: 0 }))
  call({ action: 'buy', id, price: 2 })
  assert.equal(c.read('b').coins, 3)
  assert.throws(() => call({ action: 'buy', id, price: 2 }))
})
test('a loss resets the streak even for a legacy apple owner', async () => {
  const { finish } = await import('../_server/hub.mjs')
  const d = { questDate: '2026-03-30', run: 3, apples: 1, protectNext: true }
  finish(d, false, 1)
  assert.equal(d.run, 0)
  assert.equal(d.chests, undefined)
  finish(d, false, 2)
  assert.equal(d.run, 0)
})

import { dailyTasks } from '../src/daily.js'
import { exoticDrop, drawChest } from '../_server/prizes.mjs'
import { copyBases, exoticSets, chosenSet, giftableSets } from '../src/piece-sets.js'
import { access } from 'node:fs/promises'
test('daily challenges rotate at Budapest midnight and replay legal computer moves only once', (t) => {
  const { c, request, monday } = setup(t)
  const submit = (moves, side = 'b', date = '2026-03-29') =>
    c.request('/computerProgress', { moves, side, date }, 'a')
  const moves = ['f2f3', 'e7e5', 'g2g4', 'd8h4']
  assert.throws(() => submit(['a1a8']))
  assert.equal(submit(moves).count, 2)
  assert.equal(submit(moves).count, 0)
  assert.equal(submit(moves.slice(0, 2)).count, 0)
  assert.equal(request().rewards.chests, 2)
  const first = dailyTasks('2026-03-29')
  assert.equal(first.length, 12)
  monday()
  assert.throws(() => submit(moves))
  const next = dailyTasks('2026-03-30')
  assert.equal(next.length, 12)
  assert.ok(next.every(([name], i) => name !== first[i][0]))
  assert.equal(submit(['e2e4'], 'w', '2026-03-30').progress.date, '2026-03-30')
  assert.equal(request().rewards.chests, 2)
})
test('only exotic rolls unlock four distinct exclusive sets with playable artwork', async () => {
  const data = { owned: [] }
  for (let i = 0; i < 5; i++) assert.equal(exoticDrop(data, i), undefined)
  for (const set of exoticSets) {
    assert.equal(giftableSets.includes(set), false)
    assert.equal(chosenSet(set.id, 10000, true, []), undefined)
    assert.equal(catalog[set.id], undefined)
    await access(new URL('../assets/sets/' + set.id + '.webp', import.meta.url))
  }
  for (let i = 0; i < 4; i++) {
    const set = exoticDrop(data, 5)
    assert.equal(chosenSet(set.id, 0, false, data.owned), set)
  }
  assert.equal(new Set(data.owned).size, 4)
  assert.equal(exoticDrop(data, 5), undefined)
})

test('exactly 15 percent of non-guaranteed draws are exotic for normal and keyed chests', () => {
  for (const key of [false, true]) {
    let exotic = 0
    for (let a = 0; a < 5; a++)
      for (let b = 0; b < 4; b++)
        for (let c = 0; c < 3; c++)
          for (let coin = 0; coin < 4; coin++) {
            const steps = [a, b, c, coin, 0]
            const { options, winner } = drawChest({}, key, () => steps.shift())
            assert.ok(options.includes(winner))
            if (key) assert.ok(winner >= 2)
            if (winner === 5) exotic++
          }
    assert.equal(exotic / (5 * 4 * 3 * 4), 0.15)
  }
})
test('40 misses guarantee exotic on the next opening, then restart', (t) => {
  const d = {}
  for (let i = 1; i <= 40; i++) {
    assert.equal(drawChest(d, false, () => 0).winner, 0)
    assert.equal(d.sinceExotic, i)
  }
  const forced = drawChest(d, true, () => 0)
  assert.equal(forced.winner, 5)
  assert.ok(forced.options.includes(5))
  assert.equal(d.sinceExotic, 0)
  const { patch, request, monday } = setup(t)
  patch({ sinceExotic: 40, chests: 1 })
  monday()
  assert.equal(request({ action: 'open' }).reveal.winner, 5)
  assert.equal(request().rewards.sinceExotic, 0)
  const rng = [3, 0, 0, 0, 0]
  d.sinceExotic = 15
  assert.equal(drawChest(d, true, () => rng.shift()).winner, 4)
  assert.equal(d.sinceExotic, 16)
})
test('paid chests have exact 10% exotic and 20% mystic chances and share the guarantee', () => {
  const counts = Array(6).fill(0)
  for (let n = 0; n < 100; n++) {
    const seq = [0, 0, 0, n, 0]
    const { winner, options } = drawChest({}, false, () => seq.shift(), true)
    assert.ok(options.includes(winner))
    assert.equal(new Set(options).size, 4)
    counts[winner]++
  }
  assert.equal(counts[5], 10)
  assert.equal(counts[4], 20)
  assert.equal(drawChest({ sinceExotic: 40 }, false, () => 0, true).winner, 5)
})
test('bundles use server prices and independent inventory', (t) => {
  const { patch, request } = setup(t)
  const buy = (quantity, price) => request({ action: 'bundle', quantity, price }).rewards
  assert.throws(() => buy(1, 10))
  patch({ coins: 30000, chests: 1 })
  assert.throws(() => buy(3, 30))
  assert.throws(() => buy(200, 10))
  let coins = 30000,
    total = 0
  for (const [quantity, price] of [
    [1, 10],
    [5, 50],
    [8, 80],
    [10, 100],
    [50, 1500],
    [100, 3500],
    [200, 16900],
  ]) {
    const d = buy(quantity, price)
    assert.equal(d.coins, (coins -= price))
    assert.equal(d.purchasedChests, (total += quantity))
    assert.equal(d.chests, 1)
  }
  assert.equal(request({ action: 'open' }).rewards.purchasedChests, total)
  assert.throws(() => request({ action: 'open' }))
  assert.equal(request({ action: 'purchased' }).rewards.purchasedChests, total - 1)
})

import { christmasRoll } from '../_server/prizes.mjs'
import { winterPacks, holidaySets, holidayItems, holidayComplete } from '../src/holiday.js'
import { cost } from '../src/catalog.js'
test('winter packages debit exact prices and preserve separate fixed-tier inventories', (t) => {
  const { patch, request, c } = setup(t)
  patch({ coins: 30000 })
  for (const [pack, item] of Object.entries(winterPacks)) {
    assert.throws(() => request({ action: 'winterBuy', pack, price: 1 }))
    const before = request().rewards.coins
    const d = request({ action: 'winterBuy', pack, price: item.price }).rewards
    assert.equal(d.coins, before - item.price)
    assert.equal(d[item.inventory], item.count)
    const opened = request({ action: pack })
    assert.equal(opened.reveal.winner, item.winner)
    assert.ok(opened.rewards.coins - d.coins <= 20)
    assert.equal(opened.rewards[item.inventory], item.count - 1)
  }
  assert.throws(() => c.request('/buy', { item: 'lapland' }, 'a'))
  assert.throws(() => request({ action: 'winterBuy', pack: '__proto__', price: 0 }))
})
test('five openings debit once each, cap all coin prizes, and reject partial batches', (t) => {
  const { patch, request } = setup(t)
  for (const [action, key] of [
    ['open', 'chests'],
    ['purchased', 'purchasedChests'],
    ['key', 'keys'],
    ['exotic', 'exoticChests'],
    ['mythic', 'mythicChests'],
    ['christmas', 'christmasChests'],
  ]) {
    patch({ [key]: 4, coins: 0 })
    assert.throws(() => request({ action, count: 5 }))
    assert.equal(request().rewards[key], 4)
    assert.equal(request().rewards.coins, 0)
    patch({ [key]: 5, coins: 0 })
    const result = request({ action, count: 5 })
    assert.equal(result.reveal.results.length, 5)
    assert.equal(result.rewards[key], 0)
    assert.ok(result.rewards.coins >= 5 && result.rewards.coins <= 100)
    for (const r of result.reveal.results) assert.ok(Number(r.notice.match(/(\d+) Arénaérme/)[1]) <= 20)
    assert.throws(() => request({ action, count: 5 }))
  }
  assert.throws(() => request({ action: 'daily', count: 5 }))
  assert.throws(() => request({ action: 'open', count: 500 }))
})
test('Christmas rolls have exactly 20% item chance, no duplicates, and unlock a 40% discount', () => {
  let awarded = 0
  for (let n = 0; n < 100; n++) {
    const d = { coins: 0, items: [], owned: [] }
    let calls = 0
    christmasRoll(d, () => (++calls === 1 ? 20 : calls === 2 ? n : 0))
    assert.equal(d.coins, 20)
    if (d.items.length + d.owned.length) awarded++
  }
  assert.equal(awarded, 20)
  const d = { coins: 0, items: [], owned: [] }
  for (let n = 0; n < 6; n++) christmasRoll(d, (a, b) => (b ? 20 : 0))
  assert.ok(holidayComplete(d))
  assert.equal(d.items.length + d.owned.length, 6)
  assert.equal(cost('crystal', null, d), 4620)
  assert.equal(cost('dragon', null, d), 2160)
  assert.equal(cost('bamboo', null, d), 300)
  assert.equal(cost('crystal', { item: 'all', percent: 50 }, d), 3850)
  christmasRoll(d, (a, b) => (b ? 20 : 0))
  assert.equal(d.items.length + d.owned.length, 6)
})
test('computer results advance weekly, monthly, streaks and pass once across repeated submissions', (t) => {
  const { c, request } = setup(t)
  const match = new Match()
  match.options.side = 'b'
  match.options.level = 3
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) match.play(move)
  const body = { ...JSON.parse(match.serialize()), completed: true, date: '2026-03-29', side: 'b' }
  c.request('/computerProgress', body, 'a')
  const d = request().rewards
  assert.equal(d.week.games, 1)
  assert.equal(d.week.wins, 1)
  assert.equal(d.monthly, 1)
  assert.equal(d.run, 1)
  assert.equal(d.pass.xp, 50)
  assert.equal(d.mates, 1)
  assert.ok(d.darkSecret)
  assert.ok(d.earned.includes(1))
  c.request('/computerProgress', body, 'a')
  const again = request().rewards
  assert.equal(again.week.games, 1)
  assert.equal(again.coins, d.coins)
  assert.equal(again.pass.xp, 50)
  assert.throws(() => c.request('/computerProgress', { ...body, moves: ['e2e4', 'e7e5'] }, 'a'))
})
test('holiday sets are selectable only after acquisition and have render assets', async () => {
  for (const s of holidaySets) {
    assert.equal(chosenSet(s.id, 10000, false, []), undefined)
    assert.equal(chosenSet(s.id, 0, false, [s.id]), s)
    await access(new URL('../assets/sets/' + s.id + '.webp', import.meta.url))
  }
  await access(new URL('../assets/backgrounds/lapland.webp', import.meta.url))
})

for (const size of [100, 1000]) test(size + ' chests require a full stack and credit all rolls exactly once', t => {
  const { patch, request } = setup(t)
  const open = () => request({ action: 'purchased', count: size })
  patch({ purchasedChests: size - 1, chests: 1, coins: 0 })
  assert.throws(open)
  assert.equal(request().rewards.purchasedChests, size - 1)
  patch({ purchasedChests: size + 1, sinceExotic: 40 })
  const { rewards, reveal } = open()
  assert.equal(reveal.results.length, size)
  assert.equal(reveal.results[0].winner, 5)
  assert.equal(rewards.purchasedChests, 1)
  assert.equal(rewards.chests, 1)
  assert.equal(rewards.coins, reveal.results.reduce((sum, r) => sum + r.coins, 0))
  assert.throws(open)
})

test('all admin trial boxes leave inventory and guarantees intact',t=>{
  const {c}=setup(t)
  const before=c.visit('a')
  for(let item=0;item<17;item++){
    assert.throws(()=>c.request('/vault',{op:'trial',item},'b',false))
    assert.ok(c.request('/vault',{op:'trial',item},'a',true).notice.startsWith('Próba'))
  }
  assert.deepEqual(c.read('a'),before)
})
test('mosaic prizes consume independent balances once',t=>{
  const {request,patch}=setup(t)
  const get=(kind,item)=>request({action:'mosaic',kind,item}).rewards
  request()
  patch({playCount:30})
  assert.ok(get('forge','mosaic1').owned.includes('mosaic1'))
  assert.throws(()=>get('forge','mosaic2'))
  assert.equal(get('egg').owned.length,2)
  assert.equal(get('stars').owned.length,3)
  assert.equal(get('secret').owned.length,4)
  const item = Object.keys(catalog).find(id => !catalog[id].chestOnly)
  patch({offer:[item]})
  for (const kind of ['draw','choice','ticket']) assert.throws(() => get(kind,item))
  assert.throws(()=>get('date','02-31'))
  get('date','03-29')
  assert.equal(get('birthday').birthdayYear,'2026')
  assert.throws(()=>get('birthday'))
  assert.throws(()=>get('anniversary'))
  assert.equal(get('pyramid',0).pyramid,1)
  assert.throws(()=>get('pyramid',0))
})

test('Academy feats check lost pieces, 500 point gap and remaining clock',t=>{
  const {c,request}=setup(t)
  const seats=['b','a'].map(id=>({player:{identity:{id,registered:true}}}))
  const match=new Match()
  match.options.minutes=1
  for(const move of ['f3','e5','g4','Qh4#'])match.play(move)
  match.times.b=59001
  c.review({seats,match,winner:seats[1],durations:[[],[]],points:[850,350]})
  const d=request().rewards
  assert.deepEqual(d.feats,[0,1,2])
  assert.equal(request({action:'mosaic',kind:'feat',item:1}).rewards.coins,d.coins+500)
  assert.throws(()=>request({action:'mosaic',kind:'feat',item:1}))
  assert.throws(()=>request({action:'mosaic',kind:'feat',item:0},'b'))
})

test('FinalBoss first mate gives its chest bonus only once per account', t => {
  const { c, request } = setup(t)
  const match = new Match()
  match.bossId = 2
  match.options.level = 3
  match.options.minutes = 0
  for (const move of ['e4','e5','Bc4','Nc6','Qh5','Nf6','Qxf7#']) match.play(move)
  const body = { ...JSON.parse(match.serialize()), completed:true, date:'2026-03-29', side:'w' }
  assert.throws(() => c.request('/computerProgress', {...body,bossId:1},'a'))
  c.request('/computerProgress',body,'a')
  const first = request().rewards
  assert.deepEqual(first.bossWins,[2])
  assert.ok(first.chests >= 3)
  c.request('/computerProgress',{...body,id:crypto.randomUUID()},'a')
  assert.equal(request().rewards.chests,first.chests)
})

test('treasury opens in Budapest on the last day, preserves later wins and prevents double claims', t => {
  const {c,patch,setDate} = setup(t)
  patch({monthly:9})
  const vault = op => c.request('/vault',{op},'a')
  assert.throws(()=>vault('collect'))
  setDate('2026-03-30T22:00:00Z')
  const first=vault('collect')
  assert.equal(first.receipt.coins,90)
  assert.equal(first.receipt.chests,1)
  assert.throws(()=>vault('collect'))
  patch({monthly:10})
  setDate('2026-05-01T10:00:00Z')
  const next=vault('collect')
  assert.equal(next.receipt.coins,10)
  assert.equal(next.receipt.chests,1)
  assert.equal(next.monthly,0)
  assert.throws(()=>vault('collect'))
})

test('each treasure has one serial globally and language is private to the account', async t => {
  const {c,patch}=setup(t)
  const {treasures}=await import('../src/treasures.js')
  patch({coins:1000000})
  const vault=(op,b={},id='a')=>c.request('/vault',{op,...b},id)
  for(const s of treasures){
    const order={item:s.id,price:s.price}
    assert.throws(()=>vault('buy',{...order,price:1}))
    assert.equal(vault('buy',order).serials[s.id],'001/001')
    assert.throws(()=>vault('buy',order))
  }
  assert.equal(vault('treasury',{},'b').sold.length,6)
  vault('language',{language:'zh'})
  assert.equal(c.visit('a').language,'zh')
  assert.equal(c.visit('b').language,undefined)
  assert.throws(()=>vault('language',{language:'xx'}))
})

test('admin variants preserve the original edition and require ownership', t => {
  const { c } = setup(t)
  const b = {op:'copySet', id:'b', item:'cp140-ultra'}
  assert.throws(() => c.request('/admin', b, 'b', false))
  assert.throws(() => c.request('/admin', {...b,item:'ultra'}, 'a', true))
  c.request('/admin', b, 'a', true)
  assert.throws(() => c.request('/admin', b, 'a', true))
  const owned = c.visit('b').owned
  assert.deepEqual(owned, [b.item])
  assert.equal(chosenSet(b.item,0), undefined)
  assert.equal(chosenSet('ultra',0,false,owned), undefined)
  for(const s of copyBases) {
    const id = 'cp140-' + s.id
    const copy = chosenSet(id,0,false,[id])
    assert.equal(copy.model,s.id)
    assert.equal(copy.limit,undefined)
  }
})
test('personal challenges count online and computer results once and expire', t => {
  const { c, setDate } = setup(t)
  const b = {op:'personal', id:'a', metric:'games', goal:2, amount:5000, days:1}
  const admin = body => c.request('/admin',body,'a',true)
  assert.throws(() => c.request('/admin',b,'b',false))
  assert.throws(() => admin({...b,amount:-1}))
  admin(b)
  assert.throws(() => admin(b))
  const seats = ['a','b'].map(id => ({player:{identity:{id,registered:true}}}))
  const match = new Match()
  match.options.side = 'b'
  for (const move of ['f3','e5','g4','Qh4#']) match.play(move)
  const review = () => c.review({seats,match,winner:seats[1],durations:[[],[]],points:[700,350]})
  review()
  assert.equal(c.visit('a').personal.count,1)
  const body = {...JSON.parse(match.serialize()),completed:true,date:'2026-03-29',side:'b'}
  c.request('/computerProgress',body,'a')
  c.request('/computerProgress',body,'a')
  review()
  const d = c.visit('a')
  assert.equal(d.personal.count,2)
  assert.ok(d.coins >= 5000 && d.coins < 10000)
  admin({...b,metric:'wins'})
  review()
  assert.equal(c.visit('a').personal.count,0)
  admin({op:'cancelPersonal',id:'a',challenge:c.visit('a').personal.id})
  admin(b)
  setDate('2026-04-02')
  review()
  assert.equal(c.visit('a').personal.count,0)
})

test('Prizma reserves 001 and only a single 002 can be sold, dragon requires invitation', t => {
  const {c}=setup(t)
  const vault=(id,item,price)=>c.request('/vault',{op:'buy',item,price},id)
  const give=id=>c.request('/gift',{id,item:'coins',amount:700000},'a',true)
  give('a')
  give('b')
  assert.equal(c.visit('a').serials.prism,'001/002')
  assert.equal(c.visit('a').dragon,true)
  assert.throws(()=>vault('a','prism',200000))
  assert.throws(()=>vault('b','prism',1))
  assert.equal(vault('b','prism',200000).serials.prism,'002/002')
  assert.throws(()=>vault('b','prism',200000))
  assert.throws(()=>vault('b','dragon',250000))
  c.request('/vault',{op:'access',target:'b',allow:true},'a',true)
  const before=c.visit('b').coins
  assert.ok(vault('b','dragon',250000).dragon)
  assert.equal(c.visit('b').coins,before-250000)
  assert.throws(()=>vault('b','dragon',250000))
})
test('founder heritage, weekly joker, evolving set and Galaxy threshold', t=>{
  const {c,patch,setDate}=setup(t)
  const royal=id=>c.request('/admin',{op:'royal',joker:'games'},id,id==='a')
  const d=c.visit('a')
  assert.equal(d.legacy.length,1)
  assert.throws(()=>royal('b'))
  assert.notEqual(chosenSet('evolving',24,true).light,chosenSet('evolving',25,true).light)
  assert.equal(chosenSet('evolving',25,false),undefined)
  patch({playCount:999,week:{...d.week,games:14}})
  assert.ok(!c.ops.rank('a')?.galaxy)
  royal('a')
  assert.throws(()=>royal('a'))
  const seats=['a','b'].map(id=>({player:{identity:{id,registered:true}}}))
  const match=new Match()
  for (const move of ['f3','e5','g4','Qh4#']) match.play(move)
  c.review({seats,match,winner:seats[1],durations:[[],[]],points:[700,350]})
  assert.equal(c.ops.rank('a').galaxy,true)
  assert.equal(c.visit('a').chests,2)
  setDate('2026-04-04')
  assert.equal(c.visit('a').legacy.length,2)
  assert.equal(c.visit('a').week.joker,undefined)
})

test('New Year specials enforce prices, ownership and one shared OMEGA',t=>{
  const {c}=setup(t)
  const vault=(op,item,price,id='b')=>c.request('/vault',{op,item,price},id)
  for(const id of ['a','b']) c.request('/gift',{id,item:'coins',amount:1000000},'a',true)
  assert.throws(()=>vault('equipSpecial','oracleEye'))
  assert.throws(()=>vault('purchaseSpecial','oracleEye',1))
  assert.throws(()=>vault('purchaseSpecial','omega',1000000))
  assert.equal(vault('buy','omega',1000000,'a').serials.omega,'001/001')
  assert.ok(vault('specials').omegaSold)
  assert.throws(()=>vault('buy','omega',1000000))
  const eye=vault('purchaseSpecial','oracleEye',900000)
  assert.equal(eye.coins,100000)
  assert.equal(eye.specials.eye,'oracleEye')
  assert.throws(()=>vault('purchaseSpecial','wolfKing',280000))
  assert.equal(c.request('/vault',{op:'equipSpecial',item:'oracleEye',enabled:false},'b').specials.eye,null)
})

test('Legend stock, serials, toggles and single-edition ownership', t => {
  const {c}=setup(t)
  for(const id of ['a','b']) for(let i=0;i<5;i++)
    c.request('/gift',{id,item:'coins',amount:1000000},'a',true)
  const buy=(item,price,id='a')=>c.request('/vault',{op:'legendBuy',item,price},id)
  const toggle=id=>c.request('/vault',{op:'legendEquip',item:'goldEagle',enabled:false},id)
  assert.throws(()=>toggle('b'))
  assert.throws(()=>buy('infinity',1))
  assert.throws(()=>c.request('/vault',{op:'buy',item:'infinity',price:3000000},'a',true))
  const before=c.visit('a').coins
  const d=buy('infinity',3000000)
  assert.equal(d.coins,before-3000000)
  assert.equal(d.serials.infinity,'001/001')
  assert.equal(d.left.infinity,0)
  assert.throws(()=>buy('infinity',3000000,'b'))
  assert.equal(buy('atlantis',1200000).serials.atlantis,'001/002')
  assert.equal(buy('atlantis',1200000,'b').serials.atlantis,'002/002')
  assert.equal(buy('goldEagle',650000).specials.frame,'goldEagle')
  assert.equal(toggle('a').specials.frame,null)
  assert.throws(()=>buy('goldEagle',650000))
})

test('S.P.E.C.!AL shares stock enforcement but has a separate selection', async t=>{
  const {legends}=await import('../src/solstice.js')
  const {c}=setup(t)
  const special=legends.filter(s=>s.special)
  assert.equal(legends.length-special.length,8)
  assert.deepEqual(special.map(s=>[s.price,s.limit]),[[480000,7],[720000,5],[900000,4],[1400000,2],[2500000,1],[5000000,1]])
  for(const id of ['a','b']) for(let i=0;i<12;i++)
    c.request('/gift',{id,item:'coins',amount:1000000},'a',true)
  for(const s of special){
    const buy=(id)=>c.request('/vault',{op:'legendBuy',item:s.id,price:s.price},id)
    const result=buy('a')
    assert.equal(result.left[s.id],s.limit-1)
    if(s.slot==='pieces') assert.equal(chosenSet(s.id,0,false,result.owned).id,s.id)
    else assert.equal(result.specials[s.slot],s.id)
    if(s.limit===1) assert.throws(()=>buy('b'))
  }
})

test('Prime stock and serials are server-controlled, including the 10 million GENESIS',async t=>{
  const {prime,limited}=await import('../src/solstice.js')
  const {c,patch}=setup(t)
  assert.equal(new Set(limited.map(s=>s.id)).size,limited.length)
  assert.deepEqual(prime.map(s=>s.limit),[8,5,4,3,2,1,1,1,1,1])
  const buy=(item,price,id='a')=>c.request('/vault',{op:'legendBuy',item,price},id)
  c.visit('a')
  patch({coins:prime.reduce((sum,s)=>sum+s.price,0)})
  assert.throws(()=>buy('genesis',1))
  for(const s of prime){
    const d=buy(s.id,s.price)
    assert.equal(d.left[s.id],s.limit-1)
    if(s.slot==='pieces')assert.equal(chosenSet(s.id,0,false,d.owned).id,s.id)
    else assert.equal(d.specials[s.slot],s.id)
    assert.throws(()=>buy(s.id,s.price))
  }
  assert.equal(c.visit('a').coins,0)
  for(let i=0;i<10;i++) c.request('/gift',{id:'b',item:'coins',amount:1000000},'a',true)
  assert.throws(()=>buy('genesis',10000000,'b'))
})

test('private archive pages are isolated, idempotent and only accept completed games', t => {
  const {c}=setup(t)
  const list = (id,before) => c.request('/vault',{op:'archiveList',before},id)
  const m = new Match()
  const save = () => c.request('/vault',{op:'archiveSave',game:JSON.parse(m.serialize())},'a')
  assert.throws(save)
  for(const move of ['f3','e5','g4','Qh4#']) m.play(move)
  save()
  save()
  assert.equal(list('b').games.length,0)
  assert.equal(list('a').games.length,1)
  assert.equal(new Match(list('a').games[0]).winner,'b')
  for(let i=0;i<20;i++) {
    m.id='game-'+i
    save()
  }
  const first=list('a')
  assert.equal(first.games.length,20)
  assert.equal(list('a',first.next).games.length,1)
})
