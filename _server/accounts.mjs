import { verifyPin } from './owner.mjs'
import { club } from './club.mjs'
import { createServer } from 'node:http'
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { profile } from '../src/profile.js'
import { validAddress } from './mail.mjs'
import { createCommunity } from './community.mjs'
import { gmailPage } from './gmail-page.mjs'

const minute = 60_000
const permanent = Number.MAX_SAFE_INTEGER
const randomId = () => randomBytes(32).toString('base64url')
const validId = (value) => typeof value === 'string' && /^[\w-]{43}$/.test(value)

class RequestError extends Error {
  constructor(status) {
    super()
    this.status = status
  }
}

async function readJson(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new RequestError(415)
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > (req.url === '/google' ? 32_000 : 24_000)) throw new RequestError(413)
    chunks.push(chunk)
  }
  let body
  try {
    body = JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    throw new RequestError(400)
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RequestError(400)
  return body
}

export function createAccounts({
  database,
  secret,
  origins,
  deliver,
  gmail,
  google,
  now = Date.now,
  arenaEmail,
  adminVerifier,
  railway = false,
  serveGame,
}) {
  if (typeof secret !== 'string' || secret.length < 32 || !origins.length || !database)
    throw new Error('Missing account configuration')
  const db = new DatabaseSync(database)
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000')
  db.exec(
    [
      'CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, address TEXT UNIQUE NOT NULL, data TEXT NOT NULL, version INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id), expires INTEGER NOT NULL)',
      'CREATE INDEX IF NOT EXISTS expiration ON sessions(expires)',
      'CREATE TABLE IF NOT EXISTS codes (challenge TEXT PRIMARY KEY, user TEXT UNIQUE NOT NULL, proof TEXT NOT NULL, tries INTEGER NOT NULL, expires INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS quotas (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS used_nonces (nonce TEXT PRIMARY KEY, expires INTEGER NOT NULL)',
    ].join(';'),
  )
  const digest = (value) => createHmac('sha256', secret).update(value).digest('hex')
  const arenaOwner = arenaEmail && digest('email:' + arenaEmail.trim().toLowerCase())
  // Keep the remaining attempts and delivery limits across restarts and sleep.
  function prune() {
    db.prepare('DELETE FROM codes WHERE expires <= ?').run(now())
    db.prepare('DELETE FROM quotas WHERE expires <= ?').run(now())
    db.prepare('DELETE FROM used_nonces WHERE expires <= ?').run(now())
    db.prepare('DELETE FROM sessions WHERE expires <= ?').run(now())
  }
  function limit(key, count, duration) {
    const result = db
      .prepare(
        'INSERT INTO quotas VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count=count+1 WHERE count < ?',
      )
      .run(key, now() + duration, count)
    if (!result.changes) throw new RequestError(429)
  }

  // The sender can finish OAuth or revoke access while the game is running.
  const delivery = () => (gmail ? gmail.deliver : deliver)
  async function send(email, ip) {
    const sendCode = delivery()
    if (!sendCode) throw new RequestError(503)
    const address = typeof email === 'string' ? email.trim().toLowerCase() : ''
    if (!validAddress(address)) throw new RequestError(400)
    prune()
    const user = digest('email:' + address)
    if (db.prepare('SELECT count(*) AS total FROM quotas').get().total > 5000) throw new RequestError(429)
    limit(digest('ip:' + ip), 15, 15 * minute)
    limit('short:' + user, 1, minute)
    limit('hour:' + user, 5, 60 * minute)
    limit('daily', 90, 24 * 60 * minute)
    const challenge = randomId()
    const code = String(randomInt(1_000_000)).padStart(6, '0')
    try {
      await sendCode(address, code)
    } catch {
      throw new RequestError(502)
    }
    db.prepare('INSERT OR REPLACE INTO codes VALUES (?, ?, ?, 5, ?)').run(
      challenge,
      user,
      digest(challenge + code),
      now() + 10 * minute,
    )
    return { challenge }
  }

  function verify({ challenge, code, initial }) {
    if (!validId(challenge)) throw new RequestError(401)
    const item = db
      .prepare(
        'UPDATE codes SET tries=tries-1 WHERE challenge=? AND tries>0 AND expires>? RETURNING user, proof',
      )
      .get(challenge, now())
    if (!item) throw new RequestError(401)
    if (
      typeof code !== 'string' ||
      !/^\d{6}$/.test(code) ||
      !timingSafeEqual(Buffer.from(item.proof), Buffer.from(digest(challenge + code)))
    )
      throw new RequestError(401)
    db.prepare('DELETE FROM codes WHERE challenge=?').run(challenge)
    return startSession(item.user, initial)
  }

  // Only the nonce is sent to Google. The browser keeps the matching proof in memory.
  const googleNonce = (origin, proof) => digest('google-login:' + origin + ':' + proof)
  function status(origin) {
    const result = { emailEnabled: !!delivery() }
    if (google) {
      const proof = randomId()
      result.google = { clientId: google.clientId, nonce: googleNonce(origin, proof), proof }
    }
    return result
  }

  async function signInWithGoogle({ credential, proof, initial }, origin, ip) {
    if (!google) throw new RequestError(503)
    if (!validId(proof)) throw new RequestError(401)
    prune()
    limit(digest('google-ip:' + ip), 30, 5 * minute)
    const nonce = googleNonce(origin, proof)
    let subject
    try {
      subject = await google.verify(credential, nonce)
    } catch {
      throw new RequestError(503)
    }
    if (!subject) throw new RequestError(401)
    // Atomically consume the challenge for longer than the accepted ID token lifetime.
    const used = db
      .prepare('INSERT OR IGNORE INTO used_nonces VALUES (?, ?)')
      .run(nonce, now() + 15 * minute)
    if (!used.changes) throw new RequestError(401)
    return startSession(digest('google:' + subject), initial)
  }

  function startSession(user, initial) {
    if (extras.ops.maintenance() && user !== arenaOwner) throw new RequestError(503)
    // An optional guest profile can only initialize a brand new account.
    db.prepare('INSERT OR IGNORE INTO players VALUES (?, ?, ?, 0)').run(
      randomId(),
      user,
      JSON.stringify(profile(initial)),
    )
    const { id } = db.prepare('SELECT id FROM players WHERE address=?').get(user)
    if (extras.ops.banned(id)) throw new RequestError(423)
    const token = randomId()
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(
      digest('session:' + token),
      id,
      permanent,
    )
    db.prepare('INSERT OR REPLACE INTO lastLogin VALUES(?,?)').run(id, now())
    if (arenaOwner && user === arenaOwner) extras.ops.arrival()
    return { token }
  }

  const extras = club(db, now, RequestError, arenaOwner)
  const unlocked = new Map()
  function authenticated(req, body) {
    const token = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization || '')?.[1]
    if (!validId(token)) throw new RequestError(401)
    const key = digest('session:' + token)
    if (req.url === '/logout') {
      unlocked.delete(key)
      db.prepare('DELETE FROM sessions WHERE digest=?').run(key)
      return {}
    }
    const row = db
      .prepare(
        'SELECT id, address, data, version FROM players JOIN sessions ON player=id WHERE digest=? AND expires>?',
      )
      .get(key, now())
    if (!row) throw new RequestError(401)
    if (req.url === '/me') db.prepare('UPDATE sessions SET expires=? WHERE digest=? AND expires<?').run(permanent,key,permanent)
    const arena = row.address === arenaOwner
    if (req.url === '/adminPin') {
      if (!arena) throw new RequestError(403)
      if (!adminVerifier) throw new RequestError(503)
      prune()
      const quota = digest('admin-pin:' + row.id)
      limit(quota, 5, 5 * minute)
      if (!verifyPin(adminVerifier, body.pin)) throw new RequestError(403)
      db.prepare('DELETE FROM quotas WHERE key=?').run(quota)
      for (const [session, expires] of unlocked) if (expires <= now()) unlocked.delete(session)
      unlocked.set(key, now() + 15 * minute)
      return { unlocked: true }
    }
    const admin = arena && ((unlocked.get(key) || 0) > now())
    if (arena && !admin && ['/admin','/players','/reviews','/dismiss','/gift'].includes(req.url))
      throw new RequestError(403)
    extras.settle()
    if (arena && req.url === '/players' && typeof body.q === 'string' && body.q.includes('@')) {
      const address = digest('email:' + body.q.trim().toLowerCase())
      return {
        results: db
          .prepare("SELECT id,json_extract(data,'$.name') AS name FROM players WHERE address=?")
          .all(address),
      }
    }
    if (!arena && extras.ops.maintenance() && req.url !== '/pulse') throw new RequestError(503)
    if (
      [
        '/claimEvent',
        '/vault',
        '/admin',
        '/report',
        '/pulse',
        '/redeem',
        '/buy',
        '/effect',
        '/club',
        '/hub',
        '/computerProgress',
        '/design',
        '/style',
        '/spin',
        '/frame',
        '/reviews',
        '/dismiss',
        '/players',
        '/gift',
      ].includes(req.url)
    )
      return extras.request(req.url, body, row.id, admin || (arena && req.url === '/vault' && ['preview','shop','buy'].includes(body.op)))
    const extrasData = req.url === '/me' ? extras.visit(row.id) : extras.read(row.id)
    const { owned, frame } = extrasData
    if (req.url === '/me') {
      const data = JSON.parse(row.data)
      if (arena && !data.arena) data.pieceSet = 'arena'
      return {
        id: row.id,
        profile: profile(data, 'n', arena, owned),
        frame,
        rewards: extrasData,
        version: row.version,
      }
    }
    if (req.url === '/profile') {
      if (!body.profile || typeof body.profile !== 'object' || !Number.isSafeInteger(body.version))
        throw new RequestError(400)
      if (typeof body.profile.pieceSet === 'string' && body.profile.pieceSet.startsWith('royal') &&
        !extrasData.legacy?.includes(body.profile.pieceSet.slice(5))) throw new RequestError(400)
      if (row.version !== body.version) throw new RequestError(409)
      db.prepare('UPDATE players SET data=?, version=version+1 WHERE id=?').run(
        JSON.stringify(profile(body.profile, 'n', arena, owned)),
        row.id,
      )
      return { version: row.version + 1 }
    }
    throw new RequestError(404)
  }

  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Vary', 'Origin')
    function reply(status, data = {}) {
      res.writeHead(status)
      res.end(JSON.stringify(data))
    }
    if (req.url === '/health' && req.method === 'GET')
      return reply(200, { ok: true, emailEnabled: !!delivery(), googleEnabled: !!google })
    if (/^\/gmail(?:[/?]|$)/.test(req.url)) return gmailPage(req, res, gmail)
    if (serveGame && ['GET', 'HEAD'].includes(req.method)) return serveGame(req, res)
    if (!origins.includes(req.headers.origin)) return reply(403)
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin)
    res.setHeader('Access-Control-Allow-Methods', 'POST')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    if (req.method === 'OPTIONS') return reply(204)
    if (req.method !== 'POST') return reply(405)
    try {
      const body = await readJson(req)
      if (req.url === '/pulse' && !req.headers.authorization)
        return reply(200, extras.ops.pulse(null, body.guest))
      if (req.url === '/status') return reply(200, status(req.headers.origin))
      const ip = (railway && req.headers['x-real-ip']) || req.socket.remoteAddress
      if (req.url === '/google') return reply(200, await signInWithGoogle(body, req.headers.origin, ip))
      if (req.url === '/code') return reply(200, await send(body.email, ip))
      if (req.url === '/verify') return reply(200, verify(body))
      return reply(200, authenticated(req, body))
    } catch (error) {
      // Request bodies, credentials and provider errors must never reach logs.
      reply(error instanceof RequestError ? error.status : 500)
    }
  })
  server.community = createCommunity(db, digest, now)
  server.community.review = extras.review
  server.community.ops = extras.ops
  server.on('close', () => db.close())
  return server
}
