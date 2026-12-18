import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createAccounts } from '../_server/accounts.mjs'
import { makeDelivery } from '../_server/mail.mjs'
import { serveGame } from '../_server/static.mjs'

const origin = 'https://game.example'
const address = 'player@example.org'
async function setup(t, config = {}) {
  let time = 0
  const mails = []
  const server = createAccounts({
    database: ':memory:',
    origins: [origin],
    secret: randomBytes(32).toString('hex'),
    serveGame,
    deliver: async (email, code) => mails.push({ email, code }),
    now: () => time,
    ...config,
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const close = async () => {
    if (!server.listening) return
    server.close()
    await once(server, 'close')
  }
  t.after(close)
  const url = 'http://127.0.0.1:' + server.address().port
  const post = async (path, data = {}, token, from = origin) => {
    const headers = { 'Content-Type': 'application/json', Origin: from }
    if (token) headers.Authorization = 'Bearer ' + token
    const response = await fetch(url + '/' + path, { method: 'POST', headers, body: JSON.stringify(data) })
    const body = await response.json()
    return { status: response.status, ...body }
  }
  async function login(email = address, initial) {
    const req = await post('code', { email })
    assert.equal(req.status, 200)
    const result = await post('verify', { challenge: req.challenge, code: mails.at(-1).code, initial })
    assert.equal(result.status, 200)
    return result.token
  }
  return { url, post, login, mails, close, tick: (ms) => (time += ms) }
}

test('a restart preserves accounts, outstanding codes and sending limits', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'sakkarena-test-'))
  const config = { database: join(directory, 'players.sqlite'), secret: randomBytes(32).toString('hex') }
  try {
    const first = await setup(t, config)
    const token = await first.login(address, { name: 'Sára' })
    const { challenge } = await first.post('code', { email: 'another@example.org' })
    const code = first.mails.at(-1).code
    await first.close()
    const second = await setup(t, config)
    assert.equal((await second.post('me', {}, token)).profile.name, 'Sára')
    assert.equal((await second.post('code', { email: address })).status, 429)
    assert.equal((await second.post('verify', { challenge, code })).status, 200)
    await second.close()
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('email proof cannot be skipped, guessed repeatedly or reused', async (t) => {
  const { post, mails, tick } = await setup(t)
  assert.equal((await post('me')).status, 401)
  assert.equal((await post('code', { email: address }, null, 'https://foreign.example')).status, 403)
  assert.equal((await post('code', { email: address + '\r\nBcc: other@example.org' })).status, 400)
  assert.equal(mails.length, 0)
  const response = await post('code', { email: ' Player@Example.ORG ' })
  assert.deepEqual(Object.keys(response), ['status', 'challenge'])
  assert.equal(mails[0].email, address)
  assert.match(mails[0].code, /^\d{6}$/)
  assert.equal((await post('code', { email: address })).status, 429)
  const challenge = response.challenge
  const wrong = mails[0].code === '000000' ? '111111' : '000000'
  for (let n = 0; n < 5; n++) assert.equal((await post('verify', { challenge, code: wrong })).status, 401)
  assert.equal((await post('verify', { challenge, code: mails[0].code })).status, 401)
  tick(61000)
  const newer = await post('code', { email: address })
  const payload = { challenge: newer.challenge, code: mails.at(-1).code }
  const responses = await Promise.all([post('verify', payload), post('verify', payload)])
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 401])
})

test('resending invalidates earlier challenges and codes expire after ten minutes', async (t) => {
  const { post, mails, tick } = await setup(t)
  const first = await post('code', { email: address })
  tick(60000)
  const next = await post('code', { email: address })
  assert.equal((await post('verify', { challenge: first.challenge, code: mails[0].code })).status, 401)
  tick(600000)
  assert.equal((await post('verify', { challenge: next.challenge, code: mails[1].code })).status, 401)
})

test('two devices share one profile, concurrent changes and other accounts stay isolated', async (t) => {
  const { post, login, tick } = await setup(t)
  const a = await login(address, { name: 'Alice', wins: 3, avatar: 'q', email: address })
  tick(61000)
  const b = await login(address, { name: 'Ignored', rating: 1000 })
  const c = await login('new@example.org')
  const own = await post('me', {}, a)
  assert.deepEqual(own.profile, { name: 'Alice', wins: 3, losses: 0, avatar: 'q', rating: 350 })
  assert.deepEqual(own, await post('me', {}, b))
  const other = await post('me', {}, c)
  assert.notEqual(other.id, own.id)
  assert.equal(other.profile.name, '')
  const change = { id: other.id, version: 0, profile: { ...own.profile, name: 'New', wins: 4 } }
  assert.equal((await post('profile', change, a)).version, 1)
  assert.equal((await post('profile', change, b)).status, 409)
  assert.equal((await post('me', {}, b)).profile.name, 'New')
  assert.deepEqual(await post('me', {}, c), other)
  await post('logout', {}, a)
  assert.equal((await post('me', {}, a)).status, 401)
  assert.equal((await post('me', {}, b)).status, 200)
  tick(7 * 86400000)
  assert.equal((await post('me', {}, b)).status, 401)
})

