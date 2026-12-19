import { boards } from './catalog.js'
export const themes = {
  amethyst: { name: 'Ametiszt', light: '#f9e3d8', dark: '#665071', rim: '#312033' },
  emerald: { name: 'Smaragd', light: '#ebedd8', dark: '#296550', rim: '#122e28' },
  sapphire: { name: 'Zafír', light: '#e1efff', dark: '#325b91', rim: '#17283f' },
  walnut: { name: 'Dióbarna', light: '#ffe1b7', dark: '#875134', rim: '#392116' },
  wine: { name: 'Bordó', light: '#ffe6d8', dark: '#89374e', rim: '#381923' },
  graphite: { name: 'Grafit', light: '#eeeff1', dark: '#505258', rim: '#232329' },
  sunrise: { name: 'Hajnal', light: '#ffe3b4', dark: '#ac4664', rim: '#58243c', stars: 3 },
  ice: { name: 'Jégpalota', light: '#d8fffc', dark: '#13778e', rim: '#0f344d', stars: 10 },
  cosmos: { name: 'Galaxis', light: '#e4cff9', dark: '#362775', rim: '#160f39', stars: 24 },
  sovereign: { name: 'Fekete-arany', light: '#ebbf62', dark: '#18151f', rim: '#9d722c', owner: true },
  ...boards,
}
export const rewardBoards = Object.entries(themes).filter(([, theme]) => theme.stars)
export const unlockedBoard = (id, stars, items = [], owner = false) =>
  Object.hasOwn(themes, id) &&
  (!themes[id].owner || owner) &&
  (!themes[id].price || items.includes(id)) &&
  (!themes[id].stars || stars >= themes[id].stars)
export const defaultTheme = 'amethyst'

// Use one canvas for either renderer. Only the colours change, so the marble
// veins and highlights stay aligned with the same squares in both views.
export function boardSurface(onLoad) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const marble = new Image()
  let current

  function paint() {
    const { light, dark } = themes[current]
    const size = canvas.width / 8
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        ctx.fillStyle = (row + col) % 2 ? dark : light
        ctx.fillRect(col * size, row * size, size, size)
      }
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
        if (current === 'ocean') {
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
    if (current) paint()
    onLoad?.()
  }
  marble.src = new URL('../assets/stone.webp', import.meta.url).href
  return {
    canvas,
    setTheme(id) {
      if (current === id) return false
      current = id
      paint()
      return true
    },
  }
}
