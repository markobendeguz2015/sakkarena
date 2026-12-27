import { isDesign } from './avatar.js'
import { progress, recordResult, undoResult, solveDaily } from './progress.js'
import { chosenSet } from './piece-sets.js'

export const avatars = ['n', 'q', 'r', 'b', 'k', 'p']

export const initialRating = 350
export const engineRatings = [300, 600, 1000, 1500]
export function rating(value) {
  return Number.isInteger(value) && value >= 0 && value <= 4000 ? value : initialRating
}

export function eloChange(own, opponent, result) {
  const expected = 1 / (1 + 10 ** ((opponent - own) / 400))
  const points = 32 * (result - expected)
  return Math.sign(points) * Math.round(Math.abs(points))
}

export function playerName(value) {
  if (typeof value !== 'string') return ''
  return value
    .normalize()
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, 20)
}

function counter(n) {
  return Number.isSafeInteger(n) && n >= 0 ? n : 0
}

// Never fetch a URL supplied by another player. Only the small JPEG thumbnail
// created by the editor, a validated design or a local chess piece can be used as an avatar.
export function profile(data, fallback = 'n', arena = false, owned = []) {
  const avatar = data?.avatar
  const wins = counter(data?.wins)
  const pinned = chosenSet(data?.pieceSet, wins, arena, owned)
  const photo =
    typeof avatar === 'string' &&
    avatar.length <= 20000 &&
    /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(avatar)
  return {
    name: playerName(data?.name),
    avatar: avatars.includes(avatar) || isDesign(avatar) || photo ? avatar : fallback,
    wins,
    ...(data?.progress && { progress: progress(data.progress) }),
    ...(owned.length && { owned }),
    ...(arena && { arena: true }),
    ...(pinned && { pieceSet: pinned.id }),
    losses: counter(data?.losses),
    rating: rating(data?.rating),
  }
}

export function profiles(saved) {
  return {
    player: profile(saved?.player),
    local: profile(saved?.local, 'q'),
    computer: profile(saved?.computer, 'bot'),
  }
}

// The receipt travels with the saved game. Replaying a position, reconnecting
// or receiving duplicate packets must never count a result twice.
export function score(players, match) {
  const { mode, side } = match.options
  const outcome = match.over ? match.winner || 'draw' : null
  if (outcome === match.counted) return false
  function adjust(color, amount) {
    if (!color || color === 'draw') return
    const won = color === side
    const ours = won ? 'wins' : 'losses'
    players.player[ours] = Math.max(0, players.player[ours] + amount)
    if (mode !== 'online') {
      const theirs = won ? 'losses' : 'wins'
      players[mode][theirs] = Math.max(0, players[mode][theirs] + amount)
    }
    // Undoing a win also undoes any unlock that depended on it.
    const winner = won ? players.player : players[mode]
    if (
      amount < 0 &&
      winner?.pieceSet &&
      !chosenSet(winner.pieceSet, winner.wins, winner.arena, winner.owned)
    )
      delete winner.pieceSet
  }
  if (match.counted) {
    undoResult(players.player, match.rewardUndo?.player)
    if (mode === 'local') undoResult(players.local, match.rewardUndo?.local)
    delete match.rewardUndo
  }
  adjust(match.counted, -1)
  adjust(outcome, 1)
  // Revert the exact previous award on undo, even after a reload.
  const own = players.player.rating - match.ratingDelta
  const opponent =
    mode === 'computer'
      ? engineRatings[match.options.level]
      : mode === 'online'
        ? rating(match.rivalRating)
        : players.local.rating + match.ratingDelta
  const result = outcome === 'draw' ? 0.5 : Number(outcome === side)
  const raw = outcome ? eloChange(own, opponent, result) : 0
  const allowed = mode === 'computer' ? raw : Math.max(opponent - 4000, Math.min(opponent, raw))
  const change = Math.max(-own, Math.min(4000 - own, allowed))
  match.ratingDelta = change
  match.counted = outcome
  players.player.rating = own + change
  if (mode === 'local') players.local.rating = opponent - change
  if (outcome) {
    match.rewardUndo = { player: recordResult(players.player, own, outcome === side) }
    if (outcome === side && match.game?.isCheckmate() && !match.timeout) {
      const p = players.player.progress
      p.mates = (p.mates || 0) + 1
      if (mode === 'computer') solveDaily(players.player)
    }
    if (mode === 'local')
      match.rewardUndo.local = recordResult(players.local, opponent, outcome !== 'draw' && outcome !== side)
  }
  return true
}

export async function thumbnail(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)
    throw new Error('Legfeljebb 10 MB-os JPG-, PNG- vagy WebP-képet válassz.')
  const photo = new Image()
  photo.src = URL.createObjectURL(file)
  try {
    await photo.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d')
    const { naturalWidth: w, naturalHeight: h } = photo
    const size = Math.min(w, h)
    ctx.fillStyle = '#36274c'
    ctx.fillRect(0, 0, 128, 128)
    ctx.drawImage(photo, (w - size) / 2, (h - size) / 2, size, size, 0, 0, 128, 128)
    for (const quality of [0.86, 0.7, 0.5, 0.3]) {
      const result = canvas.toDataURL('image/jpeg', quality)
      if (result.length <= 20000) return result
    }
    throw new Error('A kép túl nagy.')
  } finally {
    URL.revokeObjectURL(photo.src)
  }
}
