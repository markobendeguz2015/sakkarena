import { Chess } from '../vendor/chess.js'
import { themes, defaultTheme } from './themes.js'

export const colorName = { w: 'Világos', b: 'Sötét' }
export const pieceName = { p: 'gyalog', n: 'huszár', b: 'futó', r: 'bástya', q: 'vezér', k: 'király' }
export const defaults = {
  mode: 'computer',
  side: 'w',
  level: 1,
  flip: false,
  sound: true,
  tilt: 52,
  yaw: 0,
  theme: defaultTheme,
  labels: true,
  highlights: true,
  animate: true,
}
export const other = (color) => (color === 'w' ? 'b' : 'w')

export class Match {
  game = new Chess()
  history = []
  options = { ...defaults }
  times = { w: 0, b: 0 }
  date = new Date().toISOString().slice(0, 10).replaceAll('-', '.')
  started = performance.now()
  review = null

  constructor(saved) {
    if (!saved) return
    this.options = { ...defaults, ...saved.options }
    if (!Object.hasOwn(themes, this.options.theme)) this.options.theme = defaultTheme
    for (const move of saved.moves) this.history.push(this.game.move(move))
    if (
      !['b', 'w'].includes(this.options.side) ||
      !['computer', 'local', 'online'].includes(this.options.mode) ||
      ![0, 1, 2, 3].includes(this.options.level) ||
      !Number.isFinite(saved.times?.w) ||
      !Number.isFinite(saved.times?.b)
    ) {
      throw new Error('Érvénytelen mentés')
    }
    this.times = saved.times
    this.date = saved.date ?? this.date
  }
  get position() {
    if (this.review === null) return this.game
    return new Chess(this.history[this.review]?.before)
  }
  get computer() {
    return (
      this.options.mode === 'computer' && this.game.turn() !== this.options.side && !this.game.isGameOver()
    )
  }
  get canUndo() {
    if (this.options.mode === 'online') return false
    return this.options.mode === 'local'
      ? !!this.history.length
      : this.history.some((m) => m.color === this.options.side)
  }
  tick() {
    const now = performance.now()
    if (this.history.length && !this.game.isGameOver()) this.times[this.game.turn()] += now - this.started
    this.started = now
  }
  play(move) {
    this.tick()
    const played = this.game.move(move)
    this.history.push(played)
    this.review = null
    return played
  }
  undo() {
    if (!this.canUndo) return
    this.tick()
    this.review = null
    do {
      this.history.pop()
      this.game.undo()
    } while (this.options.mode === 'computer' && this.game.turn() !== this.options.side)
  }
  result() {
    const game = this.game
    if (game.isCheckmate()) return 'Matt! ' + colorName[other(game.turn())] + ' nyert.'
    if (game.isStalemate()) return 'Patt – döntetlen'
    if (game.isInsufficientMaterial()) return 'Döntetlen – nincs mattadó anyag'
    if (game.isThreefoldRepetition()) return 'Döntetlen – háromszori állásismétlés'
    if (game.isDrawByFiftyMoves()) return 'Döntetlen – ötvenlépéses szabály'
    return null
  }
  serialize() {
    return JSON.stringify({
      options: this.options,
      moves: this.history.map((m) => m.lan),
      times: this.times,
      date: this.date,
    })
  }
}
