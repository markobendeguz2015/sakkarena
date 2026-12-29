import { attachLobby } from './lobby.mjs'
import { createAccounts } from './accounts.mjs'
import { makeDelivery } from './mail.mjs'
import { createGmail } from './gmail.mjs'
import { googleLogin } from './google.mjs'
import { serveGame } from './static.mjs'
import { join } from 'node:path'

const env = process.env
const railway = !!env.RAILWAY_ENVIRONMENT_ID
const data = railway ? env.RAILWAY_VOLUME_MOUNT_PATH : env.DATA_DIR
if (!data) throw new Error('Mount a persistent volume or set DATA_DIR outside the web root')
const origins = (env.GAME_ORIGINS || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean)
for (const origin of origins) {
  const url = new URL(origin)
  if (
    origin !== url.origin ||
    (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname))
  )
    throw new Error('Invalid game origin')
}
process.umask(0o077)
const gmail = await createGmail(env, data)
let deliver = gmail ? null : makeDelivery(env)
try {
  // Check SMTP connectivity and credentials once, without sending a message.
  await deliver?.verify?.()
} catch (error) {
  console.warn(error.code === 'EAUTH' ? 'SMTP authentication failed' : 'SMTP connection failed')
  deliver = null
}
const server = createAccounts({
  database: join(data, 'players.sqlite'),
  secret: env.ACCOUNT_SECRET,
  arenaEmail: env.ARENA_SET_EMAIL,
  adminVerifier: env.ADMIN_PIN_VERIFIER || null,
  railway,
  origins,
  serveGame,
  deliver,
  gmail,
  google: googleLogin(env.GOOGLE_CLIENT_ID),
})
const stopLobby = attachLobby(server, origins)
server.listen(Number(env.PORT || 3010), railway ? '0.0.0.0' : '127.0.0.1')
process.on('SIGTERM', () => {
  stopLobby()
  server.close()
})
