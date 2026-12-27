import { test } from 'node:test'
import assert from 'node:assert/strict'
import { career } from '../src/career.js'
test('career persists, changes robots after all outcomes and counts wins once', () => {
  let saved
  globalThis.localStorage = { getItem: () => saved, setItem: (_, s) => (saved = s) }
  let previous
  let wins = 0
  for (let id = 0; id < 12; id++) {
    const run = career('test')
    const game = { id, options: {}, over: true, winner: id === 0 ? 'b' : id === 1 ? null : 'w' }
    run.begin(game)
    assert.notEqual(game.options.level, previous)
    previous = game.options.level
    run.finish(game)
    run.finish(game)
    if (id >= 2) wins++
    assert.equal(run.state.wins, wins)
    assert.equal(run.state.games, id + 1)
  }
  delete globalThis.localStorage
})
