import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { club } from '../_server/club.mjs'
import { createCommunity } from '../_server/community.mjs'
import { rankBadge, ranks } from '../src/ranks.js'
test('rank thresholds use total wins', () => {
  assert.equal(rankBadge(9), '')
  for (const [goal, name] of ranks) {
    assert.ok(rankBadge(goal).includes(name))
    assert.ok(!rankBadge(goal - 1).includes(name))
  }
})
test('weekly rewards, clan membership, gift ownership and mailbox', () => {
  const db = new DatabaseSync(':memory:')
  db.exec(
    `CREATE TABLE players(id TEXT PRIMARY KEY,data TEXT);INSERT INTO players VALUES('a','{"name":"A"}'),('b','{"name":"B"}'); CREATE TABLE sessions(player,digest,expires)`,
  )
  createCommunity(db)
  let now = Date.parse('2026-03-29T21:59Z')
  const c = club(db, () => now, Error)
  const call = (id, action, params = {}) => c.request('/hub', { action, ...params }, id)
  const seats = ['a', 'b'].map((id) => ({ player: { identity: { id, registered: true } } }))
  const game = {
    seats,
    winner: seats[0],
    match: { options: { minutes: 3 }, game: { isCheckmate: () => true } },
    durations: [[], []],
  }
  const { current } = call('a', 'create', { name: 'Huszárok' })
  assert.ok(current)
  call('b', 'join', { code: current })
  for (let i = 0; i < 5; i++) c.review(game)
  const result = call('a')
  assert.equal(result.clans[0].points, 5)
  assert.equal(result.rewards.chests, 5)
  assert.equal(result.rewards.run, 5)
  const gift = { item: 'lava', price: 60, ref: 'ab' }
  assert.throws(() => call('a', 'send', gift))
  db.exec("INSERT INTO friends VALUES('ab','a','b','A','B',1)")
  assert.throws(() => call('a', 'send', { ...gift, price: 1 }))
  call('a', 'send', gift)
  assert.throws(() => call('a', 'send', gift))
  assert.equal(c.read('a').coins, result.rewards.coins - 60)
  assert.ok(c.read('b').items.includes('lava'))
  assert.match(c.read('b').mail[0].text, /Láva/)
  assert.equal(call('b', 'read').rewards.unread, 0)
  now += 120000
  assert.equal(call('a').rewards.week.games, 0)
  game.winner = null
  c.review(game)
  assert.equal(c.read('a').run, 0)
  assert.equal(c.read('a').best, 5)
  for (let i = 4; i >= 0; i--) assert.equal(call('a', 'open').rewards.chests, i)
  assert.throws(() => call('a', 'open'))
  assert.equal(call('a', 'leave', { code: current }).clans[0].points, 0)
  assert.equal(call('b', 'leave', { code: current }).clans.length, 0)
  db.close()
})
test('founder badge replaces the normal rank only for the owner', () => {
  for (const wins of [0, 25, 1000]) {
    assert.match(rankBadge(wins, true), /Alapító/)
    assert.doesNotMatch(rankBadge(wins, true), /Bronz|Gyémánt/)
  }
  assert.match(rankBadge(25, false), /Bronz/)
})
test('custom weekly objective pays once per Budapest week and stops when disabled', () => {
  const db = new DatabaseSync(':memory:')
  db.exec(
    `CREATE TABLE players(id TEXT PRIMARY KEY,data TEXT,address TEXT);INSERT INTO players VALUES('a','{"name":"A"}','owner'),('b','{"name":"B"}','user')`,
  )
  let now = Date.parse('2026-03-29T21:59Z')
  const c = club(db, () => now, Error, 'owner')
  const settings = { op: 'weekly', name: 'Első', metric: 'games', goal: 1, count: 4 }
  c.request('/admin', settings, 'a', true)
  const seats = ['a', 'b'].map((id) => ({ player: { identity: { id, registered: true } } }))
  const game = { seats, winner: null, durations: [[], []] }
  c.review(game)
  c.review(game)
  assert.equal(c.read('b').chests, 4)
  now += 120000
  c.review(game)
  assert.equal(c.read('b').chests, 8)
  c.request('/admin', { ...settings, stop: true }, 'a', true)
  now += 7 * 86400000
  c.review(game)
  assert.equal(c.read('b').chests, 8)
  db.close()
})
