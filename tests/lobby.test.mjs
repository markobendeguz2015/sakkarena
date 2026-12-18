import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import WebSocket from 'ws'
import { attachLobby } from '../_server/lobby.mjs'
import { identity, pairingKey, open, seal } from '../src/channel.js'

const origin = 'https://game.example'

async function lobby(t, options) {
  const server = createServer()
  const stop = attachLobby(server, [origin], options)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    stop()
    server.close()
  })
  const url = 'ws://127.0.0.1:' + server.address().port + '/lobby'
  async function connect() {
    const ws = new WebSocket(url, { origin })
    const messages = []
    const waiting = []
    function receive(message) {
      const index = waiting.findIndex((w) => w.matches(message))
      if (index === -1) messages.push(message)
      else waiting.splice(index, 1)[0].resolve(message)
    }
    ws.on('message', (data, binary) => receive(binary ? { type: 'packet', data } : JSON.parse(data)))
    ws.on('close', (code) => receive({ type: 'close', code }))
    await once(ws, 'open')
    return {
      ws,
      messages,
      send: (data) => ws.send(JSON.stringify(data)),
      async next(type, check = () => true) {
        const matches = (m) => m.type === type && check(m)
        const i = messages.findIndex(matches)
        if (i !== -1) return messages.splice(i, 1)[0]
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Missing ' + type)), 2500)
          waiting.push({
            matches,
            resolve(m) {
              clearTimeout(timer)
              resolve(m)
            },
          })
        })
      },
    }
  }
  async function join(name, settings = {}) {
    const client = await connect()
    const keys = await identity()
    client.send({ type: 'join', key: keys.id, visible: true, busy: false, name, ...settings })
    return { ...client, keys, ...(await client.next('joined')) }
  }
  async function play(ticket) {
    const client = await connect()
    client.send({ type: 'play', ticket })
    await client.next('ready')
    return client
  }
  return { url, join, connect, play }
}

test('the lobby only accepts known origins and valid public keys', async (t) => {
  const { url, connect } = await lobby(t)
  const foreign = new WebSocket(url, { origin: 'https://other.example' })
  await once(foreign, 'error')
  const client = await connect()
  client.send({ type: 'join', key: 'x'.repeat(88) })
  assert.equal((await client.next('close')).code, 1008)
})

test('presence excludes photos, email addresses, keys and hidden players', async (t) => {
  const { join } = await lobby(t)
  const a = await join('someone@example.org', { avatar: 'data:image/jpeg;base64,/9j/AAAA', rating: 9999 })
  const b = await join(' Béla ', { rating: 420, avatar: 'q', busy: true })
  const c = await join('Hidden', { visible: false })
  const list = await c.next('list')
  assert.match(a.alias, /^Vendég [0-9A-F]{4}$/)
  assert.deepEqual(list.users, [
    { id: a.id, name: a.alias, avatar: 'n', rating: 350, busy: false },
    { id: b.id, name: 'Béla', avatar: 'q', rating: 420, busy: true },
  ])
  for (const [from, to, minutes] of [
    [a, a, 1],
    [a, b, 5],
    [a, c, 5],
    [c, a, 5],
    [a, b, 99],
  ]) {
    from.send({ type: 'challenge', target: to.id, minutes })
    assert.equal((await from.next('ended')).reason, 'unavailable')
  }
  b.ws.close()
  assert.equal((await a.next('list', (m) => m.users.length === 1)).users[0].id, a.id)
})

test('a pending challenge keeps both players busy and can only be accepted by its recipient', async (t) => {
  const { join } = await lobby(t)
  const a = await join('A'),
    b = await join('B'),
    c = await join('C')
  a.send({ type: 'challenge', target: b.id, minutes: 12 })
  assert.equal((await a.next('ended')).reason, 'unavailable')
  a.send({ type: 'challenge', target: b.id, minutes: 5 })
  const offer = await b.next('offer')
  assert.equal(offer.incoming, true)
  assert.equal(offer.minutes, 5)
  assert.equal(offer.other.name, 'A')
  assert.equal((await a.next('offer')).incoming, false)
  await c.next('list', (m) => m.users.filter((p) => p.busy).length === 2)
  c.send({ type: 'challenge', target: b.id, minutes: 5 })
  assert.equal((await c.next('ended')).reason, 'unavailable')
  a.send({ type: 'accept', id: offer.id })
  c.send({ type: 'accept', id: offer.id })
  b.send({ type: 'accept', id: 'stale' })
  b.send({ type: 'cancel', id: offer.id })
  assert.equal((await a.next('ended')).reason, 'declined')
  assert.equal((await b.next('ended')).reason, 'declined')
  b.send({ type: 'challenge', target: a.id, minutes: 0 })
  const second = await b.next('offer')
  b.send({ type: 'cancel', id: second.id })
  assert.equal((await a.next('ended')).reason, 'cancelled')
  c.send({ type: 'challenge', target: b.id, minutes: 10 })
  await c.next('offer')
  b.ws.close()
  assert.equal((await c.next('ended')).reason, 'left')
})

test('an unanswered challenge expires and releases both players', async (t) => {
  const { join } = await lobby(t, { offerMs: 100 })
  const a = await join('A'),
    b = await join('B')
  a.send({ type: 'challenge', target: b.id, minutes: 1 })
  const offer = await b.next('offer')
  assert.equal((await a.next('ended')).reason, 'expired')
  assert.equal((await b.next('ended')).reason, 'expired')
  b.send({ type: 'accept', id: offer.id })
  b.send({ type: 'challenge', target: a.id, minutes: 1 })
  assert.notEqual((await b.next('offer')).id, offer.id)
})

