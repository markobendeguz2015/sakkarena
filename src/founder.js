import { founderSet } from './piece-sets.js'
import { sprite } from './controls.js'

export function founderStudio(key) {
  const initial = { crown: true, enabled: false, light: founderSet.light, dark: founderSet.dark, accent: founderSet.accent, glow: 35 }
  const prefs = { ...initial }
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    for (const [k,v] of Object.entries(saved || {})) {
      if (Object.hasOwn(initial,k) && typeof v === typeof initial[k] &&
          (typeof v !== 'string' || /^#[0-9a-f]{6}$/i.test(v))) prefs[k] = v
    }
  } catch {}
  const avatar = document.querySelector('#player .avatar')
  avatar.insertAdjacentHTML('beforeend','<span aria-hidden="true" class="floatingCrown">♛</span>')
  const crown = avatar.querySelector('.floatingCrown')
  document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <filter id="studio-w"><feColorMatrix color-interpolation-filters="sRGB"/></filter>
    <filter id="studio-b"><feColorMatrix color-interpolation-filters="sRGB"/></filter>
  </defs></svg>`)
  let custom
  function update() {
    crown.hidden = !prefs.crown
    custom = { ...founderSet, ...prefs, glow: prefs.glow / 100 }
    for (const side of ['w','b']) {
      const color = side === 'w' ? prefs.light : prefs.dark
      const matrix = color.slice(1).match(/../g).map(hex => {
        const c = parseInt(hex,16)/255
        return `0 ${0.6+c*0.45} 0 0 ${(c-0.5)*0.68}`
      })
      document.querySelector('#studio-'+side+' feColorMatrix').setAttribute('values', matrix.join(' ')+' 0 0 0 1 0')
      document.documentElement.style.setProperty('--studio-'+side,
        `url("#studio-${side}") drop-shadow(0 0 ${prefs.glow/18}px ${prefs.accent})`)
    }
  }
  update()
  return {
    apply(sets, options) {
      if (prefs.enabled) {
        sets[options.side] = custom
        if (options.mode === 'computer') sets.w = sets.b = custom
      }
      return sets
    },
    disable() {
      prefs.enabled = false
      localStorage.setItem(key,JSON.stringify(prefs))
      const box = document.querySelector('#useDesign')
      if (box) box.checked = false
    },
    menu(anchor, draw) {
      const panel = document.createElement('details')
      panel.className = 'founderStudio'
      panel.innerHTML = `<summary>♛ Titkos Alapító menü</summary>
        <label>Lebegő korona<input type="checkbox" name="crown"></label>
        <strong>Saját bábukészlet</strong>
        <div class="studioPreview">${['w','b'].map(color=>['n','k','q'].map(type=>
          `<div style="filter:var(--studio-${color})">${sprite({type,color})}</div>`).join('')).join('')}</div>
        <label>Világos bábuk<input type="color" name="light"></label>
        <label>Sötét bábuk<input type="color" name="dark"></label>
        <label>Díszítés<input type="color" name="accent"></label>
        <label>Ragyogás<input type="range" min="0" max="100" name="glow"></label>
        <label>Saját készlet használata<input id="useDesign" type="checkbox" name="enabled"></label>
        <small>A beállítások ezen az eszközön automatikusan mentődnek.</small>
        <button type="button" class="secondary">Alapszínek visszaállítása</button>`
      anchor.after(panel)
      function sync() {
        for (const input of panel.querySelectorAll('input'))
          input[input.type === 'checkbox' ? 'checked' : 'value'] = prefs[input.name]
      }
      function save() {
        sync()
        update()
        localStorage.setItem(key, JSON.stringify(prefs))
        draw()
      }
      sync()
      panel.oninput = ({target:t}) => {
        prefs[t.name] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? t.valueAsNumber : t.value
        if (t.type !== 'checkbox') prefs.enabled = true
        save()
      }
      panel.querySelector('button').onclick = () => {
        Object.assign(prefs, initial, {crown:prefs.crown, enabled:prefs.enabled})
        save()
      }
    },
  }
}
