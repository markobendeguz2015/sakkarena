import { test } from 'node:test'
import assert from 'node:assert/strict'
import { competition } from '../_server/competition.mjs'
import { createCommunity } from '../_server/community.mjs'
import { DatabaseSync } from 'node:sqlite'

function setup() {
  let now = 1000
  const players = new Map(),
    tickets = new Map()
  const c = competition({ players, tickets, now: () => now, tell() {}, broadcast() {} })
  function join(id, size, rating = 350) {
    const p = {
      id,
      identity: { id },
      info: { name: String(id), rating },
      visible: true,
      ws: { close() {} },
    }
    players.set(id, p)
    c.enqueue(p, { type: 'queue', size, minutes: 3 })
    return p
  }
  function act(s, type, move) {
    c.command(s, { type, move, round: s.round, ply: s.game.match.history.length })
  }
  return {
    join,
    act,
    c,
    tickets,
    advance(ms) {
      now += ms
      c.tick()
    },
  }
}
for (const size of [4, 8, 16])
  test(size + ' players advance through draws and knockout rounds to a single champion', () => {
    const { join, act, c, tickets, advance } = setup()
    for (let i = 1; i <= size; i++) join(i, size)
    const seats = [...tickets.values()]
    assert.equal(seats.length, size)
    for (const s of seats) c.connected(s, {})
    act(seats[0], 'draw')
    act(seats[1], 'acceptDraw')
    advance(8100)
    assert.equal(seats[0].game.seats[0], seats[1])
    for (let count = size; count >= 2; count /= 2) {
      const active = seats.filter((s) => !s.game.done)
      assert.equal(active.length, count)
      for (const s of active) if (!s.game.done) act(s, 'resign')
      advance(8100)
    }
    assert.equal(seats.filter((s) => s.stage === 'champion').length, 1)
  })
test('quick games widen rating range, reject illegal moves and enforce clocks', () => {
  const { join, act, c, tickets, advance } = setup()
  join(1, 0, 350)
  join(2, 0, 520)
  assert.equal(tickets.size, 0)
  advance(11000)
  const [w, b] = tickets.values()
  c.connected(w, {})
  c.connected(b, {})
  act(b, 'move', 'e7e5')
  act(w, 'move', 'e2e5')
  assert.equal(w.game.match.history.length, 0)
  act(w, 'move', 'e2e4')
  advance(180001)
  assert.equal(w.game.winner, w)
})
test('standings only reflect rated SakkArena results and never expose account IDs', () => {
  const db = new DatabaseSync(':memory:')
  db.exec(
    "CREATE TABLE players(id TEXT PRIMARY KEY); CREATE TABLE sessions(player,digest,expires); INSERT INTO players VALUES ('one'),('two')",
  )
  const community = createCommunity(db, String, Date.now)
  const a = { identity: { id: 'one', registered: true }, info: { name: 'A', rating: 3100 } }
  const b = { identity: { id: 'two', registered: false }, info: { name: 'B' } }
  community.score(a, b, 'w')
  assert.equal(community.leaders().total, 0)
  b.identity.registered = true
  community.score(a, b, 'b')
  const { rows, mine } = community.leaders('one')
  assert.deepEqual(
    rows.map((p) => p.points),
    [366, 334],
  )
  assert.equal(mine.position, 2)
  assert.equal(JSON.stringify(rows).includes('one'), false)
  db.close()
})

test('a named event uses its own queue and pays just one champion', () => {
  let now = 1000,
    event = { size: 4, id: 'named', name: 'Kupa', prize: { label: '100 érme' } }
  const winners = [],
    players = new Map(),
    tickets = new Map()
  const community = {
    points: () => 350,
    ops: {
      tournament: () => event,
      start: () => {
        event = null
      },
      champion: (id) => winners.push(id),
    },
  }
  const c = competition({ players, tickets, community, now: () => now, tell() {}, broadcast() {} })
  for (let i = 1; i <= 5; i++) {
    const p = {
      id: i,
      identity: { id: i, registered: true },
      visible: true,
      info: { name: 'teszt' },
      ws: { close() {} },
    }
    players.set(i, p)
    c.enqueue(p, { type: 'queue', size: 4, event: i === 1 ? undefined : 'named' })
  }
  assert.equal(tickets.size, 4)
  assert.equal(players.size, 1)
  assert.equal(event, null)
  for (const s of tickets.values()) c.connected(s, {})
  for (let i = 0; i < 2; i++) {
    for (const s of tickets.values())
      if (!s.game.done) c.command(s, { type: 'resign', round: s.round, ply: 0 })
    now += 8100
    c.tick()
  }
  assert.equal(winners.length, 1)
  assert.notEqual(winners[0], 1)
})
