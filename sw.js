const files = [
  "assets/prime.webp", "assets/sets/thunderSet.webp", "assets/sets/emperor.webp", "assets/sets/paradox.webp", "assets/sets/genesis.webp",
  "assets/special.webp", "assets/sets/titan.webp", "assets/sets/eternity.webp",
  "assets/sets/atlantis.webp", "assets/sets/voidLord.webp", "assets/sets/infinity.webp",
  "assets/immortal-sword.webp",
  "assets/solstice.webp", "assets/sets/omega.webp", "src/solstice.js",
  "assets/dragon-king.webp",
  "index.html",
  "style.css",
  "app.webmanifest",
  "assets/icons.svg",
  "assets/knight.svg",
  "assets/backgrounds/alkony.webp",
  "assets/pieces.webp",
  "assets/sets/collection.webp",
  "src/account.js",
  "src/admin.js",
  "src/analysis.js",
  "src/arena-wire.js",
  "src/auction.js",
  "src/backgrounds.js",
  "src/board.js",
  "src/career.js",
  "src/chest-art.js",
  "src/catalog.js",
  "src/channel.js",
  "src/club.js",
  "src/collection.js",
  "src/community.js",
  "src/competition.js",
  "src/controls.js",
  "src/cosmetics.js",
  "src/cursors.js",
  "src/daily-sync.js",
  "src/daily.js",
  "src/designer.js",
  "src/effects.js",
  "src/engine.js",
  "src/founder.js",
  "src/game.js", "src/archive.js",
  "src/academy.js", "src/owner-tools.js",
  "src/treasury.js", "src/treasures.js", "src/languages.js",
  "src/google-signin.js",
  "src/holiday.js",
  "src/hub.js",
  "src/install.js",
  "src/learning.js",
  "src/lobby.js",
  "src/lots.js",
  "src/main.js",
  "src/mosaic.js",
  "src/mosaic-view.js",
  "src/navigation.js",
  "src/notices.js",
  "src/online.js",
  "src/piece-sets.js",
  "src/pieces.js",
  "src/prize-view.js",
  "src/prizes.js",
  "src/profile-editor.js",
  "src/profile.js",
  "src/progress.js",
  "src/puzzles.js",
  "src/ranks.js",
  "src/rewards.js",
  "src/room.js",
  "src/seasons.js",
  "src/shop.js",
  "src/showcase.js",
  "src/sound.js",
  "src/studio.js",
  "src/table.js",
  "src/themes.js",
  "src/vault.js",
  "vendor/chess.js",
  "vendor/mqtt.esm.js",
  "vendor/three.core.min.js",
  "vendor/three.module.min.js",
  "vendor/stockfish/stockfish-18-lite-single.js",
  "vendor/stockfish/stockfish-18-lite-single.wasm",
  "assets/fonts/lora-latin-ext-wght-normal.woff2",
  "assets/fonts/lora-latin-wght-normal.woff2",
  "assets/fonts/manrope-latin-ext-wght-normal.woff2",
  "assets/fonts/manrope-latin-wght-normal.woff2",
  "assets/castle.wav",
  "assets/knock.wav",
  "assets/move.wav",
  "assets/take.wav",
  "assets/app-192.png",
  "assets/app-512.png",
  "assets/sakkarena-180.png"
]
const scope = self.registration.scope
const prefix = 'sakkarena:' + scope + ':'
const version = prefix + '25'
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(files.map(path =>
    new Request(new URL(path, scope), {cache:'reload'})))))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== version) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
// Only game files. Never store account requests, room traffic or OAuth responses.
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  const path = request.url.slice(scope.length).split('?')[0] || 'index.html'
  if (!files.includes(path) && !/^assets\/(sets|backgrounds)\/[\w-]+\.webp$/.test(path)) return
  const key = new URL(path, scope).href
  event.respondWith((async () => {
    const cache = await caches.open(version)
    try {
      const response = await fetch(request)
      if (response.ok && !response.redirected && response.status === 200) {
        try { await cache.put(key,response.clone()) } catch {}
      }
      if (response.status < 500) return response
      return await cache.match(key) || response
    } catch {
      return await cache.match(key) || Response.error()
    }
  })())
})
