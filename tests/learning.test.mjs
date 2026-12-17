import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from '../vendor/chess.js'
import { Match } from '../src/game.js'
import { dayNumber } from '../src/learning.js'
import { puzzles } from '../src/puzzles.js'
import { profiles, score, eloChange } from '../src/profile.js'
import { analyze, readScore, classify, notation } from '../src/analysis.js'

test('all daily positions have exactly one mating move, for both colours', () => {
  assert.equal(new Set(puzzles).size, 366)
  const sides = new Set()
  for (const fen of puzzles) {
    const game = new Chess(fen)
    sides.add(game.turn())
    const moves = game.moves({ verbose: true })
    assert.equal(
      moves.some((move) => move.promotion),
      false,
      fen,
    )
    const solutions = moves.filter((move) => move.san.endsWith('#'))
    assert.equal(solutions.length, 1, fen)
    game.move(solutions[0])
    assert.equal(game.isCheckmate(), true)
  }
  assert.equal(sides.size, 2)
})

test('the puzzle stays constant until local midnight, including leap day', () => {
  const day = dayNumber(new Date(2028, 1, 29, 0, 0))
  assert.equal(dayNumber(new Date(2028, 1, 29, 23, 59)), day)
  assert.equal(dayNumber(new Date(2028, 2, 1, 0, 0)), day + 1)
})

test('existing and new profiles start at 350 and keep their old records', () => {
  const saved = profiles({ player: { wins: 3, losses: 1, name: 'Vezér' } })
  assert.equal(saved.player.rating, 350)
  assert.equal(saved.local.rating, 350)
  assert.equal(saved.player.wins, 3)
  assert.equal(saved.player.losses, 1)
  assert.equal(saved.player.name, 'Vezér')
  assert.equal(eloChange(350, 350, 1), 16)
  assert.equal(eloChange(350, 350, 0), -16)
  assert.equal(eloChange(350, 350, 0.5), 0)
  assert.ok(eloChange(350, 800, 1) > 16)
})

test('rating is awarded once, retained on reload and reversed on undo', () => {
  const p = profiles()
  const match = new Match()
  match.options.mode = 'local'
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) match.play(move)
  score(p, match)
  const restored = new Match(JSON.parse(match.serialize()))
  assert.equal(score(p, restored), false)
  assert.equal(p.player.rating, 334)
  assert.equal(p.local.rating, 366)
  restored.undo()
  assert.equal(score(p, restored), true)
  assert.deepEqual(p, profiles())
})

test('an unfinished game cannot start a Stockfish review', async () => {
  const game = new Match()
  game.play('e4')
  await assert.rejects(
    analyze(game, new AbortController().signal, () => {}),
    /Nincs játszma/,
  )
})

test('the review uses both sides of the evaluation and identifies a missed mate', () => {
  assert.equal(readScore('info depth 11 score cp -15 lowerbound'), null)
  const before = readScore('info depth 10 score cp 90 pv e2e4 e7e5')
  const after = readScore('info depth 10 score cp 40')
  before.best = 'e2e4'
  const move = { lan: 'f2f3', san: 'f3' }
  assert.equal(classify(move, before, after).label, 'Hiba')
  assert.equal(classify(move, before, { cp: -90 }).loss, 0)
  assert.equal(classify(move, before, { mate: 1 }).label, 'Nagy hiba')
  assert.match(classify(move, { best: 'h5f7', mate: 1 }, after).reason, /matt/)
  assert.equal(classify({ ...move, lan: 'e2e4' }, before, after).loss, 0)
  assert.deepEqual(classify(move, before, after).continuation, ['e7–e5'])
  assert.equal(notation('e7e8q'), 'e7–e8V')
})
