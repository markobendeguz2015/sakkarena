export const themes = {
  amethyst: { name: 'Ametiszt', light: '#f9e3d8', dark: '#665071', rim: '#312033' },
  emerald: { name: 'Smaragd', light: '#ebedd8', dark: '#296550', rim: '#122e28' },
  sapphire: { name: 'Zafír', light: '#e1efff', dark: '#325b91', rim: '#17283f' },
  walnut: { name: 'Dióbarna', light: '#ffe1b7', dark: '#875134', rim: '#392116' },
  wine: { name: 'Bordó', light: '#ffe6d8', dark: '#89374e', rim: '#381923' },
  graphite: { name: 'Grafit', light: '#eeeff1', dark: '#505258', rim: '#232329' },
}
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
