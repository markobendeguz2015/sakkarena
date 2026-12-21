import { currentAccount, clubCall } from './account.js'
import { themes } from './themes.js'
import { mates } from './catalog.js'
import { scenes } from './backgrounds.js'

export const designs = {}
function draw(canvas, d) {
  const c = canvas.getContext('2d')
  c.clearRect(0, 0, canvas.width, canvas.height)
  c.save()
  c.scale(canvas.width / 600, canvas.height / 600)
  if (d.kind === 'board') {
    for (let i = 0; i < 64; i++) {
      c.fillStyle = (i + Math.floor(i / 8)) % 2 ? d.dark : d.light
      c.fillRect((i % 8) * 75, Math.floor(i / 8) * 75, 75, 75)
    }
    c.globalAlpha = 0.5
  } else if (d.kind === 'scene') {
    const gradient = c.createLinearGradient(0, 0, 0, 600)
    gradient.addColorStop(0, d.dark)
    gradient.addColorStop(1, d.light)
    c.fillStyle = gradient
    c.fillRect(0, 0, 600, 600)
  }
  c.lineCap = c.lineJoin = 'round'
  for (const { color, size, xy } of d.paths) {
    c.lineWidth = size
    c.strokeStyle = color
    c.beginPath()
    c.moveTo(xy[0], xy[1])
    for (let i = 0; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1])
    c.stroke()
  }
  c.restore()
}
export async function loadDesigns(body) {
  if (!currentAccount()) return []
  const { designs: list } = await clubCall('design', body)
  for (const d of list) {
    if (!d.public || designs[d.id]) continue
    const canvas = document.createElement('canvas')
    canvas.width = d.kind === 'scene' ? 1280 : 800
    canvas.height = d.kind === 'scene' ? 720 : 800
    draw(canvas, d)
    d.image = canvas.toDataURL('image/webp', 0.94)
    const full = document.createElement('canvas')
    full.width = canvas.width
    full.height = canvas.height
    full.getContext('2d').drawImage(canvas, 0, 0)
    canvas.width = 240
    canvas.height = d.kind === 'scene' ? 135 : 240
    draw(canvas, d)
    d.thumb = canvas.toDataURL('image/webp', 0.88)
    designs[d.id] = d
    if (d.kind === 'board') themes[d.id] = { ...d, rim: d.dark, art: true, texture: full }
    if (d.kind === 'scene') scenes[d.id] = { ...d, focus: '50%', art: true }
    if (d.kind === 'mate') mates[d.id] = { ...d, symbol: '✦', texture: full }
  }
  return list
}
export function designPanel(parent, labels) {
  const panel = document.createElement('details')
  panel.id = 'designer'
  panel.innerHTML = `<summary>Saját tervező</summary>
 <label>Név<input id="artName" maxlength="32" placeholder="Saját alkotás"></label>
 <label>Típus<select id="artKind"><option value="board">Sakktábla</option><option value="scene">Háttér</option><option value="mate">Mattanimáció</option></select></label>
 <div class="palette"><label>Világos<input type="color" value="#ebddae"></label><label>Sötét<input type="color" value="#46256d"></label><label>Ecset<input type="color" value="#ffb331"></label></div>
 <label>Ecsetméret<input type="range" min="1" max="65" value="10"></label>
 <canvas width="600" height="600" aria-label="Rajzfelület"></canvas>
 <button class="secondary" data-undo>Utolsó vonal vissza</button>
 <button class="secondary" data-clear>Új rajz</button>
 <label>Ár érmében<input type="number" min="0" max="100000" value="100"></label>
 <label>Ritkaság<select id="tier">${labels.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select></label>
 <button class="primary" data-save>Vázlat mentése</button><output></output><div class="drafts"></div>`
  parent.append(panel)
  const $ = (q) => panel.querySelector(q)
  const canvas = $('canvas'),
    [light, dark, brush] = panel.querySelectorAll('[type=color]')
  let paths = [],
    line,
    busy = false
  const draft = () => ({
    name: $('#artName').value.trim(),
    kind: $('#artKind').value,
    light: light.value,
    dark: dark.value,
    price: Number($('[type=number]').value),
    tier: Number($('#tier').value),
    paths,
  })
  const refresh = () => {
    canvas.height = $('#artKind').value === 'scene' ? 338 : 600
    draw(canvas, draft())
  }
  function add(e) {
    if (!line) return
    const r = canvas.getBoundingClientRect()
    const bound = (n) => Math.min(600, Math.max(0, Math.round(n * 600)))
    const x = bound((e.clientX - r.left) / r.width),
      y = bound((e.clientY - r.top) / r.height)
    if (Math.hypot(x - line.xy.at(-2), y - line.xy.at(-1)) < 3) return
    if (JSON.stringify(paths).length > 16900) {
      $('output').textContent = 'Megtelt a rajz. Mentsd el vagy vonj vissza egy vonalat.'
      return
    }
    line.xy.push(x, y)
    draw(canvas, draft())
  }
  canvas.onpointerdown = (e) => {
    if (paths.length >= 160 || JSON.stringify(paths).length > 16900) return
    canvas.setPointerCapture(e.pointerId)
    line = { xy: [], color: brush.value, size: Number($('[type=range]').value) }
    paths.push(line)
    add(e)
  }
  canvas.onpointermove = add
  canvas.onlostpointercapture = () => (line = null)
  panel.oninput = refresh
  $('[data-undo]').onclick = () => {
    paths.pop()
    refresh()
  }
  $('[data-clear]').onclick = () => {
    paths = []
    refresh()
  }
  async function update(body) {
    if (busy) return
    busy = true
    try {
      const list = await loadDesigns(body)
      const root = $('.drafts')
      root.replaceChildren()
      $('output').textContent =
        body?.action === 'save'
          ? 'Privát vázlat mentve.'
          : body?.action === 'publish'
            ? 'Megjelent az Arénaboltban.'
            : ''
      for (const d of list) {
        const row = document.createElement('article')
        const title = document.createElement('strong')
        title.textContent = d.name + ' · ' + (d.public ? 'Bolti' : 'Vázlat') + ' · ' + d.price + ' ◈'
        row.append(title)
        const btn = (name, action) => {
          const b = document.createElement('button')
          b.className = 'secondary'
          b.textContent = name
          b.onclick = action
          row.append(b)
        }
        btn('Betöltés másolatként', () => {
          paths = structuredClone(d.paths)
          $('#artName').value = d.name
          $('#artKind').value = d.kind
          light.value = d.light
          dark.value = d.dark
          $('#tier').value = d.tier
          $('[type=number]').value = d.price
          refresh()
          canvas.scrollIntoView({ block: 'center' })
        })
        if (!d.public) {
          btn(
            'Közzététel',
            () => confirm('Megjelenhet a boltban?') && update({ action: 'publish', id: d.id }),
          )
          btn(
            'Vázlat törlése',
            () => confirm('Törlöd a vázlatot?') && update({ action: 'discard', id: d.id }),
          )
        }
        root.append(row)
      }
    } catch {
      $('output').textContent = 'Nem sikerült. Ellenőrizd a nevet, az árat és a rajz méretét.'
    } finally {
      busy = false
    }
  }
  $('[data-save]').onclick = () => update({ action: 'save', draft: draft() })
  panel.ontoggle = () => {
    if (panel.open) update()
  }
  refresh()
}
