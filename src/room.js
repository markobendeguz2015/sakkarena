import { other } from './game.js'

// 40 random bits. O, I, 0 and 1 are deliberately left out for dictation.
const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export function generateCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(bytes, (n) => alphabet[n % alphabet.length]).join('')
}

export function parseCode(text) {
  const code = text.toUpperCase().replace(/[\s–-]/g, '')
  return code.length === 8 && [...code].every((c) => alphabet.includes(c)) ? code : null
}

export const displayCode = (code) => code.slice(0, 4) + '–' + code.slice(4)

// Alternating turns mean that one device can be ahead by at most one ply.
// Repeating the latest move on each heartbeat makes lost packets harmless.
// Only the opponent can advance our game, and only from our exact position.
export function snapshot(match) {
  const last = match.history.at(-1)
  return {
    side: match.options.side,
    ply: match.history.length,
    move: last?.lan,
    before: last?.before,
    minutes: match.options.minutes,
    time: Math.floor(match.times[match.options.side]),
  }
}

export function receiveTurn(match, state, resuming = false) {
  const peer = other(match.options.side)
  const count = match.history.length
  if (
    state.side !== peer ||
    !Number.isSafeInteger(state.ply) ||
    state.ply < 0 ||
    !Number.isSafeInteger(state.time) ||
    state.time < 0 ||
    (match.limit && state.time > match.limit)
  )
    return 'invalid'
  if (state.ply < count) return 'behind'
  if ((state.minutes ?? 0) !== match.options.minutes) return 'conflict'
  const expired = match.limit > 0 && state.time === match.limit
  if (state.ply === count) {
    const last = match.history.at(-1)
    if (state.move !== last?.lan || state.before !== last?.before) return 'conflict'
    if (match.over) return 'same'
    if (expired && (!count || match.game.turn() !== peer)) return 'invalid'
    // Delayed heartbeats must not wind a running clock back. After a
    // disconnect, rebase on the peer's reading to exclude the pause.
    match.times[peer] = resuming ? state.time : Math.max(match.times[peer], state.time)
    if (expired) {
      match.review = null
      return 'timeout'
    }
    return 'same'
  }
  if (state.ply !== count + 1 || state.before !== match.game.fen()) return 'conflict'
  if (match.game.turn() !== peer || match.over || expired) return 'invalid'
  const move = match.game.moves({ verbose: true }).find((m) => m.lan === state.move)
  if (!move) return 'invalid'
  match.play(move)
  match.times[peer] = state.time
  return 'played'
}
