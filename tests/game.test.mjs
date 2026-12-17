import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/game.js'
import { Engine } from '../src/engine.js'
import { themes, defaultTheme } from '../src/themes.js'

function gameWith(...moves) {
  const match = new Match()
  for (const move of moves) match.play(move)
  return match
}

test('board colours survive reloading without changing an ongoing game', () => {
  const match = gameWith('e4', 'e5', 'Nf3')
  for (const id of Object.keys(themes)) {
    match.options.theme = id
    const restored = new Match(JSON.parse(match.serialize()))
    assert.equal(restored.options.theme, id)
    assert.equal(restored.game.fen(), match.game.fen())
  }
})

test('old saves and unknown board colours use the original palette', () => {
  const saved = JSON.parse(gameWith('d4').serialize())
  delete saved.options.theme
  assert.equal(new Match(saved).options.theme, defaultTheme)
  saved.options.theme = 'unknown'
  const restored = new Match(saved)
  assert.equal(restored.options.theme, defaultTheme)
  assert.equal(restored.history[0].san, 'd4')
})

test('reloading retains the played position, legal moves and whose turn it is', () => {
  const game = gameWith('e4', 'c5', 'Nf3')
  game.options.level = 3
  const restored = new Match(JSON.parse(game.serialize()))
  assert.equal(restored.game.fen(), game.game.fen())
  assert.equal(restored.options.level, 3)
  assert.equal(restored.computer, true)
  restored.undo()
  assert.deepEqual(
    restored.history.map((m) => m.san),
    ['e4', 'c5'],
  )
  restored.undo()
  assert.equal(restored.history.length, 0)
})

test('playing black and undoing a reply leaves the computer opening on the board', () => {
  const match = gameWith('d4', 'Nf6', 'c4')
  match.options.side = 'b'
  match.undo()
  assert.equal(match.history.length, 1)
  assert.equal(match.computer, false)
  assert.equal(match.canUndo, false)
})

test('local history review is read-only and undo takes back a single ply', () => {
  const match = gameWith('e4', 'e5', 'Bc4', 'Nc6')
  match.options.mode = 'local'
  match.review = 1
  assert.equal(match.position.fen(), match.history[0].after)
  assert.equal(match.game.fen(), match.history[3].after)
  match.review = null
  match.undo()
  assert.equal(match.history.length, 3)
})

test('illegal move is rejected and en passant removes the captured pawn', () => {
  const match = gameWith('e4', 'a6', 'e5', 'd5')
  assert.throws(() => match.play('e5e7'))
  assert.equal(match.history.length, 4)
  assert.ok(match.play('exd6').isEnPassant())
  assert.equal(match.game.get('d5'), undefined)
})

test('castling moves both the king and rook', () => {
  const match = gameWith('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5')
  assert.ok(match.play('O-O').isKingsideCastle())
  assert.equal(match.game.get('f1').type, 'r')
  assert.equal(match.game.get('g1').type, 'k')
})

test('underpromotion survives save and restore', () => {
  const match = gameWith('a4', 'h5', 'a5', 'h4', 'a6', 'h3', 'axb7', 'hxg2', 'b7a8n')
  assert.equal(new Match(JSON.parse(match.serialize())).game.get('a8').type, 'n')
})

test('mate and draw by repetition end the game', () => {
  const mate = gameWith('f3', 'e5', 'g4', 'Qh4#')
  assert.match(mate.result(), /Sötét nyert/)
  assert.equal(mate.computer, false)
  const cycle = ['Nf3', 'Nf6', 'Ng1', 'Ng8']
  const draw = gameWith(...cycle, ...cycle)
  assert.match(draw.result(), /állásismétlés/)
  assert.equal(draw.computer, false)
})

test('a late answer cannot reach the board after undo', () => {
  const engine = new Engine()
  const match = gameWith('e4')
  engine.choose(match.game, match.history, 0, () => assert.fail('stale move'))
  engine.cancel()
  match.undo()
  assert.equal(engine.pending, null)
})

test('the first legal move starts the clock and only the side to move spends time', () => {
  const match = new Match()
  match.options.mode = 'local'
  assert.equal(match.limit, 600000)
  match.tick(match.started + 12345)
  assert.deepEqual(match.times, { w: 0, b: 0 })
  match.play('e4')
  match.tick(match.started + 5000)
  assert.deepEqual(match.times, { w: 0, b: 5000 })
  assert.throws(() => match.play('e7e2'))
  assert.equal(match.game.turn(), 'b')
  match.play('e5')
  const spent = match.times.b
  match.review = 1
  match.tick(match.started + 3200)
  assert.deepEqual(match.times, { w: 3200, b: spent })
  match.undo()
  assert.equal(match.game.turn(), 'b')
  match.undo()
  assert.deepEqual(match.times, { w: 0, b: 0 })
})

test('elapsed time survives a reload and a late move cannot beat the clock between ticks', () => {
  const match = gameWith('d4')
  match.options.minutes = 1
  match.tick(match.started + 59000)
  const restored = new Match(JSON.parse(match.serialize()))
  assert.equal(restored.times.b, 59000)
  restored.started -= 1001
  assert.equal(restored.play('d5'), null)
  assert.equal(restored.history.length, 1)
  assert.equal(restored.times.b, 60000)
  assert.equal(restored.canUndo, false)
  assert.equal(restored.computer, false)
  assert.equal(restored.result(), 'Világos nyert időre.')
  const finished = new Match(JSON.parse(restored.serialize()))
  assert.equal(finished.over, true)
  assert.equal(finished.winner, 'w')
  assert.equal(finished.tick(finished.started + 5000), false)
  assert.deepEqual(finished.times, restored.times)
})

test('a clock stops on mate, draw or expiry, including during review', () => {
  const draw = ['Nf3', 'Nf6', 'Ng1', 'Ng8']
  for (const match of [gameWith('f3', 'e5', 'g4', 'Qh4#'), gameWith(...draw, ...draw)]) {
    const final = { ...match.times }
    assert.equal(match.tick(match.started + match.limit), false)
    assert.deepEqual(match.times, final)
    assert.equal(match.timeout, false)
  }
  const match = gameWith('e4', 'e5')
  match.review = 0
  assert.equal(match.tick(match.started + match.limit), true)
  assert.equal(match.review, null)
  assert.equal(match.winner, 'b')
  assert.equal(match.play('Nf3'), null)
})

test('a bare king cannot win on time', () => {
  const match = new Match()
  match.game.load('8/8/8/8/8/1k6/8/4K2R w - - 0 1')
  match.play('Rh2')
  match.play('Kc3')
  assert.ok(match.tick(match.started + match.limit))
  assert.equal(match.winner, null)
  assert.match(match.result(), /Döntetlen/)
})

test('old games in progress and explicit unlimited games keep counting up', () => {
  const saved = JSON.parse(gameWith('e4').serialize())
  for (const minutes of [undefined, 0]) {
    saved.options.minutes = minutes
    const match = new Match(saved)
    match.tick(match.started + 7200000)
    assert.equal(match.over, false)
    assert.equal(match.times.b, 7200000)
  }
})
