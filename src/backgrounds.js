// The scenery belongs to this browser, independently of any saved game or room.
import { christmasActive } from './holiday.js'
import { cities, hasItem } from './catalog.js'
import { currentAccount, scoped } from './account.js'
const baseKey = 'sakkarena.background.v1'
let key = baseKey
let player
const available = (id) =>
  (id !== 'lapland' || christmasActive()) && Object.hasOwn(scenes, id) &&
  ((!cities[id] && !scenes[id].art) || hasItem(id, player, currentAccount()?.rewards))
export const scenes = {
  alkony: { name: 'Alkony', image: './assets/backgrounds/alkony.webp', focus: '34%' },
  kastely: { name: 'Kastély', image: './assets/backgrounds/kastely.webp', focus: '50%' },
  vilagur: { name: 'Világűr', image: './assets/backgrounds/vilagur.webp', focus: '24%' },
  tengerpart: { name: 'Tengerpart', image: './assets/backgrounds/tengerpart.webp', focus: '79%' },
}
for (const [id, city] of Object.entries(cities))
  scenes[id] = { ...city, image: './assets/backgrounds/' + id + '.webp' }
const root = document.documentElement
const fallback = 'alkony'
let selected = fallback
let pending

function show(id, notify) {
  const scene = scenes[id]
  const image = new Image()
  pending = image
  selected = id
  // Keep the previous image visible while loading. Only the latest selection
  // may update the background, even if requests finish out of order.
  image.onload = () => {
    if (pending !== image) return
    root.style.setProperty('--landscape', 'url("' + scene.image + '")')
    root.style.setProperty('--landscape-focus', scene.focus)
    root.dataset.background = id
    pending = null
  }
  image.onerror = () => {
    if (pending !== image) return
    pending = null
    selected = root.dataset.background || fallback
    const input = document.querySelector('#backgrounds input[value="' + selected + '"]')
    if (input) input.checked = true
    try {
      localStorage.setItem(key, selected)
    } catch {}
    if (!root.dataset.background && id !== fallback) show(fallback)
    notify?.('A háttér nem töltődött be. Próbáld újra később.')
  }
  image.fetchPriority = 'high'
  image.src = scene.image
}

try {
  const saved = localStorage.getItem(key)
  if (available(saved)) selected = saved
} catch {}
show(selected)

export function restoreBackground(profile) {
  player = profile
  key = scoped(baseKey)
  try {
    const id = localStorage.getItem(key)
    if (id !== selected && available(id)) show(id)
  } catch {}
}
export function chooseBackground(id, notify) {
  if (!available(id)) return
  show(id, notify)
  try {
    localStorage.setItem(key, id)
  } catch {
    notify('A háttér csak ezen a lapon változott meg.')
  }
}
export function backgroundPicker(fieldset, checkIcon, notify) {
  for (const [id, scene] of Object.entries(scenes)) {
    const label = document.createElement('label')
    const locked = !available(id)
    label.title = locked
      ? 'ChessShop · ' + scene.price + ' érme' + (scene.goal ? ' vagy ' + scene.goal + ' győzelem' : '')
      : scene.landmark || scene.name
    label.innerHTML = `
      <input ${locked ? 'disabled' : ''} type="radio"  name="background" value="${id}" ${selected === id ? 'checked' : ''}
        style="background-image:url(${scene.thumb || './assets/backgrounds/' + id + '-mini.webp'});background-position:${scene.focus} center">
      ${checkIcon}${scene.name}${locked ? '<small>ChessShop</small>' : ''}`
    fieldset.append(label)
  }
  fieldset.onchange = (event) => chooseBackground(event.target.value, notify)
}

export function reconcileBackground() {
  if (!available(selected)) show(fallback)
}

setInterval(() => {
  if (selected === 'lapland' && !christmasActive()) show(fallback)
}, 1000)