test('paired games use separate seats, encrypted moves, reconnection and explicit leave', async (t) => {
  const { join, play, connect } = await lobby(t)
  const a = await join('A'),
    b = await join('B'),
    c = await join('C')
  a.send({ type: 'challenge', target: b.id, minutes: 3 })
  b.send({ type: 'accept', id: (await b.next('offer')).id })
  const first = await a.next('match'),
    second = await b.next('match')
  assert.notEqual(first.ticket, second.ticket)
  assert.equal(first.host, !second.host)
  assert.equal(first.minutes, 3)
  assert.equal(first.peer, b.keys.id)
  assert.equal(first.opponent, 'B')
  assert.equal(second.peer, a.keys.id)
  assert.equal(second.opponent, 'A')
  await c.next('list', (m) => m.users.length === 1 && m.users[0].id === c.id)
  const attacker = await connect()
  attacker.send({ type: 'play', ticket: first.peer })
  assert.equal((await attacker.next('close')).code, 4001)
  const sideA = await play(first.ticket),
    sideB = await play(second.ticket)
  const keyA = await pairingKey(a.keys.key, first.peer),
    keyB = await pairingKey(b.keys.key, second.peer)
  const data = { type: 'sync', move: 'e2e4' }
  sideA.ws.send(Buffer.alloc(40))
  sideA.ws.send(await seal(keyA, data, true))
  assert.deepEqual(await open(keyB, (await sideB.next('packet')).data), data)
  sideA.ws.close()
  await sideA.next('close')
  const reconnected = await play(first.ticket)
  sideB.ws.send(await seal(keyB, data, true))
  assert.deepEqual(await open(keyA, (await reconnected.next('packet')).data), data)
  assert.ok(c.messages.every((m) => m.type === 'list'))
  reconnected.ws.close(4002)
  assert.equal((await sideB.next('close')).code, 4001)
  const old = await connect()
  old.send({ type: 'play', ticket: first.ticket })
  assert.equal((await old.next('close')).code, 4001)
})

test('an abandoned seat expires after the reconnect window', async (t) => {
  const { join, play } = await lobby(t, { reconnectMs: 200 })
  const a = await join('A'),
    b = await join('B')
  a.send({ type: 'challenge', target: b.id, minutes: 10 })
  b.send({ type: 'accept', id: (await b.next('offer')).id })
  const seated = await play((await a.next('match')).ticket)
  assert.equal((await seated.next('close')).code, 4001)
})

async function audience(t, request, accept) {
  const { join, play } = await lobby(t)
  const a = await join('A'),
    b = await join('B'),
    viewer = await join('Viewer')
  a.send({ type: 'challenge', target: b.id, minutes: 3, share: request })
  const offer = await b.next('offer')
  assert.equal(offer.share, request)
  b.send({ type: 'accept', id: offer.id, share: accept })
  const first = await a.next('match'),
    second = await b.next('match')
  for (const seat of [first, second]) assert.equal(seat.share, request && accept)
  const host = await play((first.host ? first : second).ticket)
  const guest = await play((first.host ? second : first).ticket)
  return { host, guest, viewer, names: first.host ? ['A', 'B'] : ['B', 'A'] }
}
const frame = { type: 'position', board: 'k' + '.'.repeat(62) + 'K', turn: 'w', round: 1, result: null }

test('an audience requires consent from both players', async (t) => {
  for (const [request, accept] of [
    [false, true],
    [true, false],
  ]) {
    const { host, viewer } = await audience(t, request, accept)
    host.send(frame)
    const list = await viewer.next('list', (m) => m.users.length === 1)
    assert.deepEqual(list.games, [])
  }
})

test('spectators only receive public positions and either player can end the broadcast', async (t) => {
  const { host, guest, viewer, names } = await audience(t, true, true)
  host.send({ ...frame, profile: { name: 'private' }, ticket: 'hidden' })
  const { games } = await viewer.next('list', (m) => m.games.length === 1)
  const id = games[0].id
  assert.deepEqual(games, [{ id, names }])
  viewer.send({ type: 'watch', id })
  assert.deepEqual(await viewer.next('position'), { ...frame, id })
  await viewer.next('list', (m) => m.users.length === 1 && m.users[0].busy)
  viewer.send({ ...frame, round: 2 })
  guest.send({ ...frame, round: 3 })
  host.send({ ...frame, board: 'broken' })
  host.send({ ...frame, turn: 'b' })
  assert.deepEqual(await viewer.next('position'), { ...frame, id, turn: 'b' })
  guest.send({ type: 'private' })
  assert.equal((await viewer.next('endedWatch')).id, id)
  await host.next('private')
  await guest.next('private')
  host.send(frame)
  await viewer.next('list', (m) => !m.games.length && !m.users[0].busy)
  viewer.send({ type: 'watch', id })
  assert.equal((await viewer.next('endedWatch')).id, id)
})

test('a disconnect stops the position feed', async (t) => {
  const { host, guest, viewer } = await audience(t, true, true)
  host.send(frame)
  const { games } = await viewer.next('list', (m) => m.games.length > 0)
  viewer.send({ type: 'watch', id: games[0].id })
  await viewer.next('position')
  host.ws.close()
  await guest.next('private')
  await viewer.next('endedWatch')
  await viewer.next('list', (m) => m.games.length === 0 && m.users.length === 1 && !m.users[0].busy)
})