test('missing email credentials leave the game playable and fail closed', async (t) => {
  const { post, url } = await setup(t, { deliver: null })
  assert.equal((await post('status')).emailEnabled, false)
  assert.equal((await post('code', { email: address })).status, 503)
  assert.equal((await post('code', { email: 'x'.repeat(25000) })).status, 413)
  assert.match(await (await fetch(url)).text(), /<title>SakkArena<\/title>/)
  for (const path of [
    '_server/start.mjs',
    '.git/config',
    'data/players.sqlite',
    'assets/%2e%2e/_server/mail.mjs',
  ])
    assert.equal((await fetch(url + '/' + path)).status, 404)
  const wasm = await fetch(url + '/vendor/stockfish/stockfish-18-lite-single.wasm', { method: 'HEAD' })
  assert.equal(wasm.headers.get('content-type'), 'application/wasm')
})

test('email sign-in is disabled until a sender and a provider key are set', () => {
  for (const config of [
    {},
    { MAIL_FROM: 'sender@example.org' },
    { BREVO_API_KEY: 'test-key' },
    { MAIL_FROM: 'sender@example.org', BREVO_API_KEY: '  ' },
    { MAIL_FROM: 'invalid', BREVO_API_KEY: 'test-key' },
    { MAIL_FROM: 'sender@example.org\r\nBcc: other@example.org', BREVO_API_KEY: 'test-key' },
  ]) {
    assert.equal(makeDelivery(config), null)
  }
})

test('Brevo delivers a usable one-time code with a single verified sender', async (t) => {
  const mail = []
  const deliver = makeDelivery(
    { MAIL_FROM: 'sender@example.net', BREVO_API_KEY: 'test-brevo' },
    async (url, settings) => {
      mail.push({ url, settings })
      return Response.json({ messageId: '<message@example.net>' }, { status: 201 })
    },
  )
  const { post } = await setup(t, { deliver })
  assert.equal((await post('status')).emailEnabled, true)
  const request = await post('code', { email: address })
  assert.equal(request.status, 200)
  assert.equal(mail.length, 1)
  const [{ url, settings }] = mail
  assert.equal(url, 'https://api.brevo.com/v3/smtp/email')
  assert.equal(settings.method, 'POST')
  assert.equal(settings.redirect, 'error')
  assert.equal(settings.headers['api-key'], 'test-brevo')
  assert.equal(settings.headers.Authorization, undefined)
  assert.ok(!settings.body.includes('test-brevo'))
  const body = JSON.parse(settings.body)
  assert.deepEqual(body.sender, { name: 'SakkArena', email: 'sender@example.net' })
  assert.deepEqual(
    body.to.map((recipient) => recipient.email),
    [address],
  )
  const code = body.textContent.match(/\b\d{6}\b/)[0]
  assert.ok(body.htmlContent.includes(code))
  assert.ok(!body.subject.includes(code))
  const proof = { challenge: request.challenge, code }
  assert.equal((await post('verify', proof)).status, 200)
  assert.equal((await post('verify', proof)).status, 401)
})

test('Brevo failures do not leak credentials or trigger a second provider', async (t) => {
  const attempts = []
  const deliver = makeDelivery(
    { MAIL_FROM: 'sender@example.org', BREVO_API_KEY: 'test-brevo', RESEND_API_KEY: 'test-resend' },
    async (url, settings) => {
      attempts.push({ url, settings })
      return Response.json({ message: 'provider error' }, { status: 403 })
    },
  )
  const { post } = await setup(t, { deliver })
  assert.deepEqual(await post('code', { email: address }), { status: 502 })
  assert.deepEqual(
    attempts.map((req) => req.url),
    ['https://api.brevo.com/v3/smtp/email'],
  )
  assert.ok(!JSON.stringify(attempts).includes('test-resend'))
})

test('Resend remains available with a verified domain and no Brevo key', async () => {
  const deliver = makeDelivery({ MAIL_FROM: 'sender@example.org', RESEND_API_KEY: 'test-key' }, async () =>
    Response.json({ id: 'message' }),
  )
  await deliver(address, '012345')
})

test('transactional mail is sent over HTTPS and delivery errors never expose provider details', async (t) => {
  let request
  const deliver = await makeDelivery(
    { MAIL_FROM: 'chess@example.org', RESEND_API_KEY: 'test-key' },
    async (url, settings) => {
      request = { url, settings }
      return { ok: false }
    },
  )
  const { post } = await setup(t, { deliver })
  assert.deepEqual(await post('code', { email: address }), { status: 502 })
  assert.equal(request.url, 'https://api.resend.com/emails')
  assert.equal(request.settings.headers.Authorization, 'Bearer test-key')
  const body = JSON.parse(request.settings.body)
  assert.equal(body.to, address)
  assert.match(body.text, /\b\d{6}\b/)
})
