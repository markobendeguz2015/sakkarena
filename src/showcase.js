import { currentAccount, clubCall } from './account.js'
import { seasonLabel, titles, auras, secrets, seasonItems, archive } from './seasons.js'
import { trophies } from './progress.js'
import { gifts } from './piece-sets.js'

const titleOptions = (data) => [...titles, ...archive(data.owned, 'title')]
export function titleName() {
  const data = currentAccount()?.rewards
  return data ? titleOptions(data).find((t) => t.id === data.title)?.name : ''
}
export function glow(picture, aura = currentAccount()?.rewards?.aura) {
  const item = auras.find((a) => a.id === aura)
  picture.classList.toggle('glowing', !!item)
  if (item) picture.style.setProperty('--aura', item.color)
}
export async function refreshRewards() {
  const account = currentAccount()
  if (!account) return
  const data = await clubCall('club')
  account.rewards = data
  account.player.owned = data.owned
  return data
}
export function showcase(player, icon, second) {
  const data = second ? null : currentAccount()?.rewards
  const medals = trophies(player).filter((t) => t.earned)
  if (data) medals.push(...archive(data.owned, 'medal').map((t) => ({ ...t, icon: 'crown' })))
  if (data?.badges)
    for (const badge of data.badges) {
      const text = document.createElement('span')
      text.textContent = badge.name
      medals.push({ icon: 'star', name: text.innerHTML })
    }
  const shelf = document.createElement('details')
  shelf.className = 'displayCase'
  shelf.innerHTML = `<summary>Trófeavitrin · ${medals.length}</summary><div class="prizes">${medals.map((m) => `<span>${icon(m.icon)}${m.name}</span>`).join('') || 'Az első győzelemért trófea jár.'}</div>`
  document.querySelector('#openSets').after(shelf)
  if (!data) return
  const preview = document.querySelector('#preview')
  glow(preview)
  const style = document.createElement('details')
  style.className = 'displayCase'
  style.innerHTML =
    '<summary>Cím és animált keret</summary><label>Játékoscím<select></select></label><label>Animált keret<select></select></label><small>A jutalmaknál láthatod a feltételeket.</small>'
  shelf.before(style)
  const [title, aura] = style.querySelectorAll('select')
  for (const [select, list, key] of [
    [title, titleOptions(data), 'title'],
    [aura, auras, 'aura'],
  ]) {
    select.add(new Option('Nincs', ''))
    for (const item of list) select.add(new Option(item.name, item.id, false, data[key] === item.id))
    for (const option of select.options)
      if (option.value && !data.owned.includes(option.value)) {
        option.disabled = true
        option.text += ' · zárolva'
      }
  }
  aura.onchange = () => glow(preview, aura.value)
  const form = document.querySelector('#profileEditor')
  const save = form.onsubmit
  form.onsubmit = async (e) => {
    e.preventDefault()
    const values = { title: title.value, aura: aura.value }
    if (values.title !== (data.title || '') || values.aura !== (data.aura || '')) {
      const button = form.querySelector('.primary')
      if (button.disabled) return
      button.disabled = true
      try {
        await clubCall('style', values)
        Object.assign(currentAccount().rewards, values)
      } catch {
        form.querySelector('.profileError').textContent = 'Nem sikerült menteni a címet és a keretet.'
        return
      } finally {
        button.disabled = false
      }
    }
    if (form.isConnected) save(e)
  }
}
export function seasonPanel(bar, monthlyOnly = false) {
  const panel = document.createElement('details')
  panel.className = 'displayCase season'
  if (monthlyOnly) {
    bar.append(panel)
    panel.open = true
  } else bar.after(panel)
  const account = currentAccount()
  if (!account) {
    panel.innerHTML = `<summary>${seasonLabel}</summary>Jelentkezz be a szezonjutalmakért.`
    return
  }
  function render(data) {
    const rows = (list) =>
      list
        .map((r) => {
          const done = data.owned.includes(r.id)
          const name = r.name || (done ? gifts.find((s) => s.id === r.id).name : '???')
          return `<div class="taskLine"><span><strong>${name}</strong><small>${r.hint}</small></span><b>${done ? '✓' : (data[r.key] || 0) + ' / ' + r.goal}</b></div>`
        })
        .join('')
    panel.innerHTML = `<summary>${seasonLabel} · ${data.monthly} havi győzelem</summary>
 <p>Két bejelentkezett játékos gyorspartija és versenypartija számít. A hónap budapesti idő szerint vált. A jutalmaid megmaradnak.</p>
 ${rows(seasonItems(data.month))}
 ${
   monthlyOnly
     ? ''
     : `<h3>Összesített kihívások</h3>${rows([...titles, ...auras, ...secrets])}
 <small>A címeket és kereteket a profilodon választhatod ki. A titkos bábuk a készleteid közé kerülnek.</small>`
 }`
  }
  if (account.rewards) render(account.rewards)
  refreshRewards()
    .then((data) => {
      if (panel.isConnected) render(data)
    })
    .catch(() => {
      panel.insertAdjacentHTML('beforeend', '<small>A szezon frissítése nem sikerült.</small>')
    })
}
