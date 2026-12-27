import test from 'node:test'
import assert from 'node:assert/strict'
import { profile } from '../src/profile.js'
import { face } from '../src/avatar.js'

test('avatar designs survive profile saves and reject invalid or external artwork', () => {
  for (const avatar of ['av1000000', 'av1554534']) {
    assert.equal(profile({ avatar }).avatar, avatar)
    assert.match(face(avatar), /^<svg/)
  }
  for (const avatar of ['av1999999', 'av1000000<img>', 'https://example.org/a.png', 'av100000']) {
    assert.equal(profile({ avatar }).avatar, 'n')
    assert.equal(face(avatar), '')
  }
})
