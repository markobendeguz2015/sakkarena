import { createHash, createHmac, randomBytes } from 'node:crypto'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CompactEncrypt, compactDecrypt } from 'jose'
import { googleLogin } from './google.mjs'
import { gmailRaw, validAddress } from './mail.mjs'

const sendScope = 'https://www.googleapis.com/auth/gmail.send'
const tokenUrl = 'https://oauth2.googleapis.com/token'
const sendUrl = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send'
const random = () => randomBytes(32).toString('base64url')
const hash = (value) => createHash('sha256').update(value).digest('base64url')

// Only the refresh token survives restarts. Bind it to this app, client and sender.
function grantStore(directory, secret, client, from) {
  const path = join(directory, 'gmail-grant.jwe')
  const key = createHmac('sha256', secret)
    .update(JSON.stringify(['gmail:v1', client, from]))
    .digest()
  return {
    async read() {
      try {
        const { plaintext } = await compactDecrypt(await readFile(path, 'utf8'), key, {
          keyManagementAlgorithms: ['dir'],
          contentEncryptionAlgorithms: ['A256GCM'],
        })
        return Buffer.from(plaintext).toString()
      } catch {
        // A missing file, changed sender or failed authentication requires fresh consent.
        return ''
      }
    },
    async save(token) {
      const sealed = await new CompactEncrypt(Buffer.from(token))
        .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
        .encrypt(key)
      await writeFile(path + '.tmp', sealed, { mode: 0o600 })
      await rename(path + '.tmp', path)
    },
  }
}

export async function createGmail(env, directory, { request = fetch, keys, now = Date.now } = {}) {
  const client = googleLogin(env.GMAIL_CLIENT_ID, keys)
  const clientSecret = env.GMAIL_CLIENT_SECRET?.trim()
  const from = env.MAIL_FROM?.trim().toLowerCase()
  if (!env.GMAIL_CLIENT_ID && !clientSecret) return null
  if (
    !client ||
    !clientSecret ||
    /\s/.test(clientSecret) ||
    !validAddress(from) ||
    !from.endsWith('@gmail.com')
  )
    return { incomplete: true }

  const store = grantStore(directory, env.ACCOUNT_SECRET, client.clientId, from)
  let refresh = await store.read()
  let cached, refreshing
  const pending = new Map()

  function begin(redirect) {
    for (const [id, item] of pending) if (item.expires <= now()) pending.delete(id)
    if (refresh) return null
    if (pending.size >= 256) pending.delete(pending.keys().next().value)
    const cookie = random()
    const state = random()
    const nonce = random()
    const verifier = random()
    pending.set(state, { cookie, nonce, verifier, redirect, expires: now() + 600000 })
    const query = new URLSearchParams({
      client_id: client.clientId,
      response_type: 'code',
      redirect_uri: redirect,
      scope: 'openid email ' + sendScope,
      access_type: 'offline',
      prompt: 'select_account consent',
      state,
      nonce,
      code_challenge: hash(verifier),
      code_challenge_method: 'S256',
    })
    return { cookie, location: 'https://accounts.google.com/o/oauth2/v2/auth?' + query }
  }

  async function exchange(fields) {
    const response = await request(tokenUrl, {
      method: 'POST',
      body: new URLSearchParams({ client_id: client.clientId, client_secret: clientSecret, ...fields }),
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
    const result = await response.json()
    if (!response.ok || !result.access_token) {
      if (fields.refresh_token && result.error === 'invalid_grant') {
        refresh = ''
        cached = null
        await store.save('')
      }
      throw new Error('Google authorization failed')
    }
    return result
  }

  function cache(tokens) {
    cached = { token: tokens.access_token, until: now() + (Number(tokens.expires_in) - 60) * 1000 }
    return cached.token
  }

  async function finish(params, cookie) {
    const state = params.get('state')
    const entry = pending.get(state)
    if (refresh || !entry || entry.cookie !== cookie || entry.expires <= now()) return 'expired'
    pending.delete(state)
    const code = params.get('code')
    if (!code || params.has('error')) return 'denied'
    const tokens = await exchange({
      code,
      grant_type: 'authorization_code',
      code_verifier: entry.verifier,
      redirect_uri: entry.redirect,
    })
    if (!tokens.scope?.split(' ').includes(sendScope) || !tokens.refresh_token) return 'denied'
    // Only the preconfigured, Google-verified sender can activate mail.
    if (!(await client.verify(tokens.id_token, entry.nonce, from))) return 'sender'
    if (refresh) return 'expired'
    await store.save(tokens.refresh_token)
    refresh = tokens.refresh_token
    cache(tokens)
    pending.clear()
    return 'connected'
  }

  async function renew() {
    const tokens = await exchange({ grant_type: 'refresh_token', refresh_token: refresh })
    if (tokens.refresh_token && tokens.refresh_token !== refresh) {
      await store.save(tokens.refresh_token)
      refresh = tokens.refresh_token
    }
    return cache(tokens)
  }

  async function deliver(to, code) {
    if (!refresh) throw new Error('Gmail is not connected')
    const raw = await gmailRaw(from, to, code)
    if (!cached || cached.until <= now()) {
      refreshing ??= renew().finally(() => {
        refreshing = null
      })
      await refreshing
    }
    const token = cached.token
    const response = await request(sendUrl, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw }),
    })
    // Never retry an uncertain delivery, or pass Google's response to a player.
    if (response.status === 401 && cached?.token === token) cached = null
    if (!response.ok || !(await response.json()).id) throw new Error('Gmail delivery failed')
  }

  return {
    begin,
    finish,
    get deliver() {
      return refresh ? deliver : null
    },
  }
}
