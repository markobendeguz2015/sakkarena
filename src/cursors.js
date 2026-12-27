const knight = 'M13 29Q13 24 20 18L13 22L10 19L17 11L17 7L21 10Q30 11 29 29Z M19 15h1'
const styles = {
  default: ['Alapértelmezett'],
  knight: ['Arany huszár', '#fff9ae', '#e58a12', knight],
  diamond: ['Gyémánt', '#f0ffff', '#08aaff', 'M9 16L14 10H25L30 16L20 29Z M9 16H30 M14 10L20 29L25 10'],
  crown: ['Korona', '#ffef86', '#ff9739', 'M12 27L9 13L16 18L20 9L24 18L30 13L27 27Z M12 24H27'],
  bolt: ['Villám', '#ffffaa', '#ffb300', 'M20 7H29L22 16H29L13 30L18 20H11Z'],
  flame: ['Láng', '#ff3344', '#ffe441', 'M18 29Q8 25 14 15L17 20Q22 14 19 7Q35 21 24 28Q21 30 18 29Z'],
  galaxy: ['Galaxis', '#57eeff', '#922eef', 'M20 19C26 12 30 23 22 27C12 32 6 18 16 11Q23 6 30 13Q18 9 16 19Q16 25 22 21Z M27 6V10M25 8H29'],
  founder: ['Alapító', '#7ffaff', '#a556ff', knight + ' M24 7L22 2L26 4L29 2L28 7Z'],
}

function image([, light, dark, shape]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">
    <linearGradient id="g" x2="0" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
    <g stroke="#191332" stroke-width="1.5" stroke-linejoin="round">
      <path fill="white" d="M1 1L4 17L8 9L16 5Z"/>
      <path fill="url(#g)" d="${shape}"/>
    </g></svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}

export function ownerCursor(key) {
  const root = document.documentElement
  function apply(id) {
    if (id === 'default') root.style.removeProperty('--owner-cursor')
    else root.style.setProperty('--owner-cursor', 'url("' + image(styles[id]) + '") 1 1, auto')
  }
  let selected = localStorage.getItem(key)
  if (!Object.hasOwn(styles, selected)) selected = 'default'
  apply(selected)
  return (anchor) => {
    const label = document.createElement('label')
    label.textContent = 'Egérkurzor'
    const select = document.createElement('select')
    select.id = 'ownerCursor'
    for (const [id, [name]] of Object.entries(styles)) select.add(new Option(name, id))
    select.value = selected
    select.onchange = () => {
      selected = select.value
      apply(selected)
      localStorage.setItem(key, selected)
    }
    label.append(select)
    anchor.after(label)
  }
}
