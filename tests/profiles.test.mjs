import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/game.js'
import { profile, profiles, score } from '../src/profile.js'

function mate(mode) {
  const match = new Match()
  match.options.mode = mode
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) match.play(move)
  return match
}

test('profile data is normalized and untrusted links and non-JPEG avatars are rejected', () => {
  const saved = profiles({
    player: { name: '  Sakk   Király  ', wins: 3, losses: -1, avatar: 'r' },
    local: { name: 'B'.repeat(100), wins: 1.2 },
  })
  assert.deepEqual(saved.player, { name: 'Sakk Király', wins: 3, losses: 0, avatar: 'r', rating: 350 })
  assert.equal(saved.local.name.length, 20)
  assert.equal(saved.local.wins, 0)
  assert.equal(saved.computer.avatar, 'bot')
  assert.deepEqual(profiles(JSON.parse(JSON.stringify(saved))), saved)
  for (const avatar of [
    'https://example.com/image.jpg',
    'data:image/svg+xml;base64,abc',
    'data:image/jpeg;base64,/9j/' + 'x'.repeat(20000),
    {},
  ]) {
    assert.equal(profile({ avatar }).avatar, 'n')
  }
})

test('a finished game counts once, including after reload, undo and replay', () => {
  const players = profiles()
  const match = mate('local')
  assert.equal(score(players, match), true)
  assert.equal(players.player.losses, 1)
  assert.equal(players.local.wins, 1)
  const restored = new Match(JSON.parse(match.serialize()))
  assert.equal(score(players, restored), false)
  assert.equal(players.player.losses, 1)
  restored.undo()
  assert.equal(score(players, restored), true)
  assert.deepEqual(players, profiles())
  restored.play('Qh4#')
  score(players, restored)
  assert.equal(players.local.wins, 1)
  assert.equal(players.player.losses, 1)
})

test('scores follow the profile through swapped colours, with separate local and computer opponents', () => {
  const players = profiles()
  const match = mate('computer')
  score(players, match)
  const next = match.rematch()
  assert.equal(next.options.side, 'b')
  assert.equal(next.computer, true)
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) next.play(move)
  score(players, next)
  assert.equal(players.player.wins, 1)
  assert.equal(players.player.losses, 1)
  assert.equal(players.computer.wins, 1)
  assert.equal(players.computer.losses, 1)
  assert.equal(players.local.losses, 0)
  score(players, mate('online'))
  assert.equal(players.player.losses, 2)
  assert.equal(players.computer.wins, 1)
  assert.equal(players.local.wins, 0)
})

test('draws affect rating but not wins or losses, and rematches keep the time control', () => {
  const players = profiles()
  const match = new Match()
  match.options.minutes = 3
  match.play('Nf3')
  assert.equal(match.rematch(), null)
  assert.equal(score(players, match), false)
  for (const move of ['Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) match.play(move)
  assert.equal(match.over, true)
  assert.equal(score(players, match), true)
  assert.equal(players.player.wins, 0)
  assert.equal(players.player.losses, 0)
  assert.ok(players.player.rating > 350)
  assert.equal(score(players, match), false)
  const next = match.rematch()
  assert.equal(next.limit, 180000)
  assert.equal(next.options.flip, true)
  assert.equal(next.history.length, 0)
  assert.deepEqual(next.times, { w: 0, b: 0 })
  next.play('e4')
  assert.equal(next.tick(next.started + 180001), true)
  assert.equal(score(players, next), true)
  assert.equal(players.player.losses, 1)
  assert.equal(players.computer.wins, 1)
})
