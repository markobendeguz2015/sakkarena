import { test } from 'node:test'
import assert from 'node:assert/strict'
import { access } from 'node:fs/promises'
import { Match } from '../src/game.js'
import { profile, profiles, score } from '../src/profile.js'
import { activeSet, boardSets, pieceSets } from '../src/piece-sets.js'
import { unlockNotice } from '../src/collection.js'

const milestones = [
  [0, 'Fa'],
  [10, 'Bronz'],
  [20, 'Ezüst'],
  [40, 'Borostyán'],
  [70, 'Arany'],
  [100, 'Quartz'],
  [145, 'Ametiszt'],
  [200, 'Smaragd'],
  [300, 'Gyémánt'],
  [500, 'Profi'],
  [750, 'Mester'],
  [1000, 'Nagymester'],
]

test('all twelve sets unlock exactly at the requested lifetime win counts', async () => {
  assert.deepEqual(
    pieceSets.map((s) => [s.wins, s.name]),
    milestones,
  )
  assert.equal(new Set(pieceSets.map((s) => s.id)).size, pieceSets.length)
  assert.equal(activeSet().name, 'Fa')
  for (const [i, [wins, name]] of milestones.entries()) {
    const current = profile({ wins, rating: 0, losses: 74 })
    assert.equal(activeSet(current).name, name)
    assert.equal(activeSet(profile({ wins: wins + 1 })).name, name)
    if (!wins) continue
    const before = profile({ wins: wins - 1, rating: 4000, pieceSet: pieceSets[i].id })
    assert.equal(activeSet(before).name, milestones[i - 1][1])
    assert.equal(before.pieceSet, undefined)
    assert.ok(unlockNotice(current).includes(name))
    assert.equal(unlockNotice(before), '')
    await access(new URL('../assets/sets/' + pieceSets[i].id + '.webp', import.meta.url))
  }
  assert.equal(activeSet({ wins: 3000 }).name, 'Nagymester')
})

test('old saves upgrade automatically, while pinned sets persist independently for each profile', () => {
  const save = profiles({ player: { wins: 750, pieceSet: 'wood' }, local: { wins: 200 } })
  const players = profiles(JSON.parse(JSON.stringify(save)))
  assert.equal(activeSet(players.player).name, 'Fa')
  assert.equal(activeSet(players.local).name, 'Smaragd')
  assert.equal(activeSet(profile({ wins: 20, pieceSet: '../invalid' })).name, 'Ezüst')
  assert.equal(activeSet(profile({ wins: 20, pieceSet: 'grandmaster' })).name, 'Ezüst')
  assert.equal(activeSet(profile({ wins: 20, pieceSet: 'bronze' })).name, 'Bronz')
  assert.equal(activeSet(profile({ wins: Infinity, pieceSet: 'grandmaster' })).name, 'Fa')
})

test('each side follows its profile on rematch, including online and a shared device', () => {
  const players = profiles({ player: { wins: 100 }, local: { wins: 10 } })
  const remote = profile({ wins: 1000, pieceSet: 'gold' })
  for (const side of ['b', 'w']) {
    const opposite = side === 'w' ? 'b' : 'w'
    const local = boardSets(players, { mode: 'local', side })
    const online = boardSets(players, { mode: 'online', side }, remote)
    const cpu = boardSets(players, { mode: 'computer', side })
    for (const board of [local, online, cpu]) assert.equal(board[side].name, 'Quartz')
    assert.equal(local[opposite].name, 'Bronz')
    assert.equal(online[opposite].name, 'Arany')
    assert.equal(cpu[opposite].name, 'Quartz')
  }
})

test('a win, reload, undo and replay do not grant duplicate rewards or keep a locked set', () => {
  const game = new Match()
  game.options.mode = 'local'
  const players = profiles({ player: { wins: 9 }, local: { wins: 9 } })
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) game.play(move)
  assert.ok(score(players, game))
  assert.equal(activeSet(players.local).name, 'Bronz')
  assert.equal(activeSet(players.player).name, 'Fa')
  players.local.pieceSet = 'bronze'
  const resumed = new Match(JSON.parse(game.serialize()))
  assert.equal(score(players, resumed), false)
  resumed.undo()
  assert.ok(score(players, resumed))
  assert.equal(activeSet(players.local).name, 'Fa')
  assert.equal(players.local.pieceSet, undefined)
  resumed.play('Qh4#')
  score(players, resumed)
  assert.equal(players.local.wins, 10)
  assert.equal(activeSet(players.local).name, 'Bronz')
})

test('OMEGA has separate crystal silhouettes and only animates equipped sides', async () => {
  const { pieceLibrary } = await import('../src/pieces.js')
  const { omega } = await import('../src/solstice.js')
  const { models, applySets, cycleOmega } = pieceLibrary()
  for (const side of 'wb') for (const type of 'pnbrqk') {
    const key = side + type
    assert.ok(models['omega' + key].children.length > models[key].children.length)
  }
  const sets = { w: omega, b: pieceSets[1] }
  const tint = side => models[side+'p'].children[0].material.uniforms.tint.value.getHex()
  applySets(sets)
  const black = tint('b')
  cycleOmega(sets, 0)
  const first = tint('w')
  cycleOmega(sets, 4000)
  assert.notEqual(tint('w'), first)
  assert.equal(tint('b'), black)
  sets.w = pieceSets[1]
  applySets(sets)
  const reset = tint('w')
  cycleOmega(sets, 8000)
  assert.equal(tint('w'),reset)
})
