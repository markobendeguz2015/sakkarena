import { open, seal } from './channel.js'

// GitHub Pages and the hosted game share the same live list.
export function arenaSocket() {
  const url = new URL(
    '/lobby',
    location.hostname.endsWith('.github.io') ? 'https://sakkarena.up.railway.app' : location.origin,
  )
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return new WebSocket(url)
}

// The two players already exchanged public keys during pairing. Keep the
// existing encrypted game protocol, including its resync and rematch checks.
export function arenaWire(ticket, packet, connection, expired, stopSharing) {
  let socket,
    retry,
    closed = false,
    ready = false
  let lastFrame
  function connect() {
    if (closed || socket || retry) return
    const ws = (socket = arenaSocket())
    ws.binaryType = 'arraybuffer'
    ws.onopen = () => ws.send(JSON.stringify({ type: 'play', ticket }))
    ws.onmessage = ({ data }) => {
      if (closed) return
      if (typeof data === 'string') {
        const msg = JSON.parse(data)
        if (msg.type === 'private' || (msg.type === 'ready' && !msg.share)) stopSharing()
        if (msg.type === 'ready') {
          ready = true
          connection(true)
        }
      } else if (ready) packet(new Uint8Array(data))
    }
    ws.onclose = ({ code }) => {
      ready = false
      socket = null
      if (closed) return
      if (code === 4001 || code === 1008) return expired()
      retry = setTimeout(() => {
        retry = null
        connect()
      }, 1800)
      connection(false)
    }
  }
  return {
    addRelay: connect,
    hide() {
      if (ready) socket.send(JSON.stringify({ type: 'private' }))
    },
    publish(match, round) {
      if (!ready || closed) return
      const board = match.game
        .board()
        .flat()
        .map((piece) => (!piece ? '.' : piece.color === 'w' ? piece.type.toUpperCase() : piece.type))
        .join('')
      const frame = JSON.stringify({
        type: 'position',
        board,
        turn: match.game.turn(),
        result: match.over ? match.winner || 'draw' : null,
        round,
      })
      if (frame === lastFrame) return
      lastFrame = frame
      socket.send(frame)
    },
    async send(payload, key) {
      if (!key || !ready || closed) return
      const data = await seal(key, payload, true)
      if (socket?.readyState === WebSocket.OPEN) socket.send(data)
    },
    read: (data, key) => open(key, data),
    close(leave) {
      closed = true
      clearTimeout(retry)
      socket?.close(leave ? 4002 : 1000)
    },
  }
}
