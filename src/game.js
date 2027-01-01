import { bosses, positionFor, reachesHill } from './academy.js'
import { themes, defaultTheme } from './themes.js'

export const colorName = { w: 'Világos', b: 'Sötét' }
export const timeControls = [1, 3, 5, 10, 15, 30, 0]
export const pieceName = { p: 'gyalog', n: 'huszár', b: 'futó', r: 'bástya', q: 'vezér', k: 'király' }
export const defaults = {
  mode: 'computer',
  side: 'w',
  level: 1,
  minutes: 10,
  flip: false,
  sound: true,
  voice: 'wood',
  mateEffect: true,
  tilt: 73,
  yaw: 0,
  theme: defaultTheme,
  labels: true,
  highlights: true,
  animate: true,
}
export const other = (color) => (color === 'w' ? 'b' : 'w')

export class Match {
  id = globalThis.crypto.randomUUID()
  game = positionFor()
  history = []
  options = { ...defaults }
  times = { w: 0, b: 0 }
  date = new Date().toISOString().slice(0, 10).replaceAll('-', '.')
  started = performance.now()
  review = null
  counted = null
  ratingDelta = 0

  constructor(saved) {
    if (!saved) return
    if (typeof saved.id === 'string') this.id = saved.id
    this.options = { ...defaults, ...saved.options }
    if (this.options.tilt === 52 && !saved.customTilt) this.options.tilt = defaults.tilt
    if (this.options.voice === 'classic' && !this.options.voicePicked) this.options.voice = 'wood'
    // Games started before time controls were introduced stay untimed.
    if (saved.options?.minutes === undefined && (saved.moves.length || this.options.mode === 'online'))
      this.options.minutes = 0
    if (!Object.hasOwn(themes, this.options.theme)) this.options.theme = defaultTheme
    if (saved.randomId !== undefined || saved.bossId !== undefined) {
      if (this.options.mode !== 'computer') throw new Error('Érvénytelen játékmód')
      if (saved.randomId !== undefined) {
        this.randomId = saved.randomId
        this.game = positionFor(this.randomId)
      }
      if (saved.bossId !== undefined) {
        const boss = bosses[saved.bossId]
        if (!Number.isInteger(saved.bossId) || !boss || this.randomId !== undefined ||
            this.options.level !== boss.level || this.options.side !== 'w' || this.options.minutes !== 0)
          throw new Error('Érvénytelen főellenség')
        this.bossId = saved.bossId
      }
    }
    if (saved.hill === true) {
      if (saved.bossId !== undefined || saved.randomId !== undefined || this.options.mode === 'online')
        throw new Error('Érvénytelen játékmód')
      this.hill = true
    }
    for (const move of saved.moves) {
      if (this.hillWin) throw new Error('A parti már véget ért.')
      const input = this.randomId === undefined ? move :
        { from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }
      this.history.push(this.game.move(input))
    }
    if (
      !['b', 'w'].includes(this.options.side) ||
      !['computer', 'local', 'online'].includes(this.options.mode) ||
      ![0, 1, 2, 3].includes(this.options.level) ||
      !timeControls.includes(this.options.minutes) ||
      !Number.isFinite(saved.times?.w) ||
      !Number.isFinite(saved.times?.b) ||
      saved.times.w < 0 ||
      saved.times.b < 0 ||
      (this.limit && Math.max(saved.times.w, saved.times.b) > this.limit)
    ) {
      throw new Error('Érvénytelen mentés')
    }
    if (this.hillWin && saved.ending) throw new Error('Ellentmondó eredmény')
    this.times = { ...saved.times }
    if (['w', 'b', 'draw'].includes(saved.ending)) this.ending = saved.ending
    if (this.over && saved.counted === (this.winner || 'draw')) {
      this.counted = saved.counted
      this.rewardUndo = saved.rewardUndo
      if (Number.isInteger(saved.ratingDelta) && Math.abs(saved.ratingDelta) <= 32)
        this.ratingDelta = saved.ratingDelta
    }
    this.startRating = saved.startRating
    this.rivalRating = saved.rivalRating
    this.date = saved.date ?? this.date
    this.started = performance.now()
  }
  get position() {
    if (this.review === null) return this.game
    return positionFor(this.randomId, this.history[this.review]?.before)
  }
  get computer() {
    return this.options.mode === 'computer' && this.game.turn() !== this.options.side && !this.over
  }
  get limit() {
    return this.options.minutes * 60000
  }
  get timeout() {
    return this.limit > 0 && this.times[this.game.turn()] >= this.limit
  }
  get hillWin() {
    return this.hill === true && reachesHill(this.history.at(-1))
  }
  get over() {
    return this.hillWin || !!this.ending || this.timeout || (this.hill
      ? this.game.isCheckmate() || this.game.isStalemate() || this.game.isThreefoldRepetition() || this.game.isDrawByFiftyMoves()
      : this.game.isGameOver())
  }
  get winner() {
    if (this.ending) return this.ending === 'draw' ? null : other(this.ending)
    const side = other(this.game.turn())
    if (this.hillWin || this.game.isCheckmate()) return side
    if (
      this.timeout &&
      this.game
        .board()
        .flat()
        .some((p) => p?.color === side && p.type !== 'k')
    )
      return side
    return null
  }
  get canUndo() {
    if (this.options.mode === 'online' || this.timeout || this.ending) return false
    return this.options.mode === 'local'
      ? !!this.history.length
      : this.history.some((m) => m.color === this.options.side)
  }
  tick(now = performance.now()) {
    const elapsed = Math.max(0, now - this.started)
    this.started = now
    if (!this.history.length || this.over) return false
    const side = this.game.turn()
    this.times[side] += elapsed
    if (!this.timeout) return false
    // Only the device playing the move may declare its own time expired.
    // A move sent in time can still be in transit when our estimate hits zero.
    const remote = this.options.mode === 'online' && side !== this.options.side
    this.times[side] = this.limit - (remote ? 1 : 0)
    if (!remote) this.review = null
    return !remote
  }
  play(move) {
    if (this.over || this.tick()) return null
    const played = this.game.move(move)
    this.history.push(played)
    this.review = null
    return played
  }
  undo() {
    if (!this.canUndo || this.tick()) return
    this.review = null
    do {
      this.history.pop()
      this.game.undo()
    } while (this.options.mode === 'computer' && this.game.turn() !== this.options.side)
    if (!this.history.length) this.times = { w: 0, b: 0 }
  }
  rematch() {
    if (!this.over) return null
    const next = new Match()
    const side = other(this.options.side)
    next.hill = this.hill
    next.options = { ...this.options, side, flip: side === 'b' }
    if (this.randomId !== undefined) {
      next.randomId = this.randomId
      next.game = positionFor(this.randomId)
    }
    return next
  }
  result() {
    const game = this.game
    if (this.ending === 'draw') return 'Döntetlen közös megegyezéssel.'
    if (this.ending) return colorName[this.ending] + ' feladta. ' + colorName[this.winner] + ' nyert.'
    if (this.timeout) {
      const winner = this.winner
      return winner ? colorName[winner] + ' nyert időre.' : 'Döntetlen – nincs mattadó anyag'
    }
    if (this.hillWin) return colorName[this.winner] + ' elérte a hegyet és nyert!'
    if (game.isCheckmate()) return 'Matt! ' + colorName[other(game.turn())] + ' nyert.'
    if (game.isStalemate()) return 'Patt – döntetlen'
    if (!this.hill && game.isInsufficientMaterial()) return 'Döntetlen – nincs mattadó anyag'
    if (game.isThreefoldRepetition()) return 'Döntetlen – háromszori állásismétlés'
    if (game.isDrawByFiftyMoves()) return 'Döntetlen – ötvenlépéses szabály'
    return null
  }
  serialize() {
    return JSON.stringify({
      id: this.id,
      hill: this.hill,
      randomId: this.randomId,
      bossId: this.bossId,
      customTilt: true,
      options: this.options,
      moves: this.history.map((m) => m.lan),
      times: this.times,
      ending: this.ending,
      counted: this.counted,
      rewardUndo: this.rewardUndo,
      ratingDelta: this.ratingDelta,
      startRating: this.startRating,
      rivalRating: this.rivalRating,
      date: this.date,
    })
  }
}
