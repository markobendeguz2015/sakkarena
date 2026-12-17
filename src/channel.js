// The static site needs no account or server-side credentials. Only the
// invitations use the room code. Game data uses the two devices' ECDH key.
const encoder = new TextEncoder()
const decoder = new TextDecoder()
const curve = { name: 'ECDH', namedCurve: 'P-256' }
const aes = { name: 'AES-GCM', length: 256 }
const bytesToString = (bytes) => btoa(String.fromCharCode(...bytes))
const stringToBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

export async function identity() {
  const pair = await crypto.subtle.generateKey(curve, true, ['deriveKey'])
  return {
    id: bytesToString(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
    key: await crypto.subtle.exportKey('jwk', pair.privateKey),
  }
}

export async function pairingKey(privateKey, publicId) {
  const own = await crypto.subtle.importKey('jwk', privateKey, curve, false, ['deriveKey'])
  const remote = await crypto.subtle.importKey('raw', stringToBytes(publicId), curve, false, [])
  return crypto.subtle.deriveKey({ name: 'ECDH', public: remote }, own, aes, false, ['encrypt', 'decrypt'])
}

export async function invitation(code) {
  const input = await crypto.subtle.importKey('raw', encoder.encode(code), 'PBKDF2', false, ['deriveBits'])
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: encoder.encode('sakkarena/rooms/v1'),
        iterations: 210000,
        hash: 'SHA-256',
      },
      input,
      512,
    ),
  )
  return {
    topic: 'sakkarena/v1/' + bytesToString(bits.slice(0, 24)).replaceAll('+', '-').replaceAll('/', '_'),
    key: await crypto.subtle.importKey('raw', bits.slice(32), aes, false, ['encrypt', 'decrypt']),
  }
}

export async function seal(key, data, paired) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(JSON.stringify(data)),
  )
  const packet = new Uint8Array(13 + ciphertext.byteLength)
  packet[0] = Number(paired)
  packet.set(iv, 1)
  packet.set(new Uint8Array(ciphertext), 13)
  return packet
}

export async function open(key, data) {
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: data.subarray(1, 13) },
    key,
    data.subarray(13),
  )
  return JSON.parse(decoder.decode(plaintext))
}

const relays = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt']

export async function channel(code, onPacket, onConnection) {
  const [{ connect }, lobby] = await Promise.all([import('../vendor/mqtt.esm.js'), invitation(code)])
  const clients = []
  const active = new Set()
  let closed = false
  function addRelay() {
    if (closed || clients.length === relays.length) return
    const client = connect(relays[clients.length], {
      clientId: 'sa-' + crypto.randomUUID().replaceAll('-', '').slice(0, 20),
      clean: true,
      resubscribe: false,
      reconnectPeriod: 4000,
      connectTimeout: 9000,
      keepalive: 25,
      queueQoSZero: false,
    })
    clients.push(client)
    client.on('connect', () => {
      client.subscribe(lobby.topic, { qos: 0 }, (error, grants) => {
        if (closed || error || grants?.[0]?.qos !== 0) return
        active.add(client)
        onConnection(true)
      })
    })
    client.on('message', (topic, data) => {
      const maxBytes = data[0] === 1 ? 24576 : 2048
      if (!closed && topic === lobby.topic && data.length >= 29 && data.length <= maxBytes && data[0] <= 1)
        onPacket(data)
    })
    client.on('error', () => {
      /* MQTT retries automatically after close. */
    })
    client.on('close', () => {
      if (active.delete(client) && !active.size && !closed) onConnection(false)
    })
  }
  return {
    addRelay,
    async send(payload, key) {
      if (!active.size) return
      const packet = await seal(key || lobby.key, payload, !!key)
      if (!closed)
        for (const client of active) client.publish(lobby.topic, packet, { qos: 0, retain: false })
    },
    read(packet, key) {
      return open(packet[0] ? key : lobby.key, packet)
    },
    close() {
      closed = true
      for (const client of clients) client.end(!active.has(client))
      active.clear()
    },
  }
}
