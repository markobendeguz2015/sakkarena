// Development only. With Playwright and Chromium installed, pass the URL of a local game server.
// Render the same 3D pieces for the gallery and WebGL-free boards. Keep the original wood atlas.
const { chromium } = require('playwright')
const { writeFile } = require('node:fs/promises')
const path = require('node:path')

async function render() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await browser.newPage()
    page.on('console', (message) => {
      if (message.type() === 'error') console.error(message.text())
    })
    // Use an empty document on the local origin, without starting a game.
    const url = new URL('/render-sets', process.argv[2] || 'http://127.0.0.1:3010')
    await page.route(url.href, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Pieces</title>' }),
    )
    await page.goto(url.href)
    const sets = await page.evaluate(async () => {
      const T = await import('/vendor/three.module.min.js')
      const { pieceLibrary } = await import('/src/pieces.js')
      const { pieceSets, arenaSet, founderSet, gifts } = await import('/src/piece-sets.js')
      const { models: lots } = await import('/src/lots.js')
      const { flatPlane, shadowMap } = await import('/src/table.js')
      const scene = new T.Scene()
      const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
      const { models, applySets } = pieceLibrary()
      const map = shadowMap()
      renderer.setSize(1440, 480)
      const camera = new T.OrthographicCamera(-4.5, 4.5, 1.5, -1.5, 1, 160)
      const theta = (53 * Math.PI) / 180
      camera.position.set(0, 100 * Math.sin(theta), 100 * Math.cos(theta))
      camera.lookAt(0, 0, 0)
      const holders = []
      for (const [j, c] of ['w', 'b'].entries()) {
        for (const [i, t] of [...'pnbrqk'].entries()) {
          const g = new T.Group()
          const base = flatPlane(
            t === 'p' ? 1.07 : 1.32,
            new T.MeshBasicMaterial({ map, transparent: true, opacity: 0.85 }),
            0,
          )
          g.add(models[c + t], base)
          holders.push([g,c+t])
          g.position.set((i - 2.5) * 1.5, ((0.5 - j) * 1.5 - 0.396) / Math.cos(theta), 0)
          scene.add(g)
        }
      }
      // A compact pair preview for every set avoids downloading all atlases at once.
      const sheet = document.createElement('canvas')
      sheet.width = 4 * 200
      sheet.height = 3 * 124
      const ctx = sheet.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      const output = []
      pieceSets.forEach((set, index) => {
        applySets({ w: set, b: set })
        renderer.render(scene, camera)
        if (renderer.info.programs.some((program) => program.diagnostics?.runnable === false))
          throw new Error('Shader error')
        const x = (index % 4) * 200,
          y = Math.floor(index / 4) * 124
        const src = renderer.domElement
        ctx.drawImage(src, 5 * 240, 0, 240, 240, x - 1, y + 1, 120, 120)
        ctx.drawImage(src, 4 * 240, 240, 240, 240, x + 82, y + 4, 118, 118)
        if (index) output.push([set.id, src.toDataURL('image/webp', 0.9).split(',')[1]])
      })
      for (const special of [arenaSet, founderSet, ...gifts, ...lots.slice(2)]) {
        for (const [holder, key] of holders) {
          holder.remove(holder.children[0])
          const prefix = ['omega','atlantis','infinity','emperor','paradox'].includes(special.id) ? 'omega' :
            ['titan','eternity'].includes(special.id) ? special.id : ''
          holder.add(models[prefix + key])
          holder.children.reverse()
        }
        applySets({ w: special, b: special })
        renderer.render(scene, camera)
        output.push([special.id, renderer.domElement.toDataURL('image/webp', 0.94).split(',')[1]])
      }
      output.push(['collection', sheet.toDataURL('image/webp', 0.93).split(',')[1]])
      return output
    })
    for (const [id, data] of sets)
      if (!process.env.ONLY_SET || process.env.ONLY_SET.split(',').includes(id))
        await writeFile(path.join(__dirname, '../assets/sets', id + '.webp'), Buffer.from(data, 'base64'))
  } finally {
    await browser.close()
  }
}
render()
