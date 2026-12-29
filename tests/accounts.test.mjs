import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createHash, randomBytes, scryptSync } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { createAccounts } from '../_server/accounts.mjs'
import { createGmail } from '../_server/gmail.mjs'
import { googleLogin } from '../_server/google.mjs'
import { makeDelivery } from '../_server/mail.mjs'
import { serveGame } from '../_server/static.mjs'

const testSalt=randomBytes(16).toString('hex')
const testVerifier=testSalt+':'+scryptSync('fixture',testSalt,32).toString('hex')
const origin = 'https://game.example'
const address = 'player@example.org'
async function setup(t, config = {}) {
  let time = 0
  const mails = []
  const server = createAccounts({
    database: ':memory:',
    adminVerifier:testVerifier,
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
    if (email===config.arenaEmail && !Object.hasOwn(config,'adminVerifier'))
      assert.equal((await post('adminPin',{pin:'fixture'},result.token)).status,200)
    return result.token
  }
  return { url, post, login, mails, close, tick: (ms) => (time += ms) }
}

// Only the key source is replaced. Exercise the same JWT verification as production.
const clientId = '123456789-test.apps.googleusercontent.com'
const keys = await generateKeyPair('RS256')
const localKeys = createLocalJWKSet({ keys: [{ ...(await exportJWK(keys.publicKey)), kid: 'one' }] })
const google = googleLogin(clientId, localKeys)
function signedToken(nonce, claims = {}, key = keys.privateKey) {
  const now = Math.floor(Date.now() / 1000)
  return new SignJWT({
    iss: 'https://accounts.google.com',
    aud: clientId,
    sub: 'google-player',
    email: address,
    email_verified: true,
    iat: now,
    exp: now + 3600,
    nonce,
    ...claims,
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'one' })
    .sign(key)
}

test('Google login is optional, requires a valid web client ID and never needs email delivery', async (t) => {
  assert.equal(googleLogin(undefined), null)
  assert.equal(googleLogin('a-secret'), null)
  const off = await setup(t, { deliver: null })
  assert.deepEqual(await off.post('status'), { status: 200, emailEnabled: false })
  assert.equal((await off.post('google')).status, 503)
  const { url, post } = await setup(t, { google, deliver: null })
  assert.deepEqual(await (await fetch(url + '/health')).json(), {
    ok: true,
    emailEnabled: false,
    googleEnabled: true,
  })
  const config = (await post('status')).google
  assert.equal(config.clientId, clientId)
  const login = { credential: await signedToken(config.nonce), proof: config.proof }
  const replies = await Promise.all([post('google', login), post('google', login)])
  assert.deepEqual(replies.map((r) => r.status).sort(), [200, 401])
  const token = replies.find((r) => r.token).token
  const account = await post('me', {}, token)
  assert.equal(account.profile.rating, 350)
  assert.ok(!JSON.stringify(account).includes(address))
  assert.ok(!JSON.stringify(account).includes('google-player'))
  await post('logout', {}, token)
  assert.equal((await post('me', {}, token)).status, 401)
  assert.equal((await post('google', login)).status, 401)
})

test('Google subject is stable across devices and distinct from other Google and email accounts', async (t) => {
  const { post, login } = await setup(t, { google })
  async function enter(claims, initial) {
    const { nonce, proof } = (await post('status')).google
    const credential = await signedToken(nonce, claims)
    const session = await post('google', { credential, proof, initial })
    assert.equal(session.status, 200)
    return session.token
  }
  const first = await enter({}, { name: 'Vendég', wins: 3, rating: 372 })
  const me = await post('me', {}, first)
  assert.equal(me.profile.wins, 3)
  await post('profile', { version: 0, profile: { ...me.profile, name: 'Mester' } }, first)
  const second = await enter({ email: 'changed@example.org' }, { name: 'Másik' })
  const other = await enter({ sub: 'other-google-player' })
  assert.deepEqual(await post('me', {}, second), await post('me', {}, first))
  assert.equal((await post('me', {}, second)).profile.name, 'Mester')
  assert.notEqual((await post('me', {}, other)).id, me.id)
  assert.notEqual((await post('me', {}, await login(address))).id, me.id)
})

test('Google login rejects untrusted, expired, wrong-audience or mismatched challenges', async (t) => {
  const other = 'https://other.example'
  const { post } = await setup(t, { google, origins: [origin, other] })
  const { nonce, proof } = (await post('status')).google
  const now = Math.floor(Date.now() / 1000)
  for (const claims of [
    { sub: '' },
    { iss: 'https://unknown.example' },
    { aud: 'other' },
    { azp: 'other' },
    { aud: [clientId, 'other'] },
    { exp: now - 60 },
    { iat: now - 700 },
    { iat: now + 60 },
    { nonce: 'wrong' },
  ]) {
    const credential = await signedToken(nonce, claims)
    assert.equal((await post('google', { credential, proof })).status, 401)
  }
  const wrongKey = await generateKeyPair('RS256')
  const invalid = await signedToken(nonce, {}, wrongKey.privateKey)
  assert.equal((await post('google', { credential: invalid, proof })).status, 401)
  const credential = await signedToken(nonce)
  const second = (await post('status')).google
  assert.equal((await post('google', { credential, proof: second.proof })).status, 401)
  assert.equal((await post('google', { credential, proof }, null, other)).status, 401)
  assert.equal((await post('google', { credential, proof }, null, 'https://foreign.example')).status, 403)
  assert.equal((await post('google', { credential, proof })).status, 200)
})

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
  const progress = {
    stars: 4,
    games: 4,
    streak: 1,
    best: 3,
    playedDay: 123,
    wonDay: 123,
    puzzleDay: 123,
    ratings: [334, 350],
  }
  const change = { id: other.id, version: 0, profile: { ...own.profile, name: 'New', wins: 4, progress } }
  assert.equal((await post('profile', change, a)).version, 1)
  assert.equal((await post('profile', change, b)).status, 409)
  assert.equal((await post('me', {}, b)).profile.name, 'New')
  assert.deepEqual((await post('me', {}, b)).profile.progress, progress)
  assert.deepEqual(await post('me', {}, c), other)
  await post('logout', {}, a)
  assert.equal((await post('me', {}, a)).status, 401)
  assert.equal((await post('me', {}, b)).status, 200)
  tick(365 * 86400000)
  assert.equal((await post('me', {}, b)).status, 200)
  await post('logout', {}, b)
  assert.equal((await post('me', {}, b)).status, 401)
})

