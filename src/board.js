import * as T from '../vendor/three.module.min.js'
import { pieceLibrary } from './pieces.js'
import { flatPlane, shadowMap, table } from './table.js'

const files = 'abcdefgh'
const squareAt = (x, z, flip) => {
  const sign = flip ? -1 : 1
  const i = Math.floor(4 + x * sign),
    j = Math.floor(4 - z * sign)
  return i >= 0 && i < 8 && j >= 0 && j < 8 ? files[i] + (j + 1) : null
}
function location(square, flip) {
  const k = flip ? -1 : 1
  return new T.Vector3((files.indexOf(square[0]) - 3.5) * k, 0, (4.5 - Number(square[1])) * k)
}
const flat = (color, opacity) =>
  new T.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false })

export function createBoard(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(26, 1, 8, 180)
  const { coordinates, setTheme } = table(scene, requestPaint),
    { models, applySets, cycleOmega } = pieceLibrary(),
    shadow = shadowMap()
  const pieces = new T.Group(),
    markers = new T.Group()
  scene.add(pieces, markers)
  const geometries = {
    square: new T.PlaneGeometry(0.995, 0.995),
    dot: new T.CircleGeometry(0.119, 36),
    ring: new T.RingGeometry(0.396, 0.469, 52),
  }
  const styles = {
    last: flat(0xffbf46, 0.43),
    selected: flat(0xffbf42, 0.81),
    check: flat(0xff4040, 0.84),
    hint: flat(0x54f2bd, 0.66),
    dot: flat(0x39263f, 0.75),
    ring: flat(0xda572a, 0.88),
    hover: flat(0xffefd7, 0.25),
    focus: flat(0x62dafe, 0.68),
  }
  function mark(square, style, shape = 'square') {
    const mesh = new T.Mesh(geometries[shape], styles[style])
    mesh.rotation.x = -Math.PI / 2
    mesh.position.copy(location(square, view.flip))
    mesh.position.y = 0.006 + 0.0003 * markers.children.length
    markers.add(mesh)
  }
  const ray = new T.Raycaster(),
    plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
  let view,
    motion,
    drag,
    frame,
    lastSize = '',
    oldLabels
  const pool = new Map()
  function figure(piece) {
    const kind = view.sets[piece.color].id
    const prefix = ['omega','atlantis','infinity','emperor','paradox'].includes(kind) ? 'omega' :
      ['titan','eternity'].includes(kind) ? kind : ''
    const id = prefix + piece.color + piece.type
    if (!pool.has(id)) pool.set(id, [])
    const cache = pool.get(id)
    let obj = cache.find((g) => !g.parent)
    if (!obj) {
      obj = new T.Group()
      const contact = flatPlane(piece.type === 'p' ? 1.09 : 1.34, flat(0xffffff, 0.93), 0.014)
      const cast = flatPlane(piece.type === 'p' ? 1.42 : 1.72, flat(0xffffff, 0.33), 0.012)
      cast.scale.set(1, 0.73, 1)
      cast.position.x = 0.17
      cast.position.z = 0.115
      cast.rotation.z = -0.48
      contact.material.map = cast.material.map = shadow
      // Broaden the silhouettes without letting tall crowns obscure the next rank.
      const model = models[id].clone()
      const width = { p: 1.36, n: 1.2, b: 1.24, r: 1.22, q: 1.14, k: 1.13 }[piece.type]
      model.scale.x *= width
      model.scale.z *= piece.type === 'p' ? 1.26 : width
      model.scale.y *= piece.type === 'p' ? 1.22 : 1.07
      obj.add(model, contact, cast)
      cache.push(obj)
    }
    obj.userData.square = piece.square
    obj.position.copy(location(piece.square, view.flip))
    pieces.add(obj)
    return obj
  }
  const phone = matchMedia('(max-width: 600px), (max-height: 510px) and (orientation: landscape)')
  function placeCamera() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    const { tilt, yaw } = view
    const key = [w, h, tilt, yaw, devicePixelRatio, phone.matches, view.labels].join()
    if (key === lastSize) return
    lastSize = key
    renderer.setPixelRatio(Math.min(2, Math.max(1.25, devicePixelRatio)))
    renderer.setSize(w, h, false)
    const a = (tilt * Math.PI) / 180,
      b = (yaw * Math.PI) / 180
    // Reduce foreshortening on phones so the back ranks stay easy to tap.
    camera.position.setFromSphericalCoords(phone.matches ? 145 : 30, Math.PI / 2 - a, b)
    camera.lookAt(0, 0, 0)
    camera.aspect = w / h
    camera.zoom = 1
    camera.clearViewOffset()
    camera.updateMatrixWorld()
    camera.updateProjectionMatrix()
    // Fit the rails and the silhouette of the tallest pieces to the viewport.
    const edge = phone.matches ? 4.01 : 4.32
    const corners = []
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        for (const y of phone.matches ? [0] : [-0.36, 0]) corners.push(new T.Vector3(i * edge, y, j * edge))
        corners.push(new T.Vector3(i * 3.85, 1.56, j * 3.85), new T.Vector3(i * 3.66, 1.87, j * 3.6))
      }
    corners.forEach((p) => p.project(camera))
    const top = Math.max(...corners.map((p) => p.y)),
      bottom = Math.min(...corners.map((p) => p.y))
    camera.zoom = Math.min(0.993 / Math.max(...corners.map((p) => Math.abs(p.x))), 1.98 / (top - bottom))
    camera.setViewOffset(w, h, 0, (-h * (top + bottom) * camera.zoom) / 4, w, h)
    camera.updateProjectionMatrix()
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  let colorTimer
  function paint() {
    frame = 0
    if (!view) return
    placeCamera()
    markers.clear()
    pieces.clear()
    const { flip, labels, last, selected, legal, check, hint, hover, focus } = view
    setTheme(view.theme)
    const labelKey = [flip, labels, phone.matches].join()
    if (oldLabels !== labelKey) {
      coordinates(flip, labels, phone.matches)
      oldLabels = labelKey
    }
    if (view.summit) for (const sq of view.summit) mark(sq,'last','ring')
    if (last) for (const sq of [last.from, last.to]) mark(sq, 'last')
    if (check) mark(check, 'check')
    if (hint) for (const sq of [hint.from, hint.to]) mark(sq, 'hint')
    if (selected) mark(selected, 'selected')
    if (hover && hover !== selected) mark(hover, 'hover')
    if (focus) mark(focus, 'focus', 'ring')
    for (const m of legal) mark(m.to, m.captured ? 'ring' : 'dot', m.captured ? 'ring' : 'dot')
    const progress = motion ? Math.min(1, (performance.now() - motion.start) / motion.duration) : 1
    for (const piece of view.pieces) {
      const obj = figure(piece)
      let lift = 0
      if (motion && progress < 1) {
        const from = motion.targets[piece.square]
        if (from) {
          const t = progress * progress * (3 - 2 * progress)
          obj.position.lerp(location(from, flip), 1 - t)
          lift = Math.sin(Math.PI * progress) * (piece.type === 'n' ? 0.72 : 0.29)
        }
      }
      if (drag?.square === piece.square) {
        obj.position.copy(drag.point)
        lift = 0.27
      }
      const set = view.sets[piece.color]
      if (set.id === 'titan') obj.children[0].getObjectByName('gear').rotation.y =
        still.matches ? 0 : Math.floor(performance.now()/90)*Math.PI/48
      if (!still.matches && ['eternity','voidLord'].includes(set.id)) lift += .12 + .06*Math.sin(performance.now()/480 + obj.position.x)
      if (set.id === 'infinity') {
        const phase = still.matches ? 0 : performance.now()/650
        const base = models['omega'+piece.color+piece.type]
        obj.children[0].scale.y = base.scale.y * (piece.type==='p' ? 1.22 : 1.07) * (1+.075*Math.sin(phase))
      }
      obj.children[0].position.y = lift
      obj.children[1].material.opacity = 0.9 * Math.exp(-lift * 6)
    }
    clearTimeout(colorTimer)
    if (Object.values(view.sets).some(s=>['omega','infinity','thunderSet','genesis','voidLord','eternity','titan'].includes(s.id))) {
      cycleOmega(view.sets, still.matches ? 0 : performance.now())
      if (!still.matches && !canvas.hidden) colorTimer = setTimeout(requestPaint, 50)
    }
    renderer.render(scene, camera)
    if (progress < 1) requestPaint()
    else motion = null
  }
  function requestPaint() {
    if (!frame) frame = requestAnimationFrame(paint)
  }
  still.addEventListener('change', requestPaint)
  new ResizeObserver(requestPaint).observe(canvas)
  function pick(e) {
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      {
        x: ((e.clientX - rect.left) * 2) / rect.width - 1,
        y: 1 - ((e.clientY - rect.top) * 2) / rect.height,
      },
      camera,
    )
    const point = ray.ray.intersectPlane(plane, new T.Vector3())
    if (!point) return {}
    const square = squareAt(point.x, point.z, view.flip)
    const hit = ray.intersectObjects(
      pieces.children.filter((p) => p.userData.square !== drag?.square).map((p) => p.children[0]),
      true,
    )[0]
    let node = hit?.object
    while (node && !node.userData.square) node = node.parent
    return { point, square, figure: node?.userData.square }
  }
  return {
    snapshot() {
      renderer.render(scene,camera)
      const image = document.createElement("canvas")
      image.width = canvas.width
      image.height = canvas.height
      image.getContext("2d").drawImage(canvas,0,0)
      return {image,rect:canvas.getBoundingClientRect()}
    },
    center(square) {
      placeCamera()
      const v = location(square, view.flip).project(camera)
      const r = canvas.getBoundingClientRect()
      return { x: r.left + ((v.x + 1) * r.width) / 2, y: r.top + ((1 - v.y) * r.height) / 2 }
    },
    render(model, move) {
      if (view?.sets.w !== model.sets.w || view?.sets.b !== model.sets.b) applySets(model.sets)
      view = model
      if (move && view.animate) {
        const targets = { [move.to]: move.from }
        if (move.castle960) {
          delete targets[move.to]
          const short = move.isKingsideCastle()
          targets[(short ? 'g' : 'c') + move.to[1]] = move.from
          targets[(short ? 'f' : 'd') + move.to[1]] = move.to
        } else if (move.isKingsideCastle()) targets['f' + move.to[1]] = 'h' + move.to[1]
        else if (move.isQueensideCastle()) targets['d' + move.to[1]] = 'a' + move.to[1]
        motion = { targets, start: performance.now(), duration: 310, move }
      } else if (motion && motion.move !== view.last) motion = null
      requestPaint()
    },
    drag(square, point) {
      drag = point ? { square, point } : null
      requestPaint()
    },
    pick,
  }
}
