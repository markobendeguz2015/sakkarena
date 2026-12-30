import { competition } from './competition.mjs'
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
  const streams = new Map()
  const community = server.community
  const contest = competition({ players, tickets, community, tell, broadcast })
  let hidden = !!community?.ops?.hidden?.(),
    lastCup
  const timerGames = setInterval(() => {
    contest.tick()
    const stealth = !!community?.ops?.hidden?.()
    if (stealth !== hidden) {
      hidden = stealth
      broadcast()
    }
    const cup = community?.ops?.tournament()?.id
    if (lastCup !== cup) {
      lastCup = cup
      broadcast()
    }
  }, 500).unref()
  const busy = (p) => p.busy || !!p.offer || !!p.watching || !!p.queue
  function social(p, visible) {
    const id = p.identity?.id
    const contacts = community.friends(id).map(({ peer, ...friend }) => {
      const who = visible.get(peer)
      const playing =
        !(hidden && community.ops.isFounder(peer)) &&
        (contest.online(peer) || [...tickets.values()].some((s) => s.owner === peer && s.ws))
      return {
        ...friend,
        wins: who?.stats.wins,
        founder: who?.info.founder,
        customRank: who?.info.customRank,
        target: who?.id,
        online: !!who || playing,
        busy: who ? busy(who) : playing,
      }
    })
    tell(p.ws, {
      type: 'contacts',
      contacts,
      registered: !!p.identity.registered,
      points: p.identity.registered ? community.points(id) : p.info.rating,
      sizes: contest.counts(),
      event: contest.event(),
    })
  }
  let listing
  function broadcast() {
    if (listing) return
    listing = setTimeout(() => {
      listing = null
      const users = [],
        visible = new Map()
      for (const p of players.values()) {
        if (p.visible && !(p.founder && hidden)) {
          users.push({ ...p.info, busy: busy(p) })
          if (p.identity) visible.set(p.identity.id, p)
        }
      }
      const games = Array.from(streams.values(), (s) => ({ id: s.id, names: s.names }))
      const message = JSON.stringify({ type: 'list', users, games })
      for (const p of players.values()) {
        send(p.ws, message)
        if (p.identity) social(p, visible)
      }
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
    player.stats = {
      ...Object.fromEntries(
        ['wins', 'losses'].map((k) => [k, Number.isSafeInteger(msg[k]) && msg[k] > 0 ? msg[k] : 0]),
      ),
      pieceSet: typeof msg.pieceSet === 'string' ? msg.pieceSet.slice(0, 20) : undefined,
    }
    player.info = {
      specials: player.identity?.registered ? community?.ops?.appearance?.(player.identity.id) : undefined,
      dragon: player.founder || (player.identity?.registered && community?.ops?.dragon?.(player.identity.id)) || undefined,
      customRank: player.identity?.registered ? community?.ops?.rank?.(player.identity.id) : undefined,
      ...(player.founder && { founder: true }),
      id: player.id,
      name: name && !name.includes('@') ? name : player.alias,
      avatar: avatars.includes(msg.avatar) ? msg.avatar : 'n',
      rating: rating(msg.rating),
    }
    if (player.busy || !player.visible) {
      cancel(player.offer, 'cancelled')
      if (player.queue) contest.enqueue(player, { type: 'unqueue' })
    }
    broadcast()
  }

  function challenge(from, msg) {
    const to = players.get(msg.target)
    if (from.offer) return
    if (
      !to ||
      to === from ||
      to.queue ||
      from.queue ||
      (from.identity && from.identity.id === to.identity?.id) ||
      to.busy ||
      to.watching ||
      from.watching ||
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
    const offer = { id: token(), from, to, share: msg.share === true, minutes: msg.minutes }
    from.offer = to.offer = offer
    offer.timer = setTimeout(() => cancel(offer, 'expired'), offerMs)
    const common = {
      type: 'offer',
      id: offer.id,
      share: offer.share,
      minutes: offer.minutes,
      duration: offerMs,
    }
    tell(from.ws, { ...common, incoming: false, other: to.info })
    tell(to.ws, { ...common, incoming: true, other: from.info })
    broadcast()
  }

  // Spectators subscribe to a separate read-only position feed. Never send
  // a room credential, player profile or encrypted game packet to this feed.
  function stopStream(seat) {
    const stream = seat.stream
    if (!stream) return
    streams.delete(stream.id)
    for (const s of [seat, seat.peer]) {
      s.stream = null
      if (s.ws) tell(s.ws, { type: 'private' })
    }
    for (const p of players.values()) {
      if (p.watching !== stream) continue
      p.watching = null
      tell(p.ws, { type: 'endedWatch', id: stream.id })
    }
    broadcast()
  }
  function watch(player, id) {
    if (id !== null && typeof id !== 'string') return
    const stream = streams.get(id)
    if (player.offer || player.queue || !stream) {
      if (id) tell(player.ws, { type: 'endedWatch', id })
      else player.watching = null
    } else {
      player.watching = stream
      tell(player.ws, stream.frame)
    }
    broadcast()
  }
  function publish(seat, data) {
    const stream = seat.stream
    if (!stream || data.length > 512) return
    let msg
    try {
      msg = JSON.parse(data)
    } catch {
      return
    }
    if (msg?.type === 'private') return stopStream(seat)
    if (!seat.host || !seat.peer.ws || msg?.type !== 'position') return
    const { board, turn, result, round } = msg
    if (
      typeof board !== 'string' ||
      !/^[prnbqkPRNBQK.]{64}$/.test(board) ||
      !['w', 'b'].includes(turn) ||
      !['w', 'b', 'draw', null].includes(result) ||
      !Number.isSafeInteger(round) ||
      round < 1
    )
      return
    const first = !stream.frame
    stream.frame = { type: 'position', id: stream.id, board, turn, round, result }
    if (first) {
      streams.set(stream.id, stream)
      broadcast()
    }
    for (const p of players.values()) if (p.watching === stream) tell(p.ws, stream.frame)
  }

  // Issue two different, unlisted seat credentials. A relay can only forward
  // encrypted packets to its paired seat and never receives either private key.
  function pair(offer, allowWatch) {
    clearTimeout(offer.timer)
    const people = [offer.from, offer.to]
    if (randomInt(2)) people.reverse()
    const seats = [{ ticket: token() }, { ticket: token() }]
    if (offer.share && allowWatch === true) {
      seats[0].stream = seats[1].stream = {
        id: randomBytes(12).toString('hex'),
        names: people.map((p) => p.info.name),
      }
    }
    for (const [i, p] of people.entries()) {
      players.delete(p.id)
      p.offer = null
      const seat = seats[i]
      seat.owner = p.identity?.id
      seat.host = i === 0
      seat.peer = seats[1 - i]
      tickets.set(seat.ticket, seat)
      seat.timer = setTimeout(() => expire(seat), reconnectMs).unref()
      tell(p.ws, {
        type: 'match',
        share: !!seat.stream,
        ticket: seat.ticket,
        host: i === 0,
        peer: people[1 - i].key,
        opponent: people[1 - i].info.name,
        opponentRank: people[1 - i].info.customRank,
        opponentFounder: people[1 - i].info.founder,
        opponentDragon: people[1 - i].info.dragon,
        opponentSpecials: people[1 - i].info.specials,
        name: p.info.name,
        minutes: offer.minutes,
      })
      p.ws.close(1000)
    }
    broadcast()
  }

  function expire(seat) {
    stopStream(seat)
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
    ws.denied = () =>
      community?.ops?.blocked(seat?.player?.identity?.id || seat?.owner || player?.identity?.id)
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
        if (seat.managed) return contest.disconnected(seat, code === 4002)
        seat.ws = null
        broadcast()
        stopStream(seat)
        if (code === 4002) expire(seat)
        else seat.timer = setTimeout(() => expire(seat), reconnectMs).unref()
      }
    })
    ws.on('message', (data, binary) => {
      const now = Date.now()
      allowance = Math.min(45, allowance + (now - last) / 125) - 1
      last = now
      if (allowance < 0) return ws.close(1008)
      if ((seat || player) && ws.denied()) return ws.close(4003)
      if (seat) {
        if (seat.managed) {
          if (seat.ws !== ws || binary || data.length > 512) return
          try {
            contest.command(seat, JSON.parse(data))
          } catch {
            ws.close(1008)
          }
          return
        }
        if (seat.ws === ws && !binary) return publish(seat, data)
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
            if (ws.denied()) return ws.close(4003)
            if (seat.managed) return contest.connected(seat, ws)
            clearTimeout(seat.timer)
            seat.ws?.close(4001)
            seat.ws = ws
            return tell(ws, { type: 'ready', share: !!seat.stream })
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
          player.identity = community?.identify(msg)
          player.founder = player.identity?.registered && community?.ops?.isFounder?.(player.identity.id)
          if (ws.denied()) return ws.close(4003)
          players.set(id, player)
          tell(ws, { type: 'joined', id, alias: player.alias })
          return presence(player, msg)
        }
        if (!players.has(player.id)) return
        if (msg.type === 'leaders' && community)
          return tell(ws, community.leaders(player.identity?.id, msg.page))
        if (msg.type === 'friend' && player.identity) {
          if (!community.edit(player, msg, players.get(msg.target))) tell(ws, { type: 'friendError' })
          return broadcast()
        }
        if (msg.type === 'queue' || msg.type === 'unqueue') return contest.enqueue(player, msg)
        if (msg.type === 'watch') return watch(player, msg.id)
        if (msg.type === 'presence') return presence(player, msg)
        if (msg.type === 'challenge') return challenge(player, msg)
        const offer = player.offer
        if (!offer || offer.id !== msg.id) return
        if (msg.type === 'cancel') cancel(offer, offer.from === player ? 'cancelled' : 'declined')
        if (msg.type === 'accept' && offer.to === player) pair(offer, msg.share)
      } catch {
        ws.close(1008)
      }
    })
  })

  const timer = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!ws.alive || ws.denied()) ws.terminate()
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
    clearInterval(timerGames)
    clearInterval(timer)
    clearTimeout(listing)
    for (const seat of tickets.values()) clearTimeout(seat.timer)
    sockets.close()
  })
  return () => {
    for (const ws of sockets.clients) ws.terminate()
  }
}
