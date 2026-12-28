import * as T from '../vendor/three.module.min.js'
import { boardSurface, themes } from './themes.js'

// Layered rounded rails and gilt inlays. The playing surface sits at y=0.
function rail(size, y, depth, top, front, bevel = 0.016, radius = 0.063) {
  const a = size / 2
  const path = new T.Shape()
  path.moveTo(-a + radius, -a)
  path.lineTo(a - radius, -a)
  path.quadraticCurveTo(a, -a, a, -a + radius)
  path.lineTo(a, a - radius)
  path.quadraticCurveTo(a, a, a - radius, a)
  path.lineTo(-a + radius, a)
  path.quadraticCurveTo(-a, a, -a, a - radius)
  path.lineTo(-a, -a + radius)
  path.quadraticCurveTo(-a, -a, -a + radius, -a)
  const geometry = new T.ExtrudeGeometry(path, {
    depth,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 5,
  })
  const mesh = new T.Mesh(geometry, [
    new T.MeshBasicMaterial({ color: top }),
    new T.MeshPhongMaterial({ color: front, specular: '#987754', shininess: 26 }),
  ])
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = y - depth - bevel
  return mesh
}

export function flatPlane(size, material, y) {
  const mesh = new T.Mesh(new T.PlaneGeometry(size, size), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = y
  return mesh
}

export function table(scene, repaint) {
  const surface = boardSurface(() => {
    stone.needsUpdate = true
    repaint()
  })
  const stone = new T.CanvasTexture(surface.canvas)
  stone.colorSpace = T.SRGBColorSpace
  stone.anisotropy = 4
  const rim = rail(8.662, -0.018, 0.012, 0x312033, 0x4d3048, 0.007)
  scene.add(
    new T.HemisphereLight(0xffeee2, 0xa484aa, 1.76),
    rail(8.643, -0.227, 0.079, 0x563441, 0x271a24, 0.041),
    rail(8.7, -0.194, 0.024, 0xefbe7e, 0xc28341),
    rail(8.659, -0.092, 0.106, 0x241527, 0x382436, 0.023),
    rail(8.755, -0.066, 0.021, 0xcf9053, 0xf6c479),
    rail(8.755, -0.028, 0.036, 0x4a3041, 0x432635, 0.018),
    rail(8.709, -0.023, 0.014, 0xfed498, 0x9d6943, 0.008),
    rim,
    rail(8.145, -0.013, 0.009, 0xb58054, 0xbd884e, 0.004, 0.015),
    rail(8.121, -0.01, 0.006, 0x362535, 0x352331, 0.004, 0.015),
    rail(8.065, -0.006, 0.005, 0xf6cd89, 0xe3aa6c, 0.003, 0.012),
    flatPlane(8, new T.MeshBasicMaterial({ map: stone }), 0),
  )
  const light = new T.DirectionalLight(0xffeed9, 2.1)
  light.position.set(-5, 7, 4)
  scene.add(light)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  const keys = flatPlane(
    8.7,
    new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    -0.003,
  )
  scene.add(keys)
  function coordinates(flip, visible, compact) {
    keys.visible = visible
    keys.position.y = compact ? 0.006 : -0.003
    if (!visible) return
    const ctx = canvas.getContext('2d')
    const unit = canvas.width / 8.7
    ctx.setTransform(unit, 0, 0, unit, 1024, 1024)
    ctx.clearRect(-4.35, -4.35, 8.7, 8.7)
    const offset = 4.19
    ctx.font = compact ? 'bold .18px Georgia, serif' : 'bold .205px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffdda3'
    for (let i = 0; i < 8; i++) {
      const n = flip ? 7 - i : i
      if (compact) {
        // Put coordinates inside the edge squares to leave the full width for play.
        ctx.lineWidth = 0.045
        ctx.strokeStyle = '#281634'
        ctx.fillStyle = '#fff6db'
        for (const [label, x, y] of [['ABCDEFGH'[n], i - 3.13, 3.88], [8 - n, -3.88, i - 3.86]]) {
          ctx.strokeText(label, x, y)
          ctx.fillText(label, x, y)
        }
        continue
      }
      for (const sign of [-1, 1]) {
        ctx.fillText('ABCDEFGH'[n], i - 3.5, sign * offset + 0.015)
        ctx.fillText(8 - n, sign * offset, i - 3.5 + 0.012)
      }
    }
    for (const x of compact ? [] : [-4.18, 4.18])
      for (const y of [-4.18, 4.18]) {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(Math.PI / 4)
        ctx.fillRect(-0.044, -0.044, 0.088, 0.088)
        ctx.restore()
      }
    texture.needsUpdate = true
  }
  function setTheme(id) {
    if (!surface.setTheme(id)) return
    rim.material[0].color.set(themes[id].rim)
    stone.needsUpdate = true
  }
  return { coordinates, setTheme }
}

export function shadowMap() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [r, a] of [
    [0, 1],
    [0.42, 0.97],
    [0.51, 0.85],
    [0.59, 0.48],
    [0.72, 0.18],
    [1, 0],
  ])
    fade.addColorStop(r, 'rgba(21,9,24,' + a + ')')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 128, 128)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}
