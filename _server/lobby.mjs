import { randomBytes, randomInt, ECDH } from 'node:crypto'
import { WebSocket, WebSocketServer } from 'ws'
import { avatars, playerName, rating } from '../src/profile.js'
import { timeControls } from '../src/game.js'

const token = () => randomBytes(32).toString('base64url')
const send = (ws, data) => {
  if (ws.readyState !== WebSocket.OPEN) return
  if (ws.bufferedAmount > 256 * 1024) return ws.terminate()
  ws.send(data)
}
const tell = (ws, data) => send(ws, JSON.stringify(data))

// A short-lived list of available browsers, separate from account and private room data.
export function attachLobby(server, origins, { offerMs = 30000, reconnectMs = 120000 } = {}) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 24576, perMessageDeflate: false })
  const players = new Map()
  const tickets = new Map()
  let listing
  function broadcast() {
    if (listing) return
    listing = setTimeout(() => {
      listing = null
      const users = []
      for (const p of players.values()) {
        if (p.visible) users.push({ ...p.info, busy: p.busy || !!p.offer })
      }
      const message = JSON.stringify({ type: 'list', users })
      for (const p of players.values()) send(p.ws, message)
    }, 60)
  }

  function cancel(offer, reason) {
    if (!offer || offer.from.offer !== offer) return
    clearTimeout(offer.timer)
    for (const player of [offer.from, offer.to]) {
      player.offer = null
      tell(player.ws, { type: 'ended', reason })
    }
    broadcast()
  }

  function presence(player, msg) {
    player.visible = msg.visible === true
    player.busy = msg.busy !== false
    const name = playerName(msg.name)
    player.info = {
      id: player.id,
      name: name && !name.includes('@') ? name : player.alias,
      avatar: avatars.includes(msg.avatar) ? msg.avatar : 'n',
      rating: rating(msg.rating),
    }
    if (player.busy || !player.visible) cancel(player.offer, 'cancelled')
    broadcast()
  }

  function challenge(from, msg) {
    const to = players.get(msg.target)
    if (from.offer) return
    if (
      !to ||
      to === from ||
      to.busy ||
      to.offer ||
      !to.visible ||
      !from.visible ||
      from.busy ||
      !timeControls.includes(msg.minutes) ||
      Date.now() < from.cooldown
    ) {
      return tell(from.ws, { type: 'ended', reason: 'unavailable' })
    }
    from.cooldown = Date.now() + 2000
    const offer = { id: token(), from, to, minutes: msg.minutes }
    from.offer = to.offer = offer
    offer.timer = setTimeout(() => cancel(offer, 'expired'), offerMs)
    const common = { type: 'offer', id: offer.id, minutes: offer.minutes, duration: offerMs }
    tell(from.ws, { ...common, incoming: false, other: to.info })
    tell(to.ws, { ...common, incoming: true, other: from.info })
    broadcast()
  }

  // Issue two different, unlisted seat credentials. A relay can only forward
  // encrypted packets to its paired seat and never receives either private key.
  function pair(offer) {
    clearTimeout(offer.timer)
    const people = [offer.from, offer.to]
    if (randomInt(2)) people.reverse()
    const seats = [{ ticket: token() }, { ticket: token() }]
    for (const [i, p] of people.entries()) {
      players.delete(p.id)
      p.offer = null
      const seat = seats[i]
      seat.peer = seats[1 - i]
      tickets.set(seat.ticket, seat)
      seat.timer = setTimeout(() => expire(seat), reconnectMs).unref()
      tell(p.ws, {
        type: 'match',
        ticket: seat.ticket,
        host: i === 0,
        peer: people[1 - i].key,
        opponent: people[1 - i].info.name,
        name: p.info.name,
        minutes: offer.minutes,
      })
      p.ws.close(1000)
    }
    broadcast()
  }

  function expire(seat) {
    for (const s of [seat, seat.peer]) {
      clearTimeout(s.timer)
      tickets.delete(s.ticket)
      s.ws?.close(4001)
    }
  }

  sockets.on('connection', (ws) => {
    let player,
      seat,
      allowance = 45,
      last = Date.now()
    const hello = setTimeout(() => ws.close(1008), 10000)
    ws.alive = true
    ws.on('pong', () => {
      ws.alive = true
    })
    ws.on('error', () => ws.terminate())
    ws.on('close', (code) => {
      clearTimeout(hello)
      if (player && players.delete(player.id)) {
        cancel(player.offer, 'left')
        broadcast()
      }
      if (seat?.ws === ws && tickets.has(seat.ticket)) {
        seat.ws = null
        if (code === 4002) expire(seat)
        else seat.timer = setTimeout(() => expire(seat), reconnectMs).unref()
      }
    })
    ws.on('message', (data, binary) => {
      const now = Date.now()
      allowance = Math.min(45, allowance + (now - last) / 125) - 1
      last = now
      if (allowance < 0) return ws.close(1008)
      if (seat) {
        if (seat.ws === ws && binary && data.length >= 29 && data[0] === 1 && seat.peer.ws)
          send(seat.peer.ws, data)
        return
      }
      if (binary || data.length > 1024) return ws.close(1008)
      try {
        const msg = JSON.parse(data)
        if (!player) {
          clearTimeout(hello)
          if (msg.type === 'play') {
            seat = tickets.get(msg.ticket)
            if (!seat) return ws.close(4001)
            clearTimeout(seat.timer)
            seat.ws?.close(4001)
            seat.ws = ws
            return tell(ws, { type: 'ready' })
          }
          if (
            msg.type !== 'join' ||
            players.size >= 300 ||
            tickets.size >= 600 ||
            typeof msg.key !== 'string' ||
            msg.key.length !== 88 ||
            ECDH.convertKey(msg.key, 'prime256v1', 'base64', 'base64') !== msg.key
          )
            return ws.close(1008)
          const id = randomBytes(12).toString('hex')
          player = { id, ws, key: msg.key, alias: 'Vendég ' + id.slice(0, 4).toUpperCase(), cooldown: 0 }
          players.set(id, player)
          tell(ws, { type: 'joined', id, alias: player.alias })
          return presence(player, msg)
        }
        if (!players.has(player.id)) return
        if (msg.type === 'presence') return presence(player, msg)
        if (msg.type === 'challenge') return challenge(player, msg)
        const offer = player.offer
        if (!offer || offer.id !== msg.id) return
        if (msg.type === 'cancel') cancel(offer, offer.from === player ? 'cancelled' : 'declined')
        if (msg.type === 'accept' && offer.to === player) pair(offer)
      } catch {
        ws.close(1008)
      }
    })
  })

  const timer = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!ws.alive) ws.terminate()
      else {
        ws.alive = false
        ws.ping()
      }
    }
  }, 15000)
  timer.unref()
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/lobby' || !origins.includes(req.headers.origin) || sockets.clients.size >= 700)
      return socket.destroy()
    sockets.handleUpgrade(req, socket, head, (ws) => sockets.emit('connection', ws))
  })
  server.on('close', () => {
    clearInterval(timer)
    clearTimeout(listing)
    for (const seat of tickets.values()) clearTimeout(seat.timer)
    sockets.close()
  })
  return () => {
    for (const ws of sockets.clients) ws.terminate()
  }
}
