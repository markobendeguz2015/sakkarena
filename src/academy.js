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

export const summit = ['d4','e4','d5','e5']
export const reachesHill = move => move?.piece === 'k' && summit.includes(move.to)

// Scores are in centipawns. A legal arrival wins immediately, even without check.
export function hillChoices(game, moves = game.moves({verbose:true})) {
  const values = { p:100,n:320,b:330,r:500,q:900,k:0 }
  const distance = sq => Math.max(Math.abs(sq.charCodeAt(0)-100.5),Math.abs(Number(sq[1])-4.5))
  const rival = game.turn()==='w'?'b':'w'
  const king = game.board().flat().find(p=>p?.color===rival && p.type==='k')
  const near = distance(king.square) < 2
  return moves.map(move=>{
    if (reachesHill(move) || move.san.endsWith('#')) return {move,score:10000}
    const next = new Chess(move.after)
    if (near && next.moves({square:king.square,verbose:true}).some(reachesHill)) return {move,score:-10000}
    let score = (values[move.captured] || 0) + (move.promotion ? values[move.promotion]-100 : 0)
    if (next.isAttacked(move.to,rival)) score -= values[move.promotion || move.piece]
    if (move.piece==='k') score += (distance(move.from)-distance(move.to))*125
    for (const sq of summit) {
      if (next.isAttacked(sq,move.color)) score+=18
      if (next.isAttacked(sq,rival)) score-=18
    }
    if (move.san.endsWith('+')) score+=35
    return {move,score}
  }).sort((a,b)=>b.score-a.score)
}
