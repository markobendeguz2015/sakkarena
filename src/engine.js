import { hillChoices } from './academy.js'
export const levels = [
  { name: 'Kezdő' },
  { name: 'Középhaladó', skill: 0, limit: 'depth 4' },
  { name: 'Haladó', skill: 8, limit: 'depth 9' },
  { name: 'Mester', skill: 20, limit: 'movetime 1200' },
]

const values = { p: 1, n: 3, b: 3, r: 5, q: 9 }
function beginner(moves) {
  // A novice notices some opportunities but often overlooks threats.
  const score = (m) =>
    m.san.endsWith('#')
      ? 100
      : Math.random() * 5 +
        (values[m.captured] || 0) * 0.62 +
        (values[m.promotion] || 0) * 0.4 +
        (m.san.endsWith('+') ? 0.6 : 0) +
        (/[de][45]/.test(m.to) ? 0.65 : 0)
  return moves.map((move) => ({ move, score: score(move) })).sort((a, b) => b.score - a.score)[0].move
}

// Only one request can own the worker. Discard its search on undo, new game
// or a change of level, including during WebAssembly initialization.
export class Engine {
  worker = null
  pending = null

  cancel() {
    if (!this.pending) return
    clearTimeout(this.pending.timer)
    if (this.pending.searching) this.dispose()
    this.pending = null
  }

  dispose() {
    this.worker?.terminate()
    this.worker = null
  }

  choose(game, history, level, callback, hint = false, hill = false) {
    this.cancel()
    const moves = game.moves({ verbose: true })
    if (!moves.length) return
    const request = (this.pending = {})
    const start = performance.now()
    const finish = (move, fallback = false) => {
      if (this.pending !== request) return
      clearTimeout(request.timer)
      request.searching = false
      request.timer = setTimeout(
        () => {
          this.pending = null
          callback(move, fallback)
        },
        Math.max(0, (hint ? 120 : 620) - (performance.now() - start)),
      )
    }
    const fail = () => {
      if (this.pending !== request || !request.searching) return
      this.dispose()
      finish(beginner(moves), true)
    }
    if (hill) {
      const choices = hillChoices(game,moves)
      const best = choices[0].score
      if (Math.abs(best) === 10000 || level === 0) return finish(choices[0].move)
      const shortlist = choices.filter(c=>c.score >= best - [0,140,85,55][level])
      if (shortlist.length === 1) return finish(shortlist[0].move)
      moves.splice(0,moves.length,...shortlist.map(c=>c.move))
    }
    if (level === 0) return finish(beginner(moves))

    const { skill, limit } = levels[level]
    request.searching = true
    request.timer = setTimeout(fail, 15000)
    try {
      const fresh = !this.worker
      const worker = (this.worker ??= new Worker(
        new URL('../vendor/stockfish/stockfish-18-lite-single.js', import.meta.url),
      ))
      const send = (command) => worker.postMessage(command)
      const search = () => {
        send('setoption name Skill Level value ' + skill)
        send('setoption name UCI_Chess960 value ' + Boolean(game.start960))
        send('position ' + (game.start960 ? 'fen ' + game.start960 : 'startpos') + ' moves ' + history.map((m) => m.lan).join(' '))
        send('go ' + (hint ? 'movetime 440' : limit) + (hill ? ' searchmoves '+moves.map(m=>m.lan).join(' ') : ''))
      }
      worker.onerror = fail
      worker.onmessage = ({ data }) => {
        if (this.pending !== request || !request.searching) return
        if (data === 'uciok') {
          send('setoption name Hash value 16')
          send('isready')
        } else if (data === 'readyok') search()
        else if (data.startsWith('bestmove ')) {
          const move = moves.find((m) => m.lan === data.split(' ')[1])
          if (move) finish(move)
          else fail()
        }
      }
      if (fresh) send('uci')
      else search()
    } catch {
      fail()
    }
  }
}
