import test from 'node:test'
import assert from 'node:assert/strict'
import { backRank, positionFor } from '../src/academy.js'
import { Match } from '../src/game.js'

test('all 960 starts have opposite bishops, mirrored armies and a king between the rooks', () => {
  const ranks = new Set()
  for (let id = 0; id < 960; id++) {
    const row = backRank(id)
    assert.match(row, /R.*K.*R/)
    assert.equal((row.indexOf('B') + row.lastIndexOf('B')) % 2, 1)
    assert.equal([...row].sort().join(''), 'BBKNNQRR')
    assert.equal(positionFor(id).fen().split('/')[0], row.toLowerCase())
    ranks.add(row)
  }
  assert.equal(ranks.size, 960)
  assert.equal(backRank(518), 'RNBQKBNR')
  assert.throws(() => positionFor(960))
})

test('960 castling works and undoes for every possible king and rook file pair', () => {
  const seen = new Set()
  for (let i = 0; i < 960; i++) {
    const rank = backRank(i)
    for (const short of [true,false]) {
      const k = rank.indexOf('K')
      const r = short ? rank.lastIndexOf('R') : rank.indexOf('R')
      const key = k * 8 + r
      if (seen.has(key)) continue
      seen.add(key)
      const row = [...rank].map((p,j) => j === k || j === r ? p : '.').join('').replace(/\.+/g, s=>s.length)
      const fen = '4k3/8/8/8/8/8/8/' + row + ' w ' + (short?'K':'Q') + ' - 0 1'
      const g = positionFor(i,fen)
      const hash = g.hash()
      const move = g.move(short?'O-O':'O-O-O')
      assert.equal(move.to,'abcdefgh'[r]+'1')
      assert.equal(g.get(short?'g1':'c1').type,'k')
      assert.equal(g.get(short?'f1':'d1').type,'r')
      g.undo()
      assert.equal(g.fen(),fen)
      assert.equal(g.hash(),hash)
    }
  }
})

test('960 disallows castling through attack and exposed rook lines', () => {
  assert.ok(!positionFor(518,'k4r2/8/8/8/8/8/8/4K2R w K - 0 1').moves().includes('O-O'))
  const id = Array.from({length:960},(_,i)=>i).find(i=>backRank(i).startsWith('NRK'))
  assert.ok(!positionFor(id,'7k/8/8/8/8/8/8/rRK5 w Q - 0 1').moves().includes('O-O-O'))
})

test('RandomSakk restores and rematches the same start, including id zero', () => {
  const m = new Match()
  m.randomId = 0
  m.game = positionFor(0)
  m.play('a3')
  const restored = new Match(JSON.parse(m.serialize()))
  assert.equal(restored.game.fen(),m.game.fen())
  restored.ending='w'
  assert.equal(restored.rematch().game.fen(), positionFor(0).fen())
})
