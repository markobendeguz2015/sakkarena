export const avatars = ['n', 'q', 'r', 'b', 'k', 'p']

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
// created by the editor or a local chess piece can be used as an avatar.
export function profile(data, fallback = 'n') {
  const avatar = data?.avatar
  const photo =
    typeof avatar === 'string' &&
    avatar.length <= 20000 &&
    /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(avatar)
  return {
    name: playerName(data?.name),
    avatar: avatars.includes(avatar) || photo ? avatar : fallback,
    wins: counter(data?.wins),
    losses: counter(data?.losses),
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
  const winner = match.winner
  if (winner === match.counted) return false
  function adjust(color, amount) {
    if (!color) return
    const won = color === side
    const ours = won ? 'wins' : 'losses'
    players.player[ours] = Math.max(0, players.player[ours] + amount)
    if (mode === 'online') return
    const theirs = won ? 'losses' : 'wins'
    players[mode][theirs] = Math.max(0, players[mode][theirs] + amount)
  }
  adjust(match.counted, -1)
  adjust(winner, 1)
  match.counted = winner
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
