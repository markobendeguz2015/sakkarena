import { arenaSocket } from './arena-wire.js'
import { Match } from './game.js'
import { profile } from './profile.js'

// A seat ticket resumes only its own board. Moves, clocks, pairings and the
// independent online rating come from the server, including after reload.
export class CompetitionGame {
  status = 'connecting'
  stopped = false
  pending = false
  constructor(match, seat, changed) {
    this.match = match
    this.seat = seat
    this.changed = changed
    seat.round ??= 1
  }
  get ready() {
    return this.status === 'ready'
  }
  get supportsRematch() {
    return !this.seat.size && this.board?.connected
  }
  start() {
    if (this.stopped) return
    const ws = (this.socket = arenaSocket())
    ws.onopen = () => ws.send(JSON.stringify({ type: 'play', ticket: this.seat.ticket }))
    ws.onmessage = ({ data }) => {
      if (this.stopped) return
      const msg = JSON.parse(data)
      if (msg.type === 'board') this.receive(msg)
    }
    ws.onclose = ({ code }) => {
      if (this.stopped) return
      this.pending = false
      this.stopped = code === 4001 || code === 1008
      this.status = this.stopped ? 'left' : 'reconnecting'
      this.changed()
      if (!this.stopped) this.retry = setTimeout(() => this.start(), 1500)
    }
  }
  receive(msg) {
    const fresh = msg.round !== this.seat.round
    const old = this.match
    const wasOver = old.over
    const count = fresh ? 0 : old.history.length
    const moved = msg.moves.length > count
    const incoming = this.board?.draw
    const initial = !this.board || fresh
    const m = fresh ? new Match() : old
    if (initial)
      m.options = {
        ...old.options,
        minutes: msg.minutes,
        side: msg.side,
        flip: fresh ? msg.side === 'b' : old.options.flip,
      }
    if (fresh || count > msg.moves.length || m.history.some((move, i) => move.lan !== msg.moves[i])) {
      m.game.reset()
      m.history = []
    }
    while (m.history.length < msg.moves.length) m.history.push(m.game.move(msg.moves[m.history.length]))
    m.times = msg.times
    m.started = performance.now()
    m.ending = msg.ending
    if (moved || m.over) m.review = null
    this.match = m
    this.seat.round = msg.round
    this.seat.host = msg.side === 'w'
    this.seat.opponent = msg.opponent.name
    this.seat.requested = msg.requested
    this.remoteProfile = profile(msg.opponent)
    this.remoteProfile.customRank = msg.opponent.customRank
    if (msg.opponent.founder) this.remoteProfile.founder = true
    m.rivalRating ??= this.remoteProfile.rating
    this.board = msg
    if (incoming === msg.side && !msg.draw && !moved && !initial) this.seat.declined = msg.moves.length
    if (fresh) delete this.seat.declined
    this.drawBy = msg.draw
    this.offered = msg.offered
    this.status = msg.ready ? 'ready' : 'joining'
    this.pending = false
    if (fresh) this.changed(null, 'rematch')
    if (m.over && (fresh || !wasOver)) return this.changed(moved ? m.history.at(-1) : null, 'complete')
    if (moved) return this.changed(m.history.at(-1))
    if (this.drawBy !== incoming && !m.over && (incoming || this.drawBy)) return this.changed(null, 'draw')
    this.changed(null, m.over ? 'competition' : '')
  }
  action(type, move) {
    if (!this.ready || this.socket.readyState !== WebSocket.OPEN) return
    this.socket.send(JSON.stringify({ type, round: this.seat.round, ply: this.match.history.length, move }))
    if (type === 'move') this.pending = true
  }
  requestRematch() {
    this.action('again')
  }
  setProfile(player) {
    this.match.startRating ??= player.rating
  }
  sync() {}
  heartbeat() {}
  stop(leave) {
    this.stopped = true
    clearTimeout(this.retry)
    this.socket?.close(leave ? 4002 : 1000)
  }
}

export function competitionSummary(room, element) {
  if (!element || !room?.board) return
  const { award, stage, bracket, roundSize, rated } = room.board
  const labels = {
    advance: 'Továbbjutottál! A következő forduló hamarosan indul.',
    champion: 'Megnyerted a versenyt!',
    out: 'Számodra véget ért a verseny.',
    replay: 'Döntetlen. Újrajátszás fordított színekkel.',
  }
  element.replaceChildren()
  function line(text) {
    const el = document.createElement('div')
    el.textContent = text
    element.append(el)
  }
  if (bracket) {
    line(
      (roundSize === 2
        ? 'Döntő'
        : roundSize === 4
          ? 'Elődöntő'
          : roundSize === 8
            ? 'Negyeddöntő'
            : 'Nyolcaddöntő') +
        ' · ' +
        room.seat.size +
        ' fős verseny',
    )
    if (stage) line(labels[stage])
    for (const row of bracket) line(row.names.join(' – ') + (row.winner ? ' · ✓ ' + row.winner : ''))
  }
  if (award) line('Online Élő · ' + award.points + ' (' + (award.delta > 0 ? '+' : '') + award.delta + ')')
  else if (rated && !room.match.over)
    line('Rangsorolt parti · Az online pontszám mindkét fél első lépése után változhat.')
  else line('A parti nem számít bele az ArénaListába.')
}