test('piece choices sync to a second device and a locked choice is discarded', async (t) => {
  const { post, login, tick } = await setup(t)
  const first = await login(address, { wins: 145, pieceSet: 'grandmaster' })
  tick(61000)
  const second = await login(address)
  const { profile, version } = await post('me', {}, second)
  assert.equal(profile.pieceSet, undefined)
  assert.equal(profile.wins, 145)
  const change = { version, profile: { ...profile, pieceSet: 'quartz' } }
  assert.equal((await post('profile', change, first)).version, 1)
  assert.equal((await post('me', {}, second)).profile.pieceSet, 'quartz')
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

const smtp = { SMTP_USER: 'sender.test@gmail.com', SMTP_PASS: 'aaaa bbbb cccc dddd' }

test('incomplete Gmail credentials never enable sign-in or fall back to another provider', () => {
  for (const config of [
    { SMTP_USER: smtp.SMTP_USER },
    { SMTP_PASS: smtp.SMTP_PASS },
    { ...smtp, SMTP_PASS: 'short' },
    { ...smtp, SMTP_USER: 'invalid' },
    { ...smtp, SMTP_USER: smtp.SMTP_USER + '\r\nBcc: other@example.org' },
  ]) {
    assert.equal(makeDelivery({ ...config, MAIL_FROM: address, BREVO_API_KEY: 'test-key' }), null)
  }
})

test('Gmail authenticates over TLS and sends a usable code as the SMTP user', async (t) => {
  const messages = []
  let verified = 0
  const deliver = makeDelivery(smtp, assert.fail, (options) => {
    assert.equal(options.host, 'smtp.gmail.com')
    assert.equal(options.port, 465)
    assert.equal(options.secure, true)
    assert.equal(options.forceAuth, true)
    assert.deepEqual(options.auth, { user: smtp.SMTP_USER, pass: 'aaaabbbbccccdddd' })
    return {
      verify: async () => ++verified,
      async sendMail(mail) {
        messages.push(mail)
        return { accepted: [mail.to] }
      },
    }
  })
  await deliver.verify()
  assert.equal(verified, 1)
  assert.equal(messages.length, 0)
  const { post } = await setup(t, { deliver })
  assert.deepEqual(await post('status'), { status: 200, emailEnabled: true })
  const request = await post('code', { email: address })
  assert.equal(request.status, 200)
  assert.equal(messages.length, 1)
  const [mail] = messages
  assert.deepEqual(mail.from, { name: 'SakkArena', address: smtp.SMTP_USER })
  assert.equal(mail.to, address)
  const code = mail.text.match(/\b\d{6}\b/)[0]
  assert.ok(!mail.subject.includes(code))
  assert.ok(!JSON.stringify(mail).includes('aaaabbbbccccdddd'))
  const proof = { challenge: request.challenge, code }
  assert.equal((await post('verify', proof)).status, 200)
  assert.equal((await post('verify', proof)).status, 401)
  await deliver(address, '012345')
  assert.match(messages[1].text, /\b012345\b/)
  assert.match(messages[1].html, />012345</)
  assert.doesNotMatch(messages[1].html, /<img|<script|https?:/i)
  await assert.rejects(deliver(address + ',second@example.org', '123456'))
  await assert.rejects(deliver(address, '1'))
  assert.equal(messages.length, 2)
})

test('Gmail errors and refused recipients do not expose secrets or trigger a second send', async (t) => {
  const attempts = []
  const deliver = makeDelivery(
    { ...smtp, MAIL_FROM: address, RESEND_API_KEY: 'test-key' },
    () => attempts.push('HTTP'),
    () => ({
      async sendMail(mail) {
        attempts.push(mail.to)
        if (mail.to === address) throw new Error(smtp.SMTP_PASS)
        return { accepted: [] }
      },
    }),
  )
  const { post } = await setup(t, { deliver })
  for (const email of [address, 'other@example.org']) {
    assert.deepEqual(await post('code', { email }), { status: 502 })
  }
  assert.deepEqual(attempts, [address, 'other@example.org'])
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
  assert.ok(body.html.includes(body.text.match(/\b\d{6}\b/)[0]))
})

const gmailOrigin = 'https://sakkarena.up.railway.app'
const gmailScope = 'https://www.googleapis.com/auth/gmail.send'
const sender = 'example.sender@gmail.com'

async function gmailFixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'sakkarena-gmail-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const env = {
    GMAIL_CLIENT_ID: clientId,
    GMAIL_CLIENT_SECRET: 'private-client-secret',
    MAIL_FROM: sender,
    ACCOUNT_SECRET: randomBytes(32).toString('hex'),
  }
  let now = Date.now()
  const provider = {
    claims: { email: sender },
    scope: 'openid email ' + gmailScope,
    calls: [],
    messages: [],
    logs: [],
  }
  async function request(url, options) {
    assert.equal(options.method, 'POST')
    assert.equal(options.redirect, 'error')
    if (url === 'https://oauth2.googleapis.com/token') {
      const fields = Object.fromEntries(options.body)
      provider.calls.push(fields)
      assert.equal(fields.client_secret, env.GMAIL_CLIENT_SECRET)
      if (fields.grant_type === 'refresh_token') {
        assert.equal(fields.refresh_token, 'private-refresh')
        if (provider.revoked) return Response.json({ error: 'invalid_grant' }, { status: 400 })
        return Response.json({ access_token: 'fresh', expires_in: 3600 })
      }
      assert.equal(fields.grant_type, 'authorization_code')
      assert.equal(fields.redirect_uri, gmailOrigin + '/gmail/callback')
      return Response.json({
        id_token: await signedToken(provider.nonce, provider.claims),
        scope: provider.scope,
        access_token: 'initial',
        refresh_token: 'private-refresh',
        expires_in: 3600,
      })
    }
    assert.equal(url, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send')
    const { raw } = JSON.parse(options.body)
    if (provider.disabled || raw === undefined) {
      if (raw === undefined) assert.equal(options.body, '{}')
      return Response.json(
        {
          error: {
            message: env.GMAIL_CLIENT_SECRET,
            status: provider.disabled ? 'PERMISSION_DENIED' : 'INVALID_ARGUMENT',
            details: provider.disabled ? [{ reason: 'SERVICE_DISABLED' }] : [],
          },
        },
        { status: provider.disabled ? 403 : 400 },
      )
    }
    assert.match(raw, /^[a-zA-Z0-9_-]+$/)
    provider.messages.push({
      mime: Buffer.from(raw, 'base64url').toString(),
      auth: options.headers.Authorization,
    })
    if (provider.fail) return Response.json({ error: env.GMAIL_CLIENT_SECRET }, { status: 401 })
    return Response.json({ id: 'mail-id' })
  }
  const restart = (changes) =>
    createGmail({ ...env, ...changes }, directory, {
      request,
      keys: localKeys,
      now: () => now,
      log: (line) => provider.logs.push(line),
    })
  const gmail = await restart()
  const { post, url } = await setup(t, { gmail })
  const connect = (origin = gmailOrigin) =>
    fetch(url + '/gmail/connect', {
      method: 'POST',
      redirect: 'manual',
      headers: { Origin: origin },
    })
  async function start() {
    const response = await connect()
    assert.equal(response.status, 303)
    const cookie = response.headers.get('set-cookie')
    assert.match(cookie, /HttpOnly; Secure; SameSite=Lax/)
    const google = new URL(response.headers.get('location'))
    assert.equal(google.origin, 'https://accounts.google.com')
    const query = google.searchParams
    assert.deepEqual(query.get('scope').split(' '), ['openid', 'email', gmailScope])
    assert.equal(query.get('access_type'), 'offline')
    assert.equal(query.get('code_challenge_method'), 'S256')
    assert.ok(!google.href.includes(env.GMAIL_CLIENT_SECRET))
    provider.nonce = query.get('nonce')
    async function finish(session = cookie.split(';')[0], state = query.get('state')) {
      const result = await fetch(url + '/gmail/callback?code=private-code&state=' + state, {
        headers: { cookie: session },
        redirect: 'manual',
      })
      assert.equal(result.status, 303)
      assert.equal(result.headers.get('referrer-policy'), 'no-referrer')
      return result.headers.get('location')
    }
    return { finish, challenge: query.get('code_challenge') }
  }
  return { directory, provider, connect, start, restart, url, post, advance: (ms) => (now += ms) }
}

test('Gmail diagnostics identify a disabled project without sending mail or leaking Google errors', async (t) => {
  const { provider, start, restart } = await gmailFixture(t)
  assert.equal(await (await start()).finish(), '/gmail')
  provider.disabled = true
  const gmail = await restart({ GMAIL_CHECK_ON_START: '1' })
  assert.equal(gmail.issue, 'api-disabled')
  const { url, post } = await setup(t, { gmail })
  const html = await (await fetch(url + '/gmail')).text()
  assert.match(html, /Gmail API nincs bekapcsolva/)
  assert.ok(!html.includes(sender) && !html.includes('private-client-secret'))
  assert.deepEqual(provider.logs, ['Gmail API check HTTP 403 api-disabled project=123456789'])
  assert.equal(provider.messages.length, 0)
  assert.deepEqual(await post('code', { email: address }), { status: 502 })
  assert.equal(provider.logs[1], 'Gmail API send HTTP 403 api-disabled project=123456789')
  provider.disabled = false
  assert.equal((await restart({ GMAIL_CHECK_ON_START: '1' })).issue, null)
  assert.equal(provider.logs.at(-1), 'Gmail API check HTTP 400 request-validation')
  assert.equal(provider.messages.length, 0)
  assert.equal((await post('code', { email: 'new@example.org' })).status, 200)
  assert.equal(gmail.issue, null)
  assert.equal(provider.messages.length, 1)
})

test('Gmail OAuth binds the session, sender, nonce and sending permission before enabling login', async (t) => {
  const { post, url, provider, start, connect, advance, restart } = await gmailFixture(t)
  assert.equal((await connect('https://foreign.example')).status, 404)
  assert.equal((await post('code', { email: address })).status, 503)
  assert.equal((await restart({ GMAIL_CLIENT_SECRET: '' })).incomplete, true)
  const html = await (await fetch(url + '/gmail')).text()
  assert.ok(!html.includes(sender) && !html.includes('private-client-secret'))
  const { finish } = await start()
  assert.equal(await finish('bad-cookie'), '/gmail?error=expired')
  assert.equal(await finish(undefined, 'wrong-state'), '/gmail?error=expired')
  advance(600001)
  assert.equal(await finish(), '/gmail?error=expired')
  assert.equal(provider.calls.length, 0)
  for (const claims of [
    { email: address },
    { email: sender, email_verified: false },
    { email: sender, nonce: 'bad' },
  ]) {
    provider.claims = claims
    const attempt = await start()
    assert.equal(await attempt.finish(), '/gmail?error=sender')
    assert.equal(await attempt.finish(), '/gmail?error=expired')
  }
  provider.claims = { email: sender }
  provider.scope = 'openid email'
  assert.equal(await (await start()).finish(), '/gmail?error=denied')
  assert.deepEqual(await post('status'), { status: 200, emailEnabled: false })
  assert.equal(provider.messages.length, 0)
})

test('Gmail API sends a working OTP, protects secrets, refreshes after restart and stops on revocation', async (t) => {
  const { post, url, provider, start, restart, advance, directory } = await gmailFixture(t)
  const { finish, challenge } = await start()
  assert.equal(await finish(), '/gmail')
  assert.equal(provider.messages.length, 0)
  assert.equal(createHash('sha256').update(provider.calls[0].code_verifier).digest('base64url'), challenge)
  const stored = await readFile(join(directory, 'gmail-grant.jwe'), 'utf8')
  assert.ok(!stored.includes('private-refresh') && !stored.includes('private-client-secret'))
  assert.equal((await restart({ MAIL_FROM: 'other@gmail.com' })).deliver, null)
  assert.equal((await fetch(url + '/gmail-grant.jwe')).status, 404)
  assert.deepEqual(await post('status'), { status: 200, emailEnabled: true })
  const request = await post('code', { email: address })
  assert.equal(request.status, 200)
  const [{ mime, auth }] = provider.messages
  assert.equal(auth, 'Bearer initial')
  assert.ok(mime.includes('From: SakkArena <' + sender + '>'))
  assert.ok(mime.includes('To: ' + address + '\r\n'))
  assert.ok(!mime.includes('private-'))
  assert.match(mime, /multipart\/alternative/i)
  assert.match(mime, /text\/html/i)
  const code = mime.match(/\r\n(\d{6})\r\n/)[1]
  assert.equal((await post('verify', { challenge: request.challenge, code })).status, 200)
  provider.fail = true
  assert.deepEqual(await post('code', { email: 'second@example.org' }), { status: 502 })
  assert.equal(provider.messages.length, 2)
  provider.fail = false
  const next = await restart()
  await Promise.all([next.deliver(address, '001234'), next.deliver(address, '012345')])
  assert.equal(provider.calls.length, 2)
  assert.equal(provider.messages[2].auth, 'Bearer fresh')
  assert.equal(provider.messages[3].auth, 'Bearer fresh')
  advance(3600000)
  provider.revoked = true
  await assert.rejects(next.deliver(address, '000001'))
  assert.equal(next.deliver, null)
  assert.equal((await restart()).deliver, null)
  assert.equal(provider.messages.length, 4)
})

test('Aréna is exclusive to the verified address and remembers selection', async (t) => {
  const { post, login } = await setup(t, { arenaEmail: address })
  const forged = { name: 'Beni', arena: true, pieceSet: 'arena', wins: 1000 }
  const a = await login(address, { name: 'Beni' }),
    b = await login('other@example.org', forged)
  const own = await post('me', {}, a)
  assert.equal(own.profile.arena, true)
  assert.equal(own.profile.pieceSet, 'arena')
  for (const token of [a, b]) {
    const save = await post('profile', { version: 0, profile: forged }, token)
    assert.equal(save.status, 200)
    const { profile } = await post('me', {}, token)
    assert.equal(profile.arena === true, token === a)
    assert.equal(profile.pieceSet === 'arena', token === a)
  }
  await post('profile', { version: 1, profile: { name: 'Beni', pieceSet: 'wood' } }, a)
  assert.equal((await post('me', {}, a)).profile.pieceSet, 'wood')
})

test('only the configured owner may allocate gifts or see reports', async (t) => {
  const { login, post } = await setup(t, { arenaEmail: address })
  const admin = await login(address, { name: 'Beni' })
  const other = await login('other@example.org', {
    name: 'Beni',
    arena: true,
    owned: ['nova'],
    pieceSet: 'nova',
  })
  const { id, profile } = await post('me', {}, other)
  assert.ok(!profile.owned && !profile.arena && !profile.pieceSet)
  for (const path of ['players', 'reviews', 'gift', 'dismiss'])
    assert.equal((await post(path, { id, item: 'nova' }, other)).status, 403)
  assert.equal((await post('players', { q: 'beni' }, admin)).results.length, 2)
  assert.equal((await post('gift', { id, item: 'arena' }, admin)).status, 400)
  for (const item of ['nova', 0]) {
    assert.equal((await post('gift', { id, item }, admin)).status, 200)
    assert.equal((await post('gift', { id, item }, admin)).status, 409)
  }
  assert.equal((await post('frame', { frame: 0 }, other)).status, 200)
  assert.equal((await post('frame', { frame: 1 }, other)).status, 403)
  await post('profile', { version: 0, profile: { pieceSet: 'nova' } }, other)
  assert.equal((await post('me', {}, other)).profile.pieceSet, 'nova')
  assert.equal((await post('me', {}, other)).frame, 0)
})
test('concurrent spins yield only one frame per Budapest date', async (t) => {
  const { login, post, tick } = await setup(t)
  const token = await login()
  const spin = () => post('spin', {}, token)
  assert.deepEqual((await Promise.all([spin(), spin()])).map((r) => r.status).sort(), [200, 409])
  tick(23 * 3600000)
  const r = await spin()
  assert.equal(new Set(r.frames).size, 2)
  assert.equal(r.ready, false)
})
test('only long, regular post-opening move times generate a review', async () => {
  const { pattern } = await import('../_server/club.mjs')
  assert.equal(pattern(Array(23).fill(2000)), undefined)
  assert.equal(pattern(Array(30).fill(100)), undefined)
  assert.equal(pattern(Array.from({ length: 30 }, (_, i) => 200 * i)), undefined)
  assert.equal(pattern(Array(24).fill(2100)).close, 16)
})

test('a gifted Grandmaster set stays selectable at zero wins without unlocking other tiers', async (t) => {
  const { post, login } = await setup(t, { arenaEmail: address })
  const admin = await login(address)
  const user = await login('friend@example.org')
  const { id } = await post('me', {}, user)
  assert.equal((await post('gift', { id, item: 'grandmaster' }, user)).status, 403)
  assert.equal((await post('gift', { id, item: 'grandmaster' }, admin)).status, 200)
  for (const [version, pieceSet] of ['master', 'grandmaster'].entries()) {
    assert.equal((await post('profile', { version, profile: { pieceSet } }, user)).status, 200)
    const { profile } = await post('me', {}, user)
    assert.equal(profile.wins, 0)
    assert.equal(profile.pieceSet, version === 0 ? undefined : 'grandmaster')
  }
})

test('styles and secret sets require actual grants, including for the owner', async (t) => {
  const { login, post } = await setup(t, { arenaEmail: address })
  const admin = await login(address),
    player = await login('friend@example.org')
  const { id, rewards } = await post('me', {}, player)
  const style = { aura: 'polar', title: 'mate' }
  for (const user of [admin, player]) assert.equal((await post('style', style, user)).status, 403)
  await post(
    'profile',
    { version: 0, profile: { owned: ['mate', 'nebula'], pieceSet: 'nebula', wins: 999 } },
    player,
  )
  assert.equal((await post('me', {}, player)).profile.pieceSet, undefined)
  for (const item of ['mate', 'polar', 'nebula', 'cup1', 'medal' + rewards.month]) {
    assert.equal((await post('gift', { id, item }, player)).status, 403)
    assert.equal((await post('gift', { id, item }, admin)).status, 200)
  }
  assert.equal((await post('style', style, player)).status, 200)
  const saved = await post('me', {}, player)
  assert.equal(saved.rewards.title, 'mate')
  assert.equal(saved.rewards.aura, 'polar')
  assert.equal(saved.rewards.monthly, 0)
  assert.equal(saved.profile.wins, 999)
})
test('Budapest season rolls over, retaining earned prizes and excluding guests', async () => {
  const { club } = await import('../_server/club.mjs')
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(':memory:')
  db.exec("CREATE TABLE players(id TEXT PRIMARY KEY);INSERT INTO players VALUES('a'),('b')")
  let now = Date.parse('2026-03-31T21:59Z')
  const c = club(db, () => now, Error)
  const seats = ['a', 'b'].map((id) => ({ player: { identity: { id, registered: true } } }))
  const game = {
    seats,
    winner: seats[0],
    match: { options: { minutes: 3 }, game: { isCheckmate: () => true } },
    durations: [[], []],
  }
  for (let i = 0; i < 25; i++) c.review(game)
  now += 120000
  assert.equal(c.read('a').monthly, 0)
  for (const item of ['bolt', 'mate', 'polar', 'nebula', 'eclipse', 'title2026-03', 'medal2026-03'])
    assert.ok(c.read('a').owned.includes(item))
  assert.deepEqual(c.read('b').owned, [])
  seats[1].player.identity.registered = false
  c.review(game)
  assert.equal(c.read('a').wins, 25)
  assert.deepEqual(c.read('a').items, ['paris', 'london', 'madrid', 'niagara', 'tokyo', 'dubai'])
  assert.deepEqual(c.read('b').items, [])
  assert.equal(c.read('a').coins, 275)
  assert.equal(c.read('b').coins, 10)
  db.close()
})

test('daily coins, weekly bonus, purchases and effects are account-bound and atomic', async (t) => {
  const { login, post, tick } = await setup(t)
  const token = await login()
  const call = (path, item) => post(path, { item, coins: 900, price: 0 }, token)
  assert.equal((await call('me')).rewards.coins, 5)
  assert.equal((await call('club')).coins, 5)
  assert.equal((await call('effect', 'fireworks')).status, 403)
  assert.equal((await call('buy', 'lava')).status, 409)
  assert.equal((await call('buy', '__proto__')).status, 400)
  for (let i = 1; i <= 6; i++) {
    tick(86400000)
    const data = await call('club')
    assert.equal(data.chain, i + 1)
    assert.equal(data.coins, (i + 1) * 5 + (i === 6 ? 100 : 0))
  }
  const results = await Promise.all([call('buy', 'lava'), call('buy', 'lava')])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
  assert.equal((await call('buy', 'fireworks')).coins, 35)
  assert.equal((await call('effect', 'fireworks')).effect, 'fireworks')
  assert.equal((await call('effect', 'lava')).status, 403)
  assert.deepEqual((await call('me')).rewards.items, ['lava', 'fireworks'])
  assert.equal((await call('effect', '')).effect, '')
  tick(2 * 86400000)
  const fresh = await post('club', {}, await login())
  assert.equal(fresh.chain, 1)
  assert.equal(fresh.coins, 40)
  assert.ok(fresh.owned.includes('seven'))
})

test('city scenery can be bought once or earned, independently of editable profile wins', async (t) => {
  const { login, post, tick } = await setup(t)
  const token = await login(address, { wins: 100 })
  assert.deepEqual((await post('me', {}, token)).rewards.items, [])
  const buy = () => post('buy', { item: 'paris' }, token)
  assert.equal((await buy()).status, 409)
  for (let day = 1; day <= 6; day++) {
    tick(86400000)
    await post('club', {}, token)
  }
  assert.equal((await buy()).coins, 75)
  assert.equal((await buy()).status, 409)
  assert.deepEqual((await post('me', {}, token)).rewards.items, ['paris'])
})

test('owner gifts, expiring codes, unique redemption and server-side pricing', async (t) => {
  const { login, post, tick } = await setup(t, { arenaEmail: address })
  const admin = await login(address),
    recipient = await login('friend@example.org')
  const run = (op, args = {}) => post('admin', { op, ...args }, admin)
  const { id } = await post('me', {}, recipient)
  for (const op of [
    'dashboard',
    'moderate',
    'notice',
    'double',
    'generate',
    'reports',
    'history',
    'maintenance',
    'badge',
    'cup',
    'sale',
  ])
    assert.equal((await post('admin', { op, id }, recipient)).status, 403)
  assert.equal((await post('gift', { id, item: 'coins', amount: -20 }, admin)).status, 400)
  assert.equal((await post('gift', { id, item: 'coins', amount: 150 }, admin)).status, 200)
  for (const item of ['paris', 'lightning', 'lava'])
    assert.equal((await post('gift', { id, item }, admin)).status, 200)
  await run('badge', { name: 'Királyvadász' })
  const state = await run('dashboard')
  assert.equal(state.players, 2)
  const spec = { hours: 1, limit: 1, item: state.badges[0].id }
  const { code } = await run('generate', spec)
  assert.equal((await post('redeem', { code }, recipient)).status, 200)
  assert.equal((await post('redeem', { code }, admin)).status, 409)
  assert.equal((await post('club', {}, recipient)).badges[0].name, 'Királyvadász')
  const coins = await run('generate', { ...spec, item: 'coins', amount: 50, limit: 3 })
  const use = () => post('redeem', { code: coins.code }, recipient)
  assert.deepEqual((await Promise.all([use(), use()])).map((r) => r.status).sort(), [200, 409])
  assert.equal((await run('history')).rows.length, 6)
  await run('sale', { hours: 1, item: 'ocean', percent: 50 })
  assert.equal((await post('buy', { item: 'ocean', quotedPrice: 1 }, recipient)).status, 409)
  assert.equal((await post('buy', { item: 'ocean', quotedPrice: 30 }, recipient)).coins, 175)
  assert.equal((await run('dashboard')).sales[0].total, 1)
  tick(3600000)
  assert.equal((await post('redeem', { code: coins.code }, admin)).status, 409)
  assert.equal((await post('club', {}, recipient)).sale, null)
})
test('moderation, owner protection, reports and service pause', async (t) => {
  const { login, post, tick } = await setup(t, { arenaEmail: address })
  const admin = await login(address)
  const email = 'friend@example.org',
    user = await login(email, { avatar: 'q' })
  const { id } = await post('me', {}, user)
  const run = (op, args = {}) => post('admin', { op, ...args }, admin)
  const mod = (mode) => run('moderate', { id, reason: 'teszt', mode, hours: 1 })
  await post('report', { subject: 'teszt', reason: 'ok' }, user)
  const reports = await run('reports')
  assert.equal(reports.rows.length, 1)
  await run('resolve', { report: reports.rows[0].id })
  assert.equal((await run('reports')).rows.length, 0)
  await mod('avatar')
  assert.equal((await post('me', {}, user)).profile.avatar, 'n')
  await mod('warn')
  assert.equal((await post('pulse', {}, user)).warning.detail, 'teszt')
  await run('notice', { text: 'Sziasztok' })
  assert.equal((await post('pulse')).notice.text, 'Sziasztok')
  await run('maintenance', { on: true })
  assert.equal((await post('me', {}, user)).status, 503)
  assert.equal((await post('pulse')).maintenance, true)
  assert.equal((await run('maintenance', { on: false })).status, 200)
  assert.equal(
    (await run('moderate', { id: (await post('me', {}, admin)).id, mode: 'permanent', reason: 'test' }))
      .status,
    403,
  )
  await mod('ban')
  assert.equal((await post('me', {}, user)).status, 401)
  tick(3600001)
  assert.equal((await post('adminPin', {pin:'fixture'}, admin)).status,200)
  const again = await login(email)
  await mod('permanent')
  assert.equal((await post('me', {}, again)).status, 401)
  assert.ok((await run('inspect', { id })).ban)
  await mod('lift')
  assert.ok(!(await run('inspect', { id })).ban)
})
test('double event expires and tournament prize settings respect exclusive sets', async (t) => {
  const { login, post, tick } = await setup(t, { arenaEmail: address })
  const admin = await login(address),
    member = await login('test@example.org')
  const run = (op, args = {}) => post('admin', { op, ...args }, admin)
  await run('double', { hours: 2 })
  assert.equal((await post('me', {}, member)).rewards.coins, 10)
  assert.equal((await post('club', {}, member)).double, true)
  tick(7200000)
  assert.equal((await post('adminPin', {pin:'fixture'}, admin)).status,200)
  assert.equal((await post('club', {}, member)).double, false)
  assert.equal((await run('cup', { name: 'Kupa', size: 4, item: 'arena' })).status, 400)
  assert.equal((await run('cup', { name: 'Kupa', size: 4, item: 'goldRain' })).status, 200)
  assert.equal((await run('dashboard')).cup.prize.item, 'goldRain')
  await run('cancelCup')
  assert.equal((await run('dashboard')).cup, null)
})
test('studio access, gifts, ranks, timed claims, clan moderation and audit', async (t) => {
  const { post, login, tick } = await setup(t, { arenaEmail: address })
  const owner = await login(address),
    user = await login('friend@example.org', { name: 'Próba' })
  const { id } = await post('me', {}, user)
  const run = (op, args = {}) => post('admin', { op, ...args }, owner)
  for (const op of [
    'bulk',
    'record',
    'letter',
    'weekly',
    'limited',
    'newRank',
    'assignRank',
    'stealth',
    'teams',
    'kick',
    'deleteClan',
    'renameClan',
    'undoGift',
    'audit',
  ])
    assert.equal((await post('admin', { op, id }, user)).status, 403)
  assert.equal((await post('players', { q: 'FRIEND@example.org' }, owner)).results[0].id, id)
  assert.equal((await post('players', { q: 'friend@example.org' }, user)).status, 403)
  assert.equal((await run('bulk', { all: true, item: 'chests', amount: 3 })).count, 2)
  const info = await run('record', { id })
  assert.equal(info.last, 0)
  assert.equal(info.chests, 3)
  const undo = { id, receipt: info.receipts[0].id }
  assert.equal((await run('undoGift', undo)).status, 200)
  assert.equal((await run('undoGift', undo)).status, 409)
  assert.equal((await run('record', { id })).chests, 0)
  assert.equal((await run('letter', { id, text: 'Szia' })).count, 1)
  assert.match((await post('me', {}, user)).rewards.mail[0].text, /Szia/)
  const spec = { a: '#44ccff', b: '#bb44ff', name: 'Lovag' }
  assert.equal((await run('newRank', { ...spec, a: 'invalid' })).status, 400)
  const rank = (await run('newRank', spec)).ranks[0]
  await run('assignRank', { id, rank: rank.id })
  assert.equal((await post('me', {}, user)).rewards.rank.name, 'Lovag')
  await run('weekly', { name: 'Mester', metric: 'games', goal: 4, count: 1 })
  await run('limited', { name: 'Tavasz', item: 'nova', hours: 1 })
  const { rewards } = await post('hub', {}, user)
  assert.equal(rewards.weekly.goal, 4)
  const event = rewards.limited.id
  assert.equal((await post('claimEvent', { event }, user)).status, 200)
  assert.equal((await post('claimEvent', { event }, user)).status, 409)
  tick(3600001)
  assert.equal((await post('adminPin', {pin:'fixture'}, owner)).status,200)
  assert.equal((await post('claimEvent', { event }, owner)).status, 409)
  assert.ok((await post('me', {}, user)).rewards.owned.includes('nova'))
  const { current: code } = await post('hub', { action: 'create', name: 'Huszárok' }, user)
  assert.equal((await run('renameClan', { code, name: 'Bástyák' })).status, 200)
  assert.equal((await run('teams')).teams[0].name, 'Bástyák')
  assert.equal((await run('kick', { code, id })).status, 200)
  assert.equal((await run('teams')).teams.length, 0)
  assert.ok((await run('audit')).rows.some((x) => x.kind === 'kick'))
})

test('header balance and mailbox counts are private and follow gifts and read status', async (t) => {
  const { login, post } = await setup(t, { arenaEmail: address })
  const owner = await login(address),
    token = await login('reader@example.org')
  const { id } = await post('me', {}, token)
  const initial = await post('pulse', {}, token)
  assert.equal(initial.unread, 0)
  await post('gift', { id, item: 'coins', amount: 17 }, owner)
  const fresh = await post('pulse', {}, token)
  assert.equal(fresh.coins, initial.coins + 17)
  assert.equal(fresh.unread, 1)
  assert.equal((await post('pulse', {}, owner)).unread, 0)
  assert.equal((await post('pulse')).coins, undefined)
  await post('hub', { action: 'read' }, token)
  assert.equal((await post('pulse', {}, token)).unread, 0)
})

test('owner tools, secret access, edition limits, recovery and chest settings', async (t) => {
  const { login, post } = await setup(t, { arenaEmail: address })
  const owner = await login(address),
    guest = await login('friend@example.org', { wins: 9 })
  const target = (await post('me', {}, guest)).id
  const self = (await post('me', {}, owner)).id
  const call = (op, fields = {}, token = owner) => post('vault', { op, target, ...fields }, token)
  for (const op of [
    'preview',
    'config',
    'shop',
    'access',
    'letter',
    'odds',
    'restore',
    'founder',
    'history',
    'buy',
  ]) {
    assert.equal((await call(op, {}, guest)).status, 403)
  }
  assert.equal((await call('preview')).allowed, true)
  assert.equal((await call('access', { allow: true })).status, 200)
  for (const id of [self, target]) await post('gift', { id, item: 'coins', amount: 20000 }, owner)
  const buy = { item: 'relic0', price: 10000 }
  assert.equal((await call('buy', buy, guest)).serials.relic0, '001/001')
  assert.equal((await call('buy', buy)).status, 409)
  const series = { item: 'relic10', price: 2500 }
  assert.equal((await call('buy', series)).serials.relic10, '001/100')
  assert.equal((await call('buy', series, guest)).serials.relic10, '002/100')
  assert.equal((await call('odds', { values: [80, 30, 20, 10] })).status, 409)
  assert.equal((await call('odds', { values: [0, 100, 100, 0] })).status, 200)
  assert.equal((await post('hub', { action: 'daily' }, guest)).reveal.winner, 5)
  assert.equal((await call('founder')).status, 200)
  assert.equal((await call('founder')).status, 409)
  await call('backup')
  const snapshot = (await call('history')).history[0].id
  const me = await post('me', {}, guest)
  await post('profile', { version: me.version, profile: { wins: 1 } }, guest)
  assert.equal((await call('restore', { snapshot })).status, 200)
  assert.equal((await post('me', {}, guest)).profile.wins, 9)
  await call('letter', { text: 'Üdv!' })
  assert.equal((await post('club', {}, guest)).mail[0].official, true)
  await call('access', { allow: false })
  assert.equal((await call('shop', {}, guest)).status, 403)
})

test('weekly auction holds funds, refunds outbid players and closes once at Budapest midnight', async t=>{
  let time=Date.parse('2026-03-29T21:59:50Z')
  const {login,post}=await setup(t,{arenaEmail:address,now:()=>time})
  const a=await login(), b=await login('buyer@example.org')
  const market=(token,op='market',fields={})=>post('vault',{op,...fields},token)
  for(const token of [a,b]){
    const {id}=await post('me',{},token)
    for(let i=0;i<3;i++) await post('gift',{id,item:'coins',amount:20000},a)
  }
  const {item,coins}=await market(a)
  assert.equal(item,'lot20260323')
  const bid=(token,amount)=>market(token,'bid',{item,amount})
  for(const n of [999,1000.5,coins+1]) assert.equal((await bid(a,n)).status,409)
  assert.equal((await bid(a,1000)).coins,coins-1000)
  assert.equal((await bid(b,1099)).status,409)
  assert.equal((await bid(b,1100)).leading,true)
  assert.equal((await market(a)).coins,coins)
  time+=10000
  assert.equal((await bid(a,2000)).status,409)
  assert.equal((await market(b)).serials[item],'001/001')
  assert.equal((await market(b)).item,'lot20260330')
  assert.equal((await market(a)).owned.includes(item),false)
  const buy=token=>market(token,'signed',{item:'signed0',price:55000})
  const results=await Promise.all([buy(a),buy(b)])
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
  assert.equal(results.find(r=>r.status===200).serials.signed0,'001/001')
})

test('ULTRA is purchase-only with one shared public and private copy',async t=>{
  const {login,post}=await setup(t,{arenaEmail:address})
  const admin=await login(),player=await login('buyer@example.org')
  const buy=token=>post('vault',{op:'buy',item:'ultra',price:356000},token)
  assert.equal((await buy(player)).status,409)
  for(const token of [admin,player]){
    const {id}=await post('me',{},token)
    await post('gift',{id,item:'coins',amount:400000},admin)
    assert.notEqual((await post('gift',{id,item:'ultra'},admin)).status,200)
  }
  const wallet=await post('club',{},player)
  assert.equal((await buy(player)).coins,wallet.coins-356000)
  assert.equal((await post('vault',{op:'shop'},admin)).ultraSold,true)
  assert.equal((await buy(admin)).status,409)
  assert.equal((await post('me',{},player)).rewards.serials.ultra,'001/001')
})

test('owner PIN protects privileged routes and login sends one short-lived golden notice',async t=>{
  const salt=randomBytes(16).toString('hex')
  const adminVerifier=salt+':'+scryptSync('test',salt,32).toString('hex')
  const {post,login,tick}=await setup(t,{arenaEmail:address,adminVerifier})
  const owner=await login()
  const guest=await login('other@example.org')
  const event=(await post('pulse')).arrival
  assert.ok(event)
  assert.equal((await post('pulse',{},guest)).arrival,event)
  assert.equal((await post('adminPin',{pin:'test'},guest)).status,403)
  assert.equal((await post('admin',{op:'live'},owner)).status,403)
  assert.equal((await post('vault',{op:'config'},owner)).status,403)
  assert.equal((await post('adminPin',{pin:'wrong'},owner)).status,403)
  assert.equal((await post('adminPin',{pin:'test'},owner)).status,200)
  await post('hub',{action:'daily'},guest)
  const d=await post('admin',{op:'live'},owner)
  assert.equal(d.players,2)
  assert.equal(d.chests,1)
  assert.equal(d.collectors.length,2)
  tick(16*60000)
  assert.equal((await post('pulse')).arrival,null)
  assert.equal((await post('admin',{op:'live'},owner)).status,403)
  for(let i=0;i<5;i++) assert.equal((await post('adminPin',{pin:'wrong'},owner)).status,403)
  assert.equal((await post('adminPin',{pin:'test'},owner)).status,429)
})
