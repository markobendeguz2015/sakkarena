import { createReadStream, stat } from 'node:fs'
import { extname, join } from 'node:path'

const types = {
  '.webmanifest': 'application/manifest+json',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.wav': 'audio/wav',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
}

// Only expose game files. In particular, never serve the database or server configuration.
export function serveGame(req, res) {
  const path = req.url.split('?')[0]
  const file = path === '/' ? '/index.html' : path
  const allowed = /^\/(index\.html|app\.webmanifest|sw\.js|style\.css|(?:src|vendor|assets)\/[\w./-]+)$/.test(file)
  const missing = () => {
    res.writeHead(404)
    res.end()
  }
  if (!allowed || file.includes('..')) return missing()
  const target = join(import.meta.dirname, '..', file)
  stat(target, (error, info) => {
    if (error || !info.isFile()) return missing()
    res.setHeader('Content-Type', types[extname(file)] || 'text/plain; charset=utf-8')
    res.setHeader('Content-Length', info.size)
    res.setHeader('Cache-Control', /^\/(vendor|assets)\//.test(file) ? 'public, max-age=3600' : 'no-cache')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    if (extname(file) === '.html') res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')
    if (req.method === 'HEAD') return res.end()
    createReadStream(target)
      .on('error', () => res.destroy())
      .pipe(res)
  })
}
