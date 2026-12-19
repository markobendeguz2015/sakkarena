const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
function layer(parent, duration, paint) {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999'
  const w = innerWidth,
    h = innerHeight
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  parent.append(canvas)
  const start = performance.now()
  function frame(time) {
    const t = Math.max(0, (time - start) / duration)
    if (t >= 1 || !canvas.isConnected || parent.open === false) {
      canvas.remove()
      return
    }
    ctx.clearRect(0, 0, w, h)
    ctx.save()
    paint(ctx, w, h, t)
    ctx.restore()
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
export function celebrateWin(id) {
  if (!id || reduced()) return
  const dialog = document.getElementById('modal')
  dialog.querySelector('canvas[data-prize]')?.remove()
  const random = Array.from({ length: 400 }, () => Math.random())
  layer(dialog, 2000, (c, w, h, t) => {
    c.globalAlpha = Math.min(1, (1 - t) * 4)
    if (id === 'goldRain') {
      for (let i = 0; i < 120; i++) {
        const y = (t * 1.65 - random[i]) * h
        c.save()
        c.translate(random[i + 120] * w + 25 * Math.sin(t * 7 + i), y)
        c.rotate(5 * t + i)
        c.fillStyle = ['#ffe497', '#ffb737', '#fff5d8'][i % 3]
        c.fillRect(-3, -6, 6 * Math.cos(14 * t + i), 12)
        c.restore()
      }
    } else if (id === 'lightning') {
      c.strokeStyle = '#c9faff'
      c.shadowColor = '#439aff'
      c.shadowBlur = 15
      c.globalAlpha *= Math.min(1, 2 * (1 - t))
      for (let i = 0; i < 3; i++) {
        const x = w * [0.14, 0.86, 0.5][i]
        c.beginPath()
        c.moveTo(x, 0)
        for (let j = 1; j <= Math.min(26, t * 95); j++) {
          const dx = (random[i * 30 + j] - 0.5) * Math.min(130, w * 0.22)
          const y = (j * h) / 30
          c.lineTo(x + dx, y)
          if (j % 4 === 0) {
            c.lineTo(x + dx * 2, y + 32)
            c.lineTo(x + dx, y)
          }
        }
        c.lineWidth = 3
        c.stroke()
      }
    } else {
      for (let i = 0; i < 6; i++) {
        const age = (t - i * 0.11) * 2.3
        if (age <= 0 || age >= 1) continue
        const x = [0.2, 0.8, 0.53, 0.14, 0.85, 0.39][i] * w,
          y = [0.25, 0.36, 0.15, 0.65, 0.7, 0.45][i] * h
        c.strokeStyle = ['#ffce64', '#67ffef', '#ef97ff'][i % 3]
        c.lineWidth = 2.6
        c.globalAlpha = 1 - age * age
        for (let j = 0; j < 52; j++) {
          const angle = j * 2.4,
            r = (1 - (1 - age) ** 3) * (45 + random[i * 52 + j] * 100)
          const dx = Math.cos(angle) * r,
            dy = Math.sin(angle) * r
          c.beginPath()
          c.moveTo(x + dx, y + dy + age * age * 80)
          c.lineTo(x + dx * 0.92, y + dy * 0.92 + age * age * 80)
          c.stroke()
        }
      }
    }
  })
  dialog.lastElementChild?.matches('canvas') && dialog.lastElementChild.setAttribute('data-prize', '')
}
export function rareMove(board, move, set) {
  if (
    reduced() ||
    !['arena', 'nebula', 'eclipse', 'nova', 'glacier', 'diamond', 'grandmaster'].includes(set?.id)
  )
    return
  const from = board.center(move.from),
    to = board.center(move.to)
  layer(document.fullscreenElement || document.body, 640, (c, w, h, t) => {
    const k = Math.min(1, t * 2)
    c.fillStyle = set.accent
    c.shadowColor = set.accent
    c.shadowBlur = 8
    for (let i = 0; i < 27; i++) {
      const p = Math.max(0, k - i / 45)
      const x = from.x + (to.x - from.x) * p,
        y = from.y + (to.y - from.y) * p
      c.globalAlpha = (1 - t) * (1 - i / 30)
      c.beginPath()
      c.arc(x + Math.cos(i * 4) * 6, y + Math.sin(i * 4) * 6, 3, 0, Math.PI * 2)
      c.fill()
    }
    if (t > 0.42) {
      c.strokeStyle = set.accent
      c.lineWidth = 3
      c.globalAlpha = (1 - t) * 1.6
      c.beginPath()
      c.ellipse(to.x, to.y, (t - 0.4) * 65, (t - 0.4) * 46, 0, 0, Math.PI * 2)
      c.stroke()
    }
  })
}
