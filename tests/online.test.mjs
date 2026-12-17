import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, other } from '../src/game.js'
import { generateCode, parseCode, displayCode, snapshot, receiveTurn } from '../src/room.js'
import { identity, invitation, pairingKey, open, seal } from '../src/channel.js'
import { OnlineGame } from '../src/online.js'

function player(side) {
  const match = new Match()
  match.options.mode = 'online'
  match.options.side = side
  return match
}

test('typed and copied codes select the same room and omit ambiguous characters', () => {
  const code = generateCode()
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/)
  assert.equal(parseCode(displayCode(code)), code)
  assert.equal(parseCode('  abcD-2345 '), 'ABCD2345')
  assert.equal(parseCode('ab cd 23 45'), 'ABCD2345')
  for (const value of ['ABC01234', 'ABCDEFGI', 'ABCD', 'ABCD23456', 'ABCD?345'])
    assert.equal(parseCode(value), null)
})

test('only paired devices can read a move, even when another device knows the room code', async () => {
  const [a, b, c] = await Promise.all([identity(), identity(), identity()])
  const keyA = await pairingKey(a.key, b.id)
  const keyB = await pairingKey(b.key, a.id)
  const wrongKey = await pairingKey(c.key, a.id)
  const lobby = await invitation(generateCode())
  const message = { move: 'e2e4', ply: 1 }
  const packet = await seal(keyA, message, true)
  assert.deepEqual(await open(keyB, packet), message)
  await assert.rejects(open(wrongKey, packet))
  await assert.rejects(open(lobby.key, packet))
  packet[14] ^= 1
  await assert.rejects(open(keyB, packet))
})

test('only a legal move by the remote side in the exact current position is applied', () => {
  const light = player('w'),
    dark = player('b')
  const before = light.game.fen()
  light.play('e4')
  const move = snapshot(light)
  assert.equal(receiveTurn(dark, { ...move, side: 'b' }), 'invalid')
  assert.equal(receiveTurn(dark, { ...move, move: 'e2e7' }), 'invalid')
  assert.equal(receiveTurn(dark, { ...move, before: 'unknown' }), 'conflict')
  assert.equal(receiveTurn(dark, { ...move, ply: 3 }), 'conflict')
  assert.equal(dark.game.fen(), before)
  assert.equal(receiveTurn(dark, move), 'played')
  assert.equal(receiveTurn(dark, move), 'same')
  assert.equal(dark.history.length, 1)
  assert.equal(receiveTurn(dark, { ...move, ply: 2, before: dark.game.fen(), move: 'e7e5' }), 'invalid')
  dark.play('c5')
  assert.equal(receiveTurn(dark, move), 'behind')
  assert.equal(dark.canUndo, false)
  dark.undo()
  assert.equal(dark.history.length, 2)
  assert.equal(receiveTurn(light, snapshot(dark)), 'played')
  assert.equal(dark.game.fen(), light.game.fen())
})

test('two boards stay in sync after reconnecting, castling, promoting, or checkmate', () => {
  for (const moves of [
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O'],
    ['a4', 'h5', 'a5', 'h4', 'a6', 'h3', 'axb7', 'hxg2', 'b7a8n'],
    ['f3', 'e5', 'g4', 'Qh4#'],
  ]) {
    const boards = { w: player('w'), b: player('b') }
    for (const san of moves) {
      const color = boards.w.game.turn()
      const current = boards[color]
      const remote = boards[other(color)]
      current.play(san)
      assert.equal(receiveTurn(remote, snapshot(current)), 'played')
      assert.equal(remote.game.fen(), current.game.fen())
      assert.equal(remote.result(), current.result())
      boards[color] = new Match(JSON.parse(current.serialize()))
      assert.equal(boards[color].options.mode, 'online')
      assert.equal(boards[color].computer, false)
    }
  }
})

test('a guest accepts the host colour, and a second guest cannot take an occupied seat', async () => {
  const host = new OnlineGame(player('b'), { ...(await identity()), host: true, peer: null }, () => {})
  const guest = new OnlineGame(player('b'), { ...(await identity()), host: false, peer: null }, () => {})
  const third = await identity()
  host.match.options.minutes = 3
  const sent = []
  host.channel = guest.channel = { send: (msg) => sent.push(msg) }
  guest.hello()
  await host.pair(sent.shift())
  await guest.pair(sent.shift())
  assert.equal(guest.match.options.side, 'w')
  assert.equal(guest.match.options.flip, false)
  assert.equal(guest.match.options.minutes, 3)
  assert.equal(host.seat.peer, guest.seat.id)
  await host.pair({ type: 'hello', id: third.id, host: false, peer: null })
  assert.equal(sent.at(-1).type, 'busy')
  assert.equal(sent.at(-1).to, third.id)
  assert.equal(host.seat.peer, guest.seat.id)
})

test('only the active device can declare expiry, once, in the same position', () => {
  const a = player('w'),
    b = player('b')
  assert.equal(receiveTurn(a, { ...snapshot(b), time: b.limit }), 'invalid')
  a.play('e4')
  assert.equal(receiveTurn(b, snapshot(a)), 'played')
  assert.equal(receiveTurn(b, { ...snapshot(a), time: a.limit }), 'invalid')
  assert.equal(receiveTurn(a, { ...snapshot(b), minutes: 1 }), 'conflict')
  assert.equal(receiveTurn(a, { ...snapshot(b), time: b.limit + 1 }), 'invalid')
  assert.equal(b.tick(b.started + b.limit), true)
  a.review = 0
  assert.equal(receiveTurn(a, snapshot(b)), 'timeout')
  assert.equal(a.review, null)
  assert.equal(receiveTurn(a, snapshot(b)), 'same')
  assert.equal(receiveTurn(a, { ...snapshot(b), time: 0 }), 'same')
  assert.equal(a.timeout, true)
  assert.equal(a.result(), b.result())
  assert.equal(a.winner, 'w')
})

test('a timely move in transit wins over a local estimate of the remote clock', () => {
  const a = player('w'),
    b = player('b')
  a.play('e4')
  receiveTurn(b, snapshot(a))
  assert.equal(a.tick(a.started + a.limit + 500), false)
  assert.equal(a.over, false)
  b.play('e5')
  b.times.b = b.limit - 0.1
  assert.equal(receiveTurn(a, snapshot(b)), 'played')
  assert.equal(a.times.b, b.limit - 1)
  assert.equal(a.over, false)
  assert.equal(a.game.turn(), 'w')
})

test('late acknowledgments cannot rewind a running clock, but reconnects exclude time offline', () => {
  const a = player('w'),
    b = player('b')
  a.play('e4')
  receiveTurn(b, snapshot(a))
  const delayed = snapshot(b)
  a.tick(a.started + 2100)
  assert.equal(receiveTurn(a, delayed), 'same')
  assert.equal(a.times.b, 2100)
  b.tick(b.started + 2500)
  assert.equal(receiveTurn(a, snapshot(b)), 'same')
  assert.equal(a.times.b, 2500)
  a.tick(a.started + 5000)
  assert.equal(receiveTurn(a, snapshot(b), true), 'same')
  assert.equal(a.times.b, 2500)
})
