import { boards } from './catalog.js'
export const themes = {
  classic: { name: 'Alap', light: '#ffebcd', dark: '#805e54', rim: '#422e33' },
  sunrise: { name: 'Hajnal', light: '#ffe3b4', dark: '#ac4664', rim: '#58243c', stars: 3 },
  ice: { name: 'Jégpalota', light: '#d8fffc', dark: '#13778e', rim: '#0f344d', stars: 10 },
  cosmos: { name: 'Galaxis', light: '#e4cff9', dark: '#362775', rim: '#160f39', stars: 24 },
  sovereign: { name: 'Fekete-arany', light: '#ebbf62', dark: '#18151f', rim: '#9d722c', owner: true },
  ...boards,
}
export const rewardBoards = Object.entries(themes).filter(([, theme]) => theme.stars)
export const unlockedBoard = (id, stars, items = [], owner = false, wins = 0) =>
  Object.hasOwn(themes, id) &&
  (!themes[id].owner || owner) &&
  ((!themes[id].price && !themes[id].art) || items.includes(id) || wins >= themes[id].goal) &&
  (!themes[id].stars || stars >= themes[id].stars)
export const defaultTheme = 'classic'

// Use one canvas for either renderer. Only the colours change, so the marble
// veins and highlights stay aligned with the same squares in both views.
export function boardSurface(onLoad) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const marble = new Image()
  let current, still, timer
  function shimmer() {
    clearTimeout(timer)
    if (!['cosmic', 'polarBoard'].includes(current)) {
      still = null
      return
    }
    if (!still) {
      still = document.createElement('canvas')
      still.width = still.height = canvas.width
      still.getContext('2d').drawImage(canvas, 0, 0)
    }
    if (!document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const phase = performance.now() / 1600
      ctx.drawImage(still, 0, 0)
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      for (let i = 0; i < 6; i++) {
        const x = 800 + 870 * Math.sin(phase * 0.42 + i)
        const y = 800 + 760 * Math.cos(phase * 0.7 + i * 13)
        const light = ctx.createRadialGradient(x, y, 0, x, y, 480)
        light.addColorStop(0, current === 'polarBoard' ? '#3dffbd55' : '#ba65ff55')
        light.addColorStop(1, '#708fff00')
        ctx.fillStyle = light
        ctx.fillRect(x - 480, y - 480, 960, 960)
      }
      ctx.restore()
      onLoad?.()
    }
    timer = setTimeout(shimmer, 160)
  }

  function paint() {
    const { light, dark } = themes[current]
    const size = canvas.width / 8
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        ctx.fillStyle = (row + col) % 2 ? dark : light
        ctx.fillRect(col * size, row * size, size, size)
      }
    }
    if (themes[current].texture) {
      ctx.drawImage(themes[current].texture, 0, 0, canvas.width, canvas.height)
      return
    }
    if (!marble.naturalWidth) return
    ctx.save()
    if (current !== defaultTheme) {
      ctx.globalCompositeOperation = 'luminosity'
      ctx.globalAlpha = 0.85
    }
    ctx.drawImage(marble, 0, 0, canvas.width, canvas.height)
    ctx.restore()
    if (themes[current].price) {
      ctx.save()
      for (let i = 0; i < 64; i++) {
        ctx.save()
        ctx.translate(((i % 8) + 0.5) * size, (Math.floor(i / 8) + 0.5) * size)
        ctx.beginPath()
        ctx.rect(-100, -100, 200, 200)
        ctx.clip()
        ctx.strokeStyle = '#ffffff55'
        ctx.lineWidth = 2
        if (themes[current].goal && current !== 'obsidian') {
          ctx.globalAlpha = 0.32
          ctx.strokeStyle = '#fffddd'
          ctx.fillStyle = '#fffddd'
          if (current === 'bamboo' || current === 'marble') {
            ctx.rotate(current === 'marble' ? 0.82 : 0.16)
            for (let x = -120; x < 130; x += 31) {
              ctx.beginPath()
              for (let y = -145; y <= 145; y += 5)
                ctx.lineTo(x + (current === 'marble' ? 12 : 2) * Math.sin(i + x + y / 22) + Math.sin(y), y)
              ctx.stroke()
            }
          } else if (current === 'neon' || current === 'pharaoh') {
            ctx.strokeStyle = current === 'neon' ? '#47ffff' : '#ffe465'
            ctx.lineWidth = 5
            ctx.strokeRect(-95, -95, 190, 190)
            if (current === 'pharaoh') {
              ctx.rotate(Math.PI / 4)
              ctx.strokeRect(-55, -55, 110, 110)
            }
          } else if (current === 'cosmic' || current === 'polarBoard') {
            for (let j = 0; j < 65; j++) {
              ctx.fillRect(Math.sin(i + j * 76) * 99, Math.cos(j * 11 + i) * 98, 3, 3)
              ctx.fillStyle = current === 'polarBoard' ? '#45ffd007' : '#ec78ff08'
              ctx.fillRect(j * 4 - 128, Math.sin(j / 14 + i) * 38 - 45, 50, 90)
              ctx.fillStyle = '#ffffff'
            }
          } else {
            ctx.font = '110px serif'
            ctx.textAlign = 'center'
            ctx.fillText({ blossom: '✿', bloodmoon: '☾', heaven: '✧' }[current], 0, 38)
          }
        } else if (current === 'christmasBoard') {
          ctx.fillStyle = i % 2 ? '#f3d9a660' : '#265d4345'
          ctx.font = '74px serif'
          ctx.textAlign = 'center'
          ctx.fillText(i % 3 ? '❄' : '✦', 0, 28)
        } else if (current === 'ocean') {
          for (let j = -100; j < 110; j += 22) {
            ctx.beginPath()
            for (let x = -100; x <= 100; x += 3) ctx.lineTo(x, j + 9 * Math.sin(x / 27 + i))
            ctx.stroke()
          }
        } else if (current === 'spiral') {
          for (let j = 0; j < 175; j++) {
            const t = j * 0.044 + i + (j % 2) * Math.PI
            ctx.fillStyle = j % 3 ? '#fffaff99' : '#fc8df8aa'
            ctx.beginPath()
            ctx.arc(Math.cos(t) * j * 0.62, Math.sin(t) * j * 0.42, j % 9 === 0 ? 2.3 : 1, 0, Math.PI * 2)
            ctx.fill()
          }
        } else if (current === 'lava') {
          ctx.strokeStyle = '#ffae4abf'
          ctx.shadowColor = '#ff4200'
          ctx.shadowBlur = 10
          ctx.rotate(((i % 4) * Math.PI) / 2)
          for (let b = 0; b < 3; b++) {
            ctx.beginPath()
            for (let j = 0; j < 12; j++)
              ctx.lineTo(-70 + b * 80 + 20 * Math.sin(j * 39 + i + b), j * 20 - 104)
            ctx.stroke()
          }
        } else {
          ctx.rotate(i)
          for (let j = 0; j < 12; j++) {
            ctx.rotate(Math.PI / 6)
            ctx.fillStyle = j % 2 ? '#ffffff36' : '#6dcfff24'
            ctx.beginPath()
            ctx.moveTo(0, 0)
            ctx.lineTo(0, 155)
            ctx.lineTo(77, 134)
            ctx.closePath()
            ctx.fill()
            ctx.stroke()
          }
        }
        ctx.restore()
      }
      ctx.restore()
      return
    }
    if (!themes[current].stars) return
    // Draw the inlays on the board texture once, shared by both renderers.
    ctx.save()
    ctx.lineWidth = 2
    for (let i = 0; i < 64; i++) {
      const x = (i % 8) * size,
        y = Math.floor(i / 8) * size
      ctx.save()
      ctx.translate(x + size / 2, y + size / 2)
      if (current === 'cosmos') {
        ctx.fillStyle = '#fffaffbb'
        for (let j = 1; j <= 16; j++) {
          ctx.beginPath()
          const k = 17 * i + j
          ctx.arc(((k * 101) % 193) - 96, ((k * k * 53) % 191) - 95, j % 5 === 0 ? 2.2 : 1, 0, Math.PI * 2)
          ctx.fill()
        }
      } else {
        const dawn = current === 'sunrise'
        ctx.strokeStyle = dawn ? '#ffcd816e' : '#c6fbff88'
        ctx.beginPath()
        if (dawn) {
          ctx.arc(0, 0, 47, 0, 2 * Math.PI)
          for (let j = 0; j < 24; j++) {
            ctx.rotate(Math.PI / 12)
            ctx.moveTo(0, 55)
            ctx.lineTo(0, j % 2 ? 70 : 88)
          }
        } else {
          for (let j = 0; j < 6; j++) {
            ctx.rotate(Math.PI / 3)
            ctx.moveTo(0, 0)
            ctx.lineTo(0, 86)
            for (const sign of [-1, 1]) {
              ctx.moveTo(0, 47)
              ctx.lineTo(sign * 23, 69)
              ctx.moveTo(0, 24)
              ctx.lineTo(sign * 18, 38)
            }
          }
        }
        ctx.stroke()
      }
      ctx.restore()
    }
    ctx.restore()
  }

  // Keep the WebGL texture size stable while the image loads.
  canvas.width = canvas.height = 1600
  marble.onload = () => {
    if (current) {
      still = null
      paint()
      shimmer()
    }
    onLoad?.()
  }
  marble.src = new URL('../assets/stone.webp', import.meta.url).href
  return {
    canvas,
    setTheme(id) {
      if (current === id) return false
      current = id
      still = null
      paint()
      shimmer()
      return true
    },
  }
}
