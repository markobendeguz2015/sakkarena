import { Chess } from '../vendor/chess.js'

export const bosses = [
  { name: 'Fagyőr', level: 1, set: 'glacier', chests: 1 },
  { name: 'Lávakirály', level: 2, set: 'sunforge', chests: 2 },
  { name: 'Árnycsászár', level: 3, set: 'phantom', chests: 3 },
]

// Scharnagl numbering, including the classical position at 518.
export function backRank(id) {
  if (!Number.isInteger(id) || id < 0 || id >= 960) throw new RangeError('Érvénytelen sakk960 állás')
  const row = Array(8).fill('')
  row[(id % 4) * 2 + 1] = 'B'
  row[Math.floor(id / 4) % 4 * 2] = 'B'
  const empty = () => row.flatMap((p, i) => p ? [] : [i])
  row[empty()[Math.floor(id / 16) % 6]] = 'Q'
  const files = empty()
  let pair = Math.floor(id / 96)
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 5; j++)
      if (pair-- === 0) row[files[i]] = row[files[j]] = 'N'
  empty().forEach((file, i) => row[file] = 'RKR'[i])
  return row.join('')
}

export function positionFor(id, fen) {
  if (id === undefined) return new Chess(fen)
  const rank = backRank(id)
  const start = rank.toLowerCase() + '/pppppppp/8/8/8/8/PPPPPPPP/' + rank + ' w KQkq - 0 1'
  const game = new Chess(fen || start)
  game.enable960(rank.indexOf('R'), rank.lastIndexOf('R'))
  game.start960 = start
  game.setHeader('Variant', 'Chess960')
  return game
}
