import { randomBytes, randomInt } from 'node:crypto'
import { Match, other, timeControls } from '../src/game.js'

const sizes = [4, 8, 16]
const shuffle = (items) => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}
const waitingMs = 60000
const intermission = 8000
const info = (p) => ({
  name: p.info.name,
  avatar: p.info.avatar,
  rating: p.info.rating,
  ...p.stats,
  founder: p.info.founder,
  customRank: p.info.customRank,
})
const sideOf = (s) => (s.game.seats[0] === s ? 'w' : 'b')

// Quick games and tournaments are refereed here. The relay for challenges
// and private rooms does not participate in matchmaking or the standings.
export function competition({ players, tickets, community, tell, broadcast, now = Date.now }) {
  const seats = new Set(),
    games = new Set()
  const queued = () => Array.from(players.values()).filter((p) => p.queue)
  const points = (p) => (p.identity?.registered ? community.points(p.identity.id) : p.info.rating)
  const same = (a, b) => a === b || (!!a.identity && a.identity.id === b.identity?.id)
  const active = (p) =>
    [...seats].some(
      (s) => !s.left && (!s.game.done || s.waiting || s.stage === 'replay') && same(s.player, p),
    )
  const counts = () =>
    sizes.map((size) => queued().filter((p) => p.queue.size === size && !p.queue.event).length)

  function enqueue(p, msg) {
    if (msg.type === 'unqueue') {
      p.queue = null
      tell(p.ws, { type: 'queue' })
      broadcast()
      return
    }
    const event = msg.event ? community?.ops?.tournament() : null
    if (
      msg.event &&
      (!event || msg.event !== event.id || msg.size !== event.size || !p.identity?.registered)
    )
      return tell(p.ws, { type: 'queue', error: true })
    const size = msg.size
    const minutes = size ? 5 : msg.minutes
    if (
      p.queue ||
      !p.visible ||
      p.busy ||
      p.watching ||
      p.offer ||
      (size !== 0 && !sizes.includes(size)) ||
      !minutes ||
      !timeControls.includes(minutes) ||
      active(p) ||
      queued().some((q) => same(q, p))
    )
      return tell(p.ws, { type: 'queue', error: true })
    p.queue = { event: event?.id, size, minutes, since: now(), points: points(p) }
    tell(p.ws, { type: 'queue', event: event?.id, size, minutes, points: p.queue.points })
    if (size) {
      const pool = queued().filter((q) => q.queue.size === size && q.queue.event === event?.id)
      if (pool.length === size) {
        if (event) community.ops.start()
        launch(shuffle(pool), { size, round: 1, event })
      }
    } else search()
    broadcast()
  }
  function search() {
    const pool = queued()
      .filter((p) => !p.queue.size)
      .sort((a, b) => a.queue.since - b.queue.since)
    for (const a of pool) {
      if (!a.queue) continue
      const diff = (b) => Math.abs(a.queue.points - b.queue.points)
      const range = 100 + 100 * Math.floor((now() - a.queue.since) / 10000)
      const closest = pool
        .filter((b) => b.queue && b !== a && b.queue.minutes === a.queue.minutes && diff(b) <= range)
        .sort((b, c) => diff(b) - diff(c))[0]
      if (closest) launch(shuffle([a, closest]))
    }
  }
  function launch(group, cup) {
    const members = group.map((p) => {
      const s = {
        managed: true,
        ticket: randomBytes(32).toString('base64url'),
        minutes: p.queue.minutes,
        player: { info: p.info, identity: p.identity, stats: p.stats },
        until: now() + waitingMs,
        round: 0,
        cup,
      }
      seats.add(s)
      tickets.set(s.ticket, s)
      players.delete(p.id)
      return s
    })
    start(members, cup)
    for (const [i, s] of members.entries()) {
      const p = group[i]
      tell(p.ws, {
        type: 'match',
        managed: true,
        ticket: s.ticket,
        minutes: s.minutes,
        host: i % 2 === 0,
        name: p.info.name,
        opponent: s.peer.player.info.name,
        size: cup?.size || 0,
      })
      p.ws.close(1000)
    }
    broadcast()
  }
  function start(members, cup) {
    if (cup) {
      cup.members = members
      cup.matches = []
      cup.next = 0
    }
    for (let i = 0; i < members.length; i += 2) {
      const pair = members.slice(i, i + 2)
      const match = new Match()
      match.options.minutes = pair[0].minutes
      const game = {
        durations: [[], []],
        previous: [0, 0],
        seats: pair,
        match,
        cup,
        offered: null,
        started: 0,
        done: false,
      }
      if (cup) cup.matches.push(game)
      games.add(game)
      for (const [j, s] of pair.entries()) {
        s.game = game
        s.peer = pair[1 - j]
        s.round++
        s.lastDraw = -1
        s.requested = s.waiting = false
        s.award = null
        s.stage = ''
      }
      if (pair.every((s) => s.ws)) game.started = now()
    }
    for (const s of members) state(s)
  }
  function state(s) {
    if (!s.ws || s.left) return
    const { game, peer, cup } = s
    const m = game.match
    const rated = game.seats.every((t) => t.player.identity?.registered)
    tell(s.ws, {
      type: 'board',
      round: s.round,
      side: sideOf(s),
      minutes: s.minutes,
      opponent: info(peer.player),
      ready: !!game.started,
      connected: !!peer.ws && !peer.left,
      moves: m.history.map((move) => move.lan),
      times: m.times,
      ending: m.ending,
      draw: game.offered,
      requested: s.requested,
      offered: peer.requested,
      award: s.award,
      rated,
      stage: s.stage,
      roundSize: cup?.members.length,
      bracket: cup?.matches.map((g) => ({
        names: g.seats.map((t) => t.player.info.name),
        winner: g.winner?.player.info.name,
      })),
    })
  }
  function notify(g) {
    for (const s of g.seats) state(s)
  }
  function finish(g) {
    if (g.done) return
    g.done = true
    broadcast()
    const { match: m, cup, seats: pair } = g
    g.offered = null
    const winner = m.winner
    g.winner = winner ? pair[winner === 'w' ? 0 : 1] : null
    if (m.history.length >= 2 && community) {
      g.points = pair.map(s => points(s.player))
      community.review?.(g)
      const awards = community.score(pair[0].player, pair[1].player, winner)
      if (awards) [pair[0].award, pair[1].award] = awards
    }
    if (!cup) return notify(g)
    if (!winner) {
      for (const s of pair) s.stage = 'replay'
      g.replay = now() + intermission
    } else {
      const final = cup.members.length === 2
      if (final && cup.event) community.ops.champion(g.winner.player.identity.id, cup.event)
      for (const s of pair) {
        s.waiting = !final && s === g.winner
        s.stage = s === g.winner ? (final ? 'champion' : 'advance') : 'out'
      }
      if (!final && cup.matches.every((match) => match.winner)) cup.next = now() + intermission
    }
    for (const s of cup.members) state(s)
  }
  function clock(g) {
    if (g.done || !g.started) return
    const m = g.match,
      side = m.game.turn(),
      time = now()
    m.times[side] = Math.min(m.limit, m.times[side] + Math.max(0, time - g.started))
    g.started = time
    if (m.timeout) finish(g)
  }
  function command(s, msg) {
    const g = s.game
    clock(g)
    if (msg.round !== s.round || s.left) return state(s)
    const m = g.match,
      side = sideOf(s)
    if (g.done) {
      if (
        !s.cup &&
        msg.type === 'again' &&
        !s.peer.left &&
        !g.seats.some((t) => active(t.player) || queued().some((p) => same(p, t.player)))
      ) {
        s.requested = true
        if (s.peer.requested) return start([...g.seats].reverse())
        notify(g)
      }
      return
    }
    if (!g.started || msg.ply !== m.history.length) return state(s)
    switch (msg.type) {
      case 'move': {
        if (
          m.game.turn() !== side ||
          typeof msg.move !== 'string' ||
          !/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(msg.move)
        )
          return state(s)
        const move = m.game.moves({ verbose: true }).find((x) => x.lan === msg.move)
        if (!move) return state(s)
        const index = side === 'w' ? 0 : 1
        g.durations[index].push(m.times[side] - g.previous[index])
        g.previous[index] = m.times[side]
        m.history.push(m.game.move(move))
        g.offered = null
        break
      }
      case 'resign':
        m.ending = side
        break
      case 'draw':
        if (g.offered || s.lastDraw === msg.ply) return state(s)
        s.lastDraw = msg.ply
        g.offered = side
        break
      case 'acceptDraw':
      case 'rejectDraw':
        if (g.offered !== other(side)) return state(s)
        g.offered = null
        if (msg.type === 'acceptDraw') m.ending = 'draw'
        break
      default:
        return
    }
    if (m.over) finish(g)
    else notify(g)
  }
  function connected(s, ws) {
    s.ws?.close(4001)
    s.ws = ws
    const g = s.game
    clock(g)
    if (!g.started && s.peer.ws && !g.done) g.started = now()
    notify(g)
    broadcast()
  }
  function leave(s) {
    if (s.left) return
    s.left = true
    tickets.delete(s.ticket)
    seats.delete(s)
    const g = s.game
    clock(g)
    if (!g.done) {
      g.match.ending = sideOf(s)
      finish(g)
    } else state(s.peer)
    broadcast()
  }
  function disconnected(s, quit) {
    s.ws = null
    s.until = now() + waitingMs
    if (quit) leave(s)
    else state(s.peer)
    broadcast()
  }
  function tick() {
    for (const p of queued())
      if (p.queue.event && p.queue.event !== community?.ops?.tournament()?.id)
        enqueue(p, { type: 'unqueue' })
    search()
    for (const s of seats) if (!s.ws && s.until <= now()) leave(s)
    for (const g of games) {
      clock(g)
      if (!g.done) continue
      if (g.replay) {
        if (now() < g.replay) continue
        const pair = [...g.seats].reverse()
        const cup = g.cup
        const index = cup.matches.indexOf(g)
        start(pair)
        const next = pair[0].game
        next.cup = cup
        cup.matches[index] = next
        for (const s of pair) s.cup = cup
        notify(next)
      }
      games.delete(g)
    }
    const cups = new Set([...seats].map((s) => s.cup).filter(Boolean))
    for (const cup of cups) {
      if (!cup.next || cup.next > now()) continue
      cup.round++
      const winners = cup.matches.map((g) => g.winner)
      start(winners, cup)
    }
    for (const g of games) {
      if (g.done) continue
      const quit = g.seats.find((s) => s.left)
      if (quit) {
        g.match.ending = sideOf(quit)
        finish(g)
      }
    }
  }
  return {
    event: () => {
      const event = community?.ops?.tournament()
      if (event)
        return {
          id: event.id,
          name: event.name,
          prize: event.prize.label,
          size: event.size,
          count: queued().filter((p) => p.queue.event === event.id).length,
        }
    },
    enqueue,
    counts,
    command,
    connected,
    disconnected,
    tick,
    active,
    online: (id) => [...seats].some((s) => s.ws && s.player.identity?.id === id),
  }
}
