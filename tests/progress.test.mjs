import { cityWins, hasItem } from '../src/catalog.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/game.js'
import { profile, profiles, score } from '../src/profile.js'
import { latestResult, missions, progress, recordResult, solveDaily, trophies } from '../src/progress.js'
import { rewardBoards, themes, unlockedBoard } from '../src/themes.js'

test('three daily missions pay once per profile and reset without consuming stars', () => {
  const { player, local } = profiles()
  assert.equal(recordResult(player, 350, false, 100).earned, 1)
  assert.equal(recordResult(player, 350, true, 100).earned, 2)
  assert.equal(recordResult(player, 350, true, 100).earned, 0)
  assert.equal(solveDaily(player, 100), true)
  assert.equal(solveDaily(player, 100), false)
  assert.equal(player.progress.stars, 4)
  assert.ok(missions(player, 100).every((m) => m.done))
  assert.ok(missions(player, 101).every((m) => !m.done))
  assert.ok(missions(local, 100).every((m) => !m.done))
  assert.equal(recordResult(player, 350, true, 101).earned, 3)
  assert.equal(solveDaily(player, 101), true)
  assert.equal(player.progress.stars, 8)
  assert.equal(player.progress.streak, 3)
})

test('undo after reload restores rewards for both players and keeps a later puzzle', () => {
  const players = profiles()
  const match = new Match()
  match.options.mode = 'local'
  match.options.side = 'b'
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) match.play(move)
  assert.equal(score(players, match), true)
  assert.deepEqual(players.player.progress.ratings, [350, 366])
  assert.deepEqual(players.local.progress.ratings, [350, 334])
  assert.equal(players.player.progress.stars, 3)
  assert.equal(players.local.progress.stars, 1)
  const restored = new Match(JSON.parse(match.serialize()))
  const saved = profiles(JSON.parse(JSON.stringify(players)))
  assert.equal(score(saved, restored), false)
  solveDaily(saved.player)
  restored.undo()
  assert.equal(score(saved, restored), true)
  assert.deepEqual(saved.local, profiles().local)
  assert.equal(saved.player.progress.stars, 1)
  assert.deepEqual(saved.player.progress.ratings, [])
  assert.deepEqual(
    missions(saved.player).map((m) => m.done),
    [false, false, true],
  )
  restored.play('Qh4#')
  score(saved, restored)
  assert.equal(saved.player.progress.stars, 4)
  assert.equal(saved.player.progress.streak, 1)
})

test('a level draw still earns a star and breaks the streak without losing a record', () => {
  const players = profiles({ player: { progress: { streak: 3 } } })
  const match = new Match()
  match.options.mode = 'local'
  for (const m of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) match.play(m)
  assert.equal(score(players, match), true)
  assert.equal(match.ratingDelta, 0)
  assert.equal(players.player.progress.stars, 1)
  assert.equal(players.player.progress.streak, 0)
  assert.equal(players.player.progress.best, 3)
  assert.ok(trophies(players.player).find((t) => t.name === 'Mesterhármas').earned)
  assert.deepEqual(players.player.progress.ratings, [350, 350])
  assert.equal(score(players, match), false)
})

test('legacy wins earn trophies, rating charts exclude invalid scores and only store 30 changes', () => {
  const player = profile({ wins: 100, rating: 850 })
  assert.equal(trophies(player).filter((t) => t.earned).length, 3)
  assert.deepEqual(
    progress({ streak: -4, stars: -10, ratings: ['1', null, 4001, -1, 0, 350, 4000] }),
    progress({ ratings: [0, 350, 4000] }),
  )
  for (let i = 0; i < 50; i++) {
    const old = player.rating++
    recordResult(player, old, true)
  }
  assert.deepEqual(
    player.progress.ratings,
    Array.from({ length: 31 }, (_, i) => 870 + i),
  )
  recordResult(player, 900, false)
  assert.equal(player.progress.streak, 0)
  assert.equal(player.progress.best, 50)
})

test('the six existing boards stay free and reward boards unlock at 3, 10 and 24 stars', () => {
  assert.equal(Object.keys(themes).filter((id) => unlockedBoard(id, 0)).length, 6)
  assert.deepEqual(
    rewardBoards.map(([id, t]) => [id, t.stars]),
    [
      ['sunrise', 3],
      ['ice', 10],
      ['cosmos', 24],
    ],
  )
  for (const [id, t] of rewardBoards) {
    assert.equal(unlockedBoard(id, t.stars - 1), false)
    assert.equal(unlockedBoard(id, t.stars), true)
  }
  assert.equal(unlockedBoard('__proto__', 50), false)
})

test('restoring an older local game cannot rewind a subsequent online result', () => {
  const player = profile()
  const receipt = recordResult(player, 350, true)
  solveDaily(player)
  assert.equal(latestResult(player, receipt), true)
  recordResult(player, 350, false)
  assert.equal(latestResult(player, receipt), false)
})

test('city progress includes profile wins once, survives reload and follows undo', () => {
  const players = profiles({ player: { wins: 2 } })
  const match = new Match()
  match.options.side = 'b'
  const rewards = { wins: 1, items: ['london'] }
  assert.equal(hasItem('paris', players.player, rewards), false)
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) match.play(move)
  assert.equal(score(players, match), true)
  const saved = profiles(JSON.parse(JSON.stringify(players)))
  assert.equal(cityWins(saved.player, rewards), 3)
  assert.equal(hasItem('paris', saved.player), true)
  assert.equal(score(saved, match), false)
  match.undo()
  score(saved, match)
  assert.equal(hasItem('paris', saved.player, rewards), false)
  assert.equal(hasItem('london', saved.player, rewards), true)
  for (const [id, goal] of Object.entries({ paris: 3, london: 6, madrid: 10, niagara: 15 })) {
    assert.equal(hasItem(id, { wins: goal - 1 }), false)
    assert.equal(hasItem(id, { wins: goal }), true)
    assert.equal(hasItem(id, { wins: 0 }, { wins: goal }), true)
  }
  assert.equal(hasItem('lava', { wins: 100 }), false)
})
