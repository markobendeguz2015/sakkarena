import { arenaWire } from './arena-wire.js'
import { channel, pairingKey } from './channel.js'
import { other, timeControls } from './game.js'
import { snapshot, receiveTurn } from './room.js'
import { avatars, profile, rating } from './profile.js'

function gameProfile(player, publicName) {
  const info = profile(player)
  delete info.progress
  if (publicName) {
    info.name = publicName
    if (!avatars.includes(info.avatar)) info.avatar = 'n'
  }
  return info
}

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
  localVersion = 0
  remoteVersion = 0
  acknowledged = 0
  offered = false
  supportsRematch = false

  constructor(match, seat, changed) {
    this.match = match
    this.seat = seat
    this.seat.round ??= 1
    this.changed = changed
  }

  get ready() {
    return this.status === 'ready'
  }

  async start() {
    try {
      if (this.seat.peer) this.pairedKey = await pairingKey(this.seat.key, this.seat.peer)
      const transport = this.seat.ticket ? arenaWire : channel
      const wire = await transport(
        this.seat.ticket || this.seat.code,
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
        () => this.finish('left'),
        () => {
          if (!this.seat.share) return
          this.seat.share = false
          this.changed(null, 'private')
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
    this.channel.send({ type: 'hello', host, id, peer, side, minutes, rematch: true })
  }

  setProfile(player) {
    this.localProfile = gameProfile(player, this.seat.name)
    this.match.startRating ??= this.localProfile.rating
    this.localVersion++
  }

  get drawBy() {
    if (this.match.over) return null
    const ply = this.match.history.length
    if (this.seat.drawOffer === ply) return this.match.options.side
    if (this.seat.drawReceived === ply && this.seat.rejected !== ply) return other(this.match.options.side)
    return null
  }

  action(type) {
    const m = this.match,
      seat = this.seat
    if (!this.ready || m.over) return
    if (type === 'resign') m.ending = m.options.side
    else if (type === 'draw' && !this.drawBy && seat.declined !== m.history.length)
      seat.drawOffer = m.history.length
    else if (this.drawBy === other(m.options.side)) {
      if (type === 'acceptDraw') m.ending = 'draw'
      else if (type === 'rejectDraw') seat.rejected = m.history.length
      else return
    } else return
    this.changed(null, m.over ? 'complete' : 'draw')
    this.sync()
  }

  receiveAction(message) {
    const m = this.match,
      seat = this.seat
    if (m.over) return
    const ply = m.history.length,
      before = this.drawBy
    if (message.resigned === true) m.ending = other(m.options.side)
    else if (message.ply !== ply) return
    else if (message.agreed === true && seat.drawOffer === ply) m.ending = 'draw'
    else if (message.rejected === ply && seat.drawOffer === ply) {
      seat.declined = ply
      delete seat.drawOffer
    } else if (message.drawOffer === ply && seat.rejected !== ply) {
      if (seat.drawOffer === ply) m.ending = 'draw'
      else seat.drawReceived = ply
    }
    if (m.over) {
      m.review = null
      this.changed(null, 'complete')
      this.sync()
    } else if (before !== this.drawBy) this.changed(null, 'draw')
  }

  requestRematch() {
    if (!this.ready || !this.supportsRematch || !this.match.over || this.seat.requested) return
    this.seat.requested = true
    if (this.offered) this.startRound(this.match.rematch())
    else this.changed(null, 'offer')
    this.sync()
  }

  startRound(match) {
    for (const key of ['drawOffer', 'drawReceived', 'rejected', 'declined']) delete this.seat[key]
    this.seat.round++
    this.seat.requested = this.offered = false
    this.match = match
    this.match.startRating = this.localProfile?.rating
    this.changed(null, 'rematch')
  }

  sync() {
    if (!this.pairedKey || this.stopped) return
    if (this.ready && this.seat.host && this.seat.share) this.channel.publish(this.match, this.seat.round)
    this.channel.send(
      {
        type: 'sync',
        host: this.seat.host,
        nonce: this.nonce,
        echo: this.echo,
        ...snapshot(this.match),
        round: this.seat.round,
        startRating: this.match.startRating,
        offer: !!this.seat.requested,
        drawOffer: this.seat.drawOffer,
        rejected: this.seat.rejected,
        resigned: this.match.ending === this.match.options.side,
        agreed: this.match.ending === 'draw',
        // Only paired packets carry profile data. Once acknowledged, omit
        // the thumbnail from subsequent heartbeats and moves.
        version: this.localVersion,
        seen: this.remoteVersion,
        profile:
          this.supportsRematch && this.acknowledged !== this.localVersion ? this.localProfile : undefined,
      },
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
      if (!this.seat.ticket) this.hello()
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
      this.supportsRematch = message.rematch === true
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
    if (reply) {
      this.acknowledged = this.remoteVersion = 0
      this.sync()
    }
    if (message.echo !== this.nonce) return
    const round = message.round ?? 1
    if (!Number.isSafeInteger(round) || round < this.seat.round) return
    // The accepting player may already have moved before the next packet
    // arrives. Validate that packet against a fresh board before committing.
    const advancing = round > this.seat.round
    if (advancing && (round !== this.seat.round + 1 || !this.seat.requested || !this.match.over)) return
    const target = advancing ? this.match.rematch() : this.match
    const result = receiveTurn(target, message, !this.ready || reply)
    if (result === 'invalid') return
    if (advancing && result !== 'same' && result !== 'played') return
    if (result === 'conflict') return this.finish('conflict')
    // The final packet may already carry the peer's updated profile.
    // Both sides score against the rating at the start of this round.
    target.rivalRating ??= rating(message.startRating)
    this.lastSeen = Date.now()
    // Older clients have a 2 KiB packet limit. Exchange a small handshake
    // first so they can still join a game when we have a custom picture.
    const firstContact = !this.supportsRematch && message.round !== undefined
    this.supportsRematch = message.round !== undefined
    if (message.seen === this.localVersion) this.acknowledged = this.localVersion
    if (message.profile && Number.isSafeInteger(message.version) && message.version > this.remoteVersion) {
      this.remoteProfile = gameProfile(message.profile, this.seat.opponent)
      if (this.seat.opponentRank) this.remoteProfile.customRank = this.seat.opponentRank
      if (this.seat.opponentFounder) this.remoteProfile.founder = true
      if (this.seat.opponentDragon) this.remoteProfile.dragon = true
      if (this.seat.opponentSpecials) this.remoteProfile.specials = this.seat.opponentSpecials
      this.remoteVersion = message.version
      this.changed(null, 'profile')
    }
    if (!this.ready) this.setStatus('ready')
    if (advancing) {
      this.startRound(target)
      this.sync()
      return
    }
    if (result === 'played') this.changed(this.match.history.at(-1))
    if (result === 'timeout') this.changed(null, 'timeout')
    this.receiveAction(message)
    if (message.offer === true && !this.offered && this.match.over && result !== 'behind') {
      this.offered = true
      if (this.seat.requested) {
        this.startRound(this.match.rematch())
        this.sync()
        return
      }
      this.changed(null, 'offer')
    }
    if (firstContact || result === 'played' || result === 'behind') this.sync()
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
      wire.send({ type: 'leave', host: this.seat.host }, this.pairedKey).finally(() => wire.close(true))
    } else wire.close()
  }
}
