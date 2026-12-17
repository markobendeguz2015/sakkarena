import { channel, pairingKey } from './channel.js'
import { other, timeControls } from './game.js'
import { snapshot, receiveTurn } from './room.js'

// Each tab starts a fresh challenge. Only a response to that challenge
// enables play, including after a reload or a temporary network outage.
export class OnlineGame {
  status = 'connecting'
  channel = null
  pairedKey = null
  nonce = crypto.randomUUID()
  echo = null
  lastSeen = 0
  started = Date.now()
  connected = false
  stopped = false
  incoming = Promise.resolve()

  constructor(match, seat, changed) {
    this.match = match
    this.seat = seat
    this.changed = changed
  }

  get ready() {
    return this.status === 'ready'
  }

  async start() {
    try {
      if (this.seat.peer) this.pairedKey = await pairingKey(this.seat.key, this.seat.peer)
      const wire = await channel(
        this.seat.code,
        (packet) => {
          // Preserve wire order even if Web Crypto takes longer on one packet.
          this.incoming = this.incoming
            .then(() => this.receive(packet))
            .catch(() => {
              // A public relay can also deliver unrelated or malformed packets.
              // Ignore them without breaking delivery of subsequent valid moves.
            })
        },
        (connected) => {
          this.connected = connected
          if (connected) this.heartbeat()
          else {
            this.lastSeen = 0
            this.nonce = crypto.randomUUID()
            this.setStatus('offline')
            this.channel.addRelay()
          }
        },
      )
      if (this.stopped) return wire.close()
      this.channel = wire
      wire.addRelay()
      this.timer = setInterval(() => this.heartbeat(), 5000)
    } catch {
      if (!this.stopped) this.finish('error')
    }
  }

  setStatus(status) {
    if (this.status === status) return
    this.match.started = performance.now()
    this.status = status
    this.changed()
  }

  hello() {
    const { host, id, peer } = this.seat
    const { side, minutes } = this.match.options
    this.channel.send({ type: 'hello', host, id, peer, side, minutes })
  }

  sync() {
    if (!this.pairedKey || this.stopped) return
    this.channel.send(
      { type: 'sync', host: this.seat.host, nonce: this.nonce, echo: this.echo, ...snapshot(this.match) },
      this.pairedKey,
    )
  }

  heartbeat() {
    if (this.stopped || !this.channel) return
    const now = Date.now()
    const elapsed = now - (this.lastSeen || this.started)
    if (elapsed > 9500) this.channel.addRelay()
    if (!this.connected) {
      if (elapsed > 9000) this.setStatus('offline')
      return
    }
    if (this.ready && elapsed > 17000) {
      this.nonce = crypto.randomUUID()
      this.setStatus('reconnecting')
    }
    if (!this.ready) {
      if (this.seat.peer) this.setStatus('reconnecting')
      else if (this.seat.host) this.setStatus('waiting')
      else this.setStatus(elapsed > 22000 ? 'missing' : 'joining')
      this.hello()
    }
    this.sync()
  }

  async pair(message) {
    const { host, id, peer } = this.seat
    if (message.host !== !host || message.id === id) return
    if (message.type === 'busy') {
      if (!host && !peer && message.to === id) this.finish('full')
      return
    }
    if (message.type !== 'hello' || typeof message.id !== 'string' || message.id.length !== 88) return
    if (peer && message.id !== peer) {
      if (host && !message.peer) this.channel.send({ type: 'busy', host, to: message.id })
      return
    }
    // A guest waits for an invitation addressed to its own public key.
    if ((!host || message.peer) && message.peer !== id) return
    if (!peer) {
      if (!['w', 'b'].includes(message.side) || !timeControls.includes(message.minutes ?? 0)) return
      const key = await pairingKey(this.seat.key, message.id)
      if (this.stopped) return
      this.pairedKey = key
      this.seat.peer = message.id
      // Older clients only support elapsed time.
      if (!host || message.minutes === undefined) this.match.options.minutes = message.minutes ?? 0
      if (!host) {
        this.match.options.side = other(message.side)
        this.match.options.flip = this.match.options.side === 'b'
      }
      this.changed()
    }
    if (host) this.hello()
    this.sync()
  }

  async receive(packet) {
    if (this.stopped || (packet[0] && !this.pairedKey)) return
    const message = await this.channel.read(packet, this.pairedKey)
    if (this.stopped || message.host !== !this.seat.host) return
    if (!packet[0]) return this.pair(message)
    if (message.type === 'leave') return this.finish('left')
    if (message.type !== 'sync' || typeof message.nonce !== 'string' || message.nonce.length !== 36) return
    const reply = this.echo !== message.nonce
    this.echo = message.nonce
    if (reply) this.sync()
    if (message.echo !== this.nonce) return
    const result = receiveTurn(this.match, message, !this.ready || reply)
    if (result === 'invalid') return
    if (result === 'conflict') return this.finish('conflict')
    this.lastSeen = Date.now()
    if (!this.ready) this.setStatus('ready')
    if (result === 'played') this.changed(this.match.history.at(-1))
    if (result === 'timeout') this.changed(null, 'timeout')
    if (result === 'played' || result === 'behind') this.sync()
  }

  finish(reason) {
    this.stop()
    this.setStatus(reason)
  }

  stop(leave = false) {
    if (this.stopped) return
    this.stopped = true
    clearInterval(this.timer)
    const wire = this.channel
    if (!wire) return
    if (leave && this.pairedKey) {
      wire.send({ type: 'leave', host: this.seat.host }, this.pairedKey).finally(() => wire.close())
    } else wire.close()
  }
}
