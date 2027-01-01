import { Chess } from '../vendor/chess.js'
import { hillChoices, reachesHill } from './academy.js'
// The scores are relative to the player about to move. A positive mate
// score means that player can force mate. Keep mates separate from pawns.
export function readScore(info) {
  const score = /\bscore (cp|mate) (-?\d+)\b/.exec(info)
  if (!score || /\b(upperbound|lowerbound)\b/.test(info)) return null
  const evaluation = score[1] === 'mate' ? { mate: Number(score[2]) } : { cp: Number(score[2]) }
  const line = info.split(' pv ')[1]?.trim().split(/\s+/).slice(0, 4)
  if (line?.every((m) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))) evaluation.line = line
  return evaluation
}

export function classify(move, before, after) {
  const best = before.best
  const exact = move.lan === best
  let loss = 0
  let reason = ''
  if (move.san.endsWith('#')) reason = 'Ez a lépés mattot adott.'
  else if (exact) reason = 'A Stockfish is ezt a lépést választotta.'
  else if (before.mate > 0 && !(after.mate < 0)) {
    loss = Infinity
    reason = 'Kimaradt egy kényszerített matt. Nézd meg a javasolt folytatást.'
  } else if (after.mate > 0 && !(before.mate < 0)) {
    loss = Infinity
    reason =
      after.mate === 1
        ? 'Az ellenfél egy lépésben mattot adhatott.'
        : 'Az ellenfél ' + after.mate + ' lépésben mattot adhatott.'
    if (after.best) reason += ' A veszélyes válasz a ' + notation(after.best) + ' lépés.'
  } else if (before.cp !== undefined && after.cp !== undefined) {
    // The opponent's score has the opposite sign. Each position is
    // searched once, so a long game still takes only one search per ply.
    loss = Math.max(0, before.cp + after.cp)
    if (loss >= 50)
      reason =
        'A lépéssel körülbelül ' +
        (loss / 100).toLocaleString('hu-HU', { maximumFractionDigits: 2 }) +
        ' gyalognyit romlott az állás.'
  }
  const label =
    loss >= 250
      ? 'Nagy hiba'
      : loss >= 100
        ? 'Hiba'
        : loss >= 50
          ? 'Pontatlanság'
          : exact
            ? 'Legjobb lépés'
            : 'Jó lépés'
  const continuation = before.line?.[0] === best ? before.line.slice(1).map(notation) : []
  return {
    move,
    best,
    label,
    loss,
    continuation,
    reason: reason || 'A motor nem talált jelentős hibát ebben a lépésben.',
  }
}

export function notation(lan) {
  const promotion = { q: 'V', r: 'B', n: 'H', b: 'F' }
  return lan.slice(0, 2) + '–' + lan.slice(2, 4) + (promotion[lan[4]] || '')
}

// A dedicated, short-lived worker is created only by an explicit review
// request. Closing the review cancels it, independently of the playing AI.
export function accuracy(entries, side) {
  const turns = entries.filter(e => e.move.color === side)
  if (!turns.length) return '–'
  const sum = turns.reduce((n,e) => n + Math.exp(-e.loss / 150), 0)
  return Math.round(100 * sum / turns.length) + '%'
}

async function analyzeHill(match, signal, progress) {
  const entries = []
  for (const move of match.history) {
    if (signal.aborted) throw new DOMException('Megszakítva','AbortError')
    const choices = hillChoices(new Chess(move.before))
    const best = choices[0]
    const played = choices.find(c => c.move.lan === move.lan)
    const entry = classify(move,{best:best.move.lan,cp:best.score},{cp:-played.score})
    entry.reason = reachesHill(move) ? 'A király elérte a hegyet és nyert!' :
      'A becslés a központ elérését, védelmét és az anyagot értékeli.'
    entries.push(entry)
    progress(entries.length,match.history.length)
    if (entries.length % 4 === 0) await new Promise(resolve=>setTimeout(resolve,0))
  }
  return entries
}

export function analyze(match, signal, progress) {
  if (match.hill) return analyzeHill(match, signal, progress)
  return new Promise((resolve, reject) => {
    if (!match.over || !match.history.length || signal.aborted) return reject(new Error('Nincs játszma.'))
    const worker = new Worker(new URL('../vendor/stockfish/stockfish-18-lite-single.js', import.meta.url))
    const { history } = match
    const moves = history.map((move) => move.lan)
    const scores = []
    let current, timer
    function stop(error) {
      signal.removeEventListener('abort', abort)
      clearTimeout(timer)
      worker.terminate()
      if (error) reject(error)
      else resolve(history.map((move, i) => classify(move, scores[i], scores[i + 1])))
    }
    const fail = () => stop(new Error('A Stockfish most nem érhető el.'))
    const abort = () => stop(new DOMException('Megszakítva', 'AbortError'))
    const send = (command) => worker.postMessage(command)
    function search() {
      const i = scores.length
      if (i === moves.length && match.game.isGameOver()) {
        scores.push(match.game.isCheckmate() ? { mate: 0 } : { cp: 0 })
        return stop()
      }
      if (i > moves.length) return stop()
      progress(i, moves.length + Number(!match.game.isGameOver()))
      current = null
      clearTimeout(timer)
      timer = setTimeout(fail, 15000)
      send('position ' + (match.game.start960 ? 'fen ' + match.game.start960 : 'startpos') + (i ? ' moves ' + moves.slice(0, i).join(' ') : ''))
      send('go depth 11 movetime 180')
    }
    signal.addEventListener('abort', abort, { once: true })
    timer = setTimeout(fail, 25000)
    worker.onerror = fail
    worker.onmessage = ({ data }) => {
      if (typeof data !== 'string') return
      if (data === 'uciok') {
        if (match.game.start960) send('setoption name UCI_Chess960 value true')
        send('setoption name Hash value 16')
        send('isready')
      } else if (data === 'readyok') search()
      else if (data.startsWith('info ')) current = readScore(data) ?? current
      else if (data.startsWith('bestmove ')) {
        const best = data.split(' ')[1]
        if (!current || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(best)) return fail()
        scores.push({ ...current, best })
        search()
      }
    }
    send('uci')
  })
}
