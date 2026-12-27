// The wire format stores palette and feature indices only, never custom SVG.
export const isDesign = (value) =>
  typeof value === 'string' && /^av1[0-5][0-5][0-4][0-5][0-3][0-4]$/.test(value)
const backgrounds = ['#6043a3', '#107b83', '#bd4061', '#37489c', '#ad592a', '#276649']
const skins = ['#ffe2c4', '#f8c28c', '#d99765', '#a96342', '#704135', '#bda1ff']
const colors = ['#281e35', '#773f2a', '#ffc657', '#eee4ff', '#ed567c', '#2bdac4']
const fields = [
  ['Háttér', ['Ibolya', 'Lagúna', 'Málna', 'Éjkék', 'Borostyán', 'Erdő']],
  ['Bőrszín', ['Porcelán', 'Barack', 'Méz', 'Karamell', 'Gesztenye', 'Levendula']],
  ['Frizura', ['Oldalra fésült', 'Tüskés', 'Göndör', 'Hosszú', 'Kopasz']],
  ['Hajszín', ['Éjfekete', 'Barna', 'Szőke', 'Ezüst', 'Rózsaszín', 'Türkiz']],
  ['Arckifejezés', ['Mosolygós', 'Vidám', 'Kacsintós', 'Elszánt']],
  ['Kiegészítő', ['Nincs', 'Korona', 'Szemüveg', 'Napszemüveg', 'Cicafül']],
]

export function face(code) {
  if (!isDesign(code)) return ''
  const [bg, skin, hair, color, mood, extra] = code.slice(3).split('').map(Number)
  const fringe = [
    'M21 48Q13 11 50 12Q87 10 79 48Q70 44 66 29Q54 41 21 48',
    'M22 48L12 21L31 26L26 8L47 20L57 6L65 22L83 15L78 48L68 32L52 39L48 31L31 39L30 33Z',
    'M23 51Q8 47 17 33Q12 20 29 20Q35 6 49 14Q63 3 71 20Q89 21 82 35Q91 47 77 51L71 38Q60 45 52 35Q43 44 32 37Z',
    'M17 65Q9 9 50 12Q91 8 83 65L74 44Q56 38 50 26Q44 38 26 44Z',
    '',
  ][hair]
  const eye = '<ellipse rx="3.3" ry="4.6"/><circle cx="1" cy="-1.6" r="1" fill="white"/>'
  const wink = '<path d="M-5 1Q0-5 5 1" stroke="#291935" stroke-width="3" fill="none"/>'
  return `<svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" fill="#291935" stroke-linecap="round">
    <rect width="100" height="100" fill="${backgrounds[bg]}"/>
    <circle cx="27" cy="12" r="65" fill="#fff" opacity=".12"/>
    <path d="M8 60l2 5 5 2-5 2-2 5-2-5-5-2 5-2ZM88 26l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#fff7"/>
    ${hair === 3 ? `<rect x="16" y="27" width="68" height="66" rx="20" fill="${colors[color]}"/>` : ''}
    <path d="M11 105Q17 77 50 77Q83 77 89 105" fill="#221d40"/>
    <path d="M28 82L50 99L72 82" fill="none" stroke="#ffd779" stroke-width="4"/>
    <g fill="${skins[skin]}"><rect x="41" y="68" width="18" height="18" rx="8"/>
    <circle cx="23" cy="55" r="7"/><circle cx="77" cy="55" r="7"/>
    <rect x="23" y="17" width="54" height="63" rx="26"/></g>
    <path d="${fringe}" fill="${colors[color]}"/>
    <g transform="translate(38 52)">${mood === 1 ? wink : eye}</g>
    <g transform="translate(62 52)">${mood === 1 || mood === 2 ? wink : eye}</g>
    <path stroke="#291935" stroke-width="3" fill="${mood === 1 ? '#812743' : 'none'}" d="${['M43 65Q50 72 57 65', 'M41 63H59Q50 81 41 63', 'M44 67Q52 70 58 63', 'M44 67H56M33 44L43 47M57 47L67 44'][mood]}"/>
    <path d="M30 60h6M64 60h6" stroke="#ee5260" stroke-width="4" opacity=".48"/>
    ${extra === 1 ? '<path d="M35 28L29 10L43 17L50 4L57 17L71 10L65 28Z" fill="#ffcf4f" stroke="#fff1a7" stroke-width="2"/><circle cx="50" cy="20" r="4" fill="#c63866"/>' : ''}
    ${extra === 2 || extra === 3 ? `<g stroke="#19152c" stroke-width="3" fill="${extra === 3 ? '#242039' : 'none'}"><circle cx="37" cy="52" r="10"/><circle cx="63" cy="52" r="10"/><path d="M47 51h6"/></g><path d="M32 50l4-4M58 50l4-4" stroke="white" stroke-width="2"/>` : ''}
    ${extra === 4 ? '<path d="M18 35L19 9L40 22M60 22L81 9L82 35" fill="#ff95ae" stroke="#291935" stroke-width="5"/>' : ''}
  </svg>`
}

export function editor(container, original, select) {
  container.innerHTML = `<summary>Avatár készítése</summary><div class="faceSample"></div>
    <div class="faceFields">${fields.map(([title, options]) => `<label>${title}<select>${options.map((o) => '<option>' + o + '</option>').join('')}</select></label>`).join('')}</div>
    <button type="button" class="secondary">Véletlenszerű</button>
    <button type="button" class="primary">Avatár használata</button>`
  const menus = [...container.querySelectorAll('select')]
  const code = () => 'av1' + menus.map((m) => m.selectedIndex).join('')
  const redraw = () => {
    container.querySelector('.faceSample').innerHTML = face(code())
  }
  const initial = isDesign(original) ? original : 'av1010001'
  menus.forEach((m, i) => {
    m.selectedIndex = Number(initial[3 + i])
    m.onchange = () => {
      redraw()
      select(code())
    }
  })
  redraw()
  container.querySelector('.secondary').onclick = () => {
    for (const m of menus) m.selectedIndex = Math.floor(Math.random() * m.length)
    redraw()
    select(code())
  }
  container.querySelector('.primary').onclick = () => {
    select(code())
    container.open = false
    container.querySelector('summary').textContent = 'Avatár szerkesztése'
    container.closest('form').querySelector(':scope > button.primary').scrollIntoView({ block: 'nearest' })
  }
}
