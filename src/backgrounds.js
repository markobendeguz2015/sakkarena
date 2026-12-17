// The scenery belongs to this browser, independently of any saved game or room.
const key = 'sakkarena.background.v1'
const scenes = {
  alkony: { name: 'Alkony', image: './assets/alkony.png', focus: '34%' },
  kastely: { name: 'Kastély', image: './assets/backgrounds/kastely.webp', focus: '6%' },
  vilagur: { name: 'Világűr', image: './assets/backgrounds/vilagur.webp', focus: '24%' },
  tengerpart: { name: 'Tengerpart', image: './assets/backgrounds/tengerpart.webp', focus: '79%' },
}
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
  if (Object.hasOwn(scenes, saved)) selected = saved
} catch {}
show(selected)

export function backgroundPicker(fieldset, checkIcon, notify) {
  for (const [id, scene] of Object.entries(scenes)) {
    const label = document.createElement('label')
    label.innerHTML = `
      <input type="radio" name="background" value="${id}" ${selected === id ? 'checked' : ''}
        style="background-image:url(./assets/backgrounds/${id}-mini.webp);background-position:${scene.focus} center">
      ${checkIcon}${scene.name}`
    fieldset.append(label)
  }
  fieldset.onchange = event => {
    const id = event.target.value
    if (!Object.hasOwn(scenes, id)) return
    show(id, notify)
    try {
      localStorage.setItem(key, id)
    } catch {
      notify('A háttér csak ezen a lapon változott meg. A böngésző nem engedélyezi a mentést.')
    }
  }
}
