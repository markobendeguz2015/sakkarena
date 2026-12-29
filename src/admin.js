import { livePanel } from './owner-tools.js'
import { studio } from './studio.js'
import { clubCall } from './account.js'
import { catalog } from './catalog.js'

const api = (op, fields = {}) => clubCall('admin', { op, ...fields })
const time = (value) => new Date(value).toLocaleString('hu-HU')
const line = (root, text) => {
  const row = document.createElement('p')
  row.textContent = text
  root.append(row)
  return row
}
const duration = '<input type="number" min="1" max="8760" value="24">'
export function dashboard(find, reward) {
  const target = find('select'),
    gift = find('#gift')
  const extra = document.createElement('div')
  extra.id = 'management'
  find('#flags').after(extra)
  const top = document.createElement('div')
  top.className = 'overview'
  top.innerHTML =
    '<div class="numbers"></div><details><summary>Statisztika és élő partik</summary><div id="metrics"></div><button class="secondary" id="watchLive">Engedélyezett közvetítések</button></details>'
  find('label').before(top)
  top.querySelector('.numbers').insertAdjacentHTML('afterend','<button class="primary" id="godMode">♛ Isten mód</button>')
  livePanel(top)
  extra.innerHTML = `
 <details><summary>Moderáció</summary>
 <small>A fent kiválasztott játékos fiókját módosítod.</small>
 <button id="inspect" class="secondary">Profilkép és tiltás ellenőrzése</button><div id="inspection"></div>
 <select id="mode" aria-label="Művelet"><option value="warn">Figyelmeztetés</option><option value="avatar">Profilkép eltávolítása</option><option value="ban">Ideiglenes kitiltás</option><option value="permanent">Végleges kitiltás</option><option value="lift">Tiltás feloldása</option></select>
 <label id="banDuration" hidden>Időtartam órában${duration}</label>
 <label>Indok<textarea maxlength="240" id="reason"></textarea></label>
 <button id="moderate" class="secondary">Művelet jóváhagyása</button>
 <button id="reports" class="secondary">Nyitott bejelentések</button><div id="reportList"></div></details>
 <details><summary>Ajándékkódok</summary><small>A fent kiválasztott ajándékot kapja minden beváltó, fiókonként egyszer.</small>
 <label>Érvényesség órában${duration.replace('<input', '<input id="expires"')}</label>
 <label>Beváltások száma<input type="number" min="1" max="100000" value="1" id="limit"></label>
 <button id="generate" class="primary">Kód létrehozása</button><output id="generated"></output>
 <button id="codes" class="secondary">Kódok listája</button><div id="codeList"></div></details>
 <details><summary>Ajándékozási előzmények</summary><button class="secondary" id="history">Előzmények betöltése</button><div id="historyList"></div></details>
 <details><summary>Új jutalom</summary><label>Vitrinjelvény neve<input id="badgeName" maxlength="32"></label><button class="secondary" id="badge">Jelvény létrehozása</button></details>
 <details><summary>Közlemény</summary><textarea aria-label="Közlemény" maxlength="360" id="message"></textarea>
 <button class="primary" id="publish">Közzététel mindenkinek</button><button class="secondary" id="clearMessage">Visszavonás</button></details>
 <details><summary>Érmeesemény és bolti akció</summary><div id="campaigns"></div>
 <label>Új esemény hossza órában${duration.replace('<input', '<input id="hours"')}</label>
 <button class="primary" id="double">Dupla érme indítása</button><button class="secondary" id="stopDouble">Duplázás leállítása</button>
 <label>Akciós termék<select id="product"><option value="all">Minden termék</option></select></label>
 <label>Kedvezmény százalékban<input type="number" id="discount" min="1" max="95" value="25"></label>
 <button class="primary" id="sale">Akció indítása</button><button class="secondary" id="stopSale">Akció leállítása</button></details>
 <details><summary>Saját verseny</summary><div id="eventStatus"></div>
 <label>Verseny neve<input id="eventName" maxlength="40"></label>
 <label>Létszám<select id="eventSize"><option>4</option><option>8</option><option>16</option></select></label>
 <small>A fenti ajándék a bajnoké. Ha már megvan neki, 100 érmét kap. A verseny a létszám betelésekor indul.</small>
 <button class="primary" id="schedule">Nevezés megnyitása</button><button class="secondary" id="cancelCup">Nyitott nevezés törlése</button></details>
 <details><summary>Karbantartás</summary><small>Aktív állapotban csak a tulajdonos léphet be. Az online kapcsolatok megszakadnak.</small><button class="secondary" id="maintenance" disabled></button></details>`
  const group = document.createElement('optgroup')
  group.label = 'Saját jelvények'
  gift.append(group)
  let state
  const selected = () => target.selectedOptions[0]?.text
  function bind(selector, fn) {
    const button = typeof selector === 'string' ? find(selector) : selector
    button.onclick = async () => {
      button.disabled = true
      let output = button.nextElementSibling
      if (!output?.matches('.response')) {
        output = document.createElement('output')
        output.className = 'response'
        output.role = 'status'
        button.after(output)
      }
      output.textContent = ''
      try {
        output.textContent = (await fn()) || ''
      } catch (e) {
        output.textContent =
          e.status === 409
            ? 'Már létezik vagy időközben megváltozott.'
            : e.status === 403
              ? 'Nincs jogosultságod.'
              : 'Ellenőrizd a mezőket, és próbáld újra.'
      } finally {
        button.disabled = false
      }
    }
  }
  for (const [id, p] of Object.entries(catalog)) find('#product').add(new Option(p.name, id))
  const updateStudio = studio({
    extra,
    find,
    bind,
    control,
    line,
    time,
    api,
    reward,
    target,
    selected,
    reload,
  })
  async function reload() {
    const d = await api('dashboard')
    if (!extra.isConnected) return
    state = d
    updateStudio(d)
    find('.numbers').innerHTML =
      `<span><b>${d.players}</b>Fiók</span><span><b>${d.online}</b>Online</span><span><b>${d.daily.find((r) => r.date === d.today)?.games || 0}</b>Mai parti</span>`
    const stats = find('#metrics')
    stats.replaceChildren()
    line(
      stats,
      'Aktív fiókok és vendégböngészők az elmúlt 45 másodpercben. A szerver gyors- és versenypartikat számol a frissítéstől.',
    )
    for (const r of d.daily) line(stats, r.date + ' · ' + r.games + ' parti')
    line(stats, 'Bolti eladások')
    for (const r of d.sales) line(stats, catalog[r.item].name + ' · ' + r.total + ' db')
    if (!d.sales.length) line(stats, 'Még nincs vásárlás.')
    group.replaceChildren(...d.badges.map((b) => new Option(b.name, b.id)))
    if (!find('#message').matches(':focus')) find('#message').value = d.notice?.text || ''
    find('#maintenance').disabled = false
    find('#maintenance').textContent = d.maintenance ? 'Karbantartás befejezése' : 'Karbantartás indítása'
    find('#campaigns').textContent =
      (d.doubleUntil > Date.now() ? 'Dupla érme eddig · ' + time(d.doubleUntil) : 'Nincs duplázás') +
      ' · ' +
      (d.sale
        ? (catalog[d.sale.item]?.name || 'Minden termék') +
          ' −' +
          d.sale.percent +
          '% · ' +
          time(d.sale.until)
        : 'Nincs akció')
    find('#eventStatus').textContent = d.cup
      ? d.cup.name + ' · ' + d.cup.size + ' fő · ' + d.cup.prize.label
      : 'Nincs nyitott nevezés.'
  }
  reload().catch(() => {
    top.firstChild.textContent = 'Az összesítés nem érhető el.'
  })
  find('#watchLive').onclick = () => {
    document.getElementById('playersOnline').click()
    const live = document.getElementById('liveSection')
    if (live) {
      const note = document.createElement('p')
      note.className = 'note'
      note.textContent =
        'Csak a mindkét fél által engedélyezett közvetítések láthatók. Ha nincs ilyen parti, a lista üres.'
      live.before(note)
      note.scrollIntoView({ block: 'start' })
    }
  }
  const mode = find('#mode')
  mode.onchange = () => (find('#banDuration').hidden = mode.value !== 'ban')
  target.addEventListener('change', () => find('#inspection').replaceChildren())
  find('input').addEventListener('input', () => find('#inspection').replaceChildren())
  bind('#inspect', async () => {
    if (!target.value) return 'Válassz játékost a keresőben.'
    const id = target.value,
      d = await api('inspect', { id })
    if (id !== target.value) return
    const el = find('#inspection')
    el.replaceChildren()
    if (d.avatar.startsWith('data:image/jpeg;base64,')) {
      const img = new Image(96, 96)
      img.src = d.avatar
      img.alt = 'Játékos profilképe'
      el.append(img)
    } else line(el, 'Alapértelmezett figura')
    line(
      el,
      d.ban
        ? (d.ban.until === Number.MAX_SAFE_INTEGER ? 'Végleges tiltás' : time(d.ban.until)) +
            ' · ' +
            d.ban.reason
        : 'Nincs tiltás.',
    )
  })
  bind('#moderate', async () => {
    if (!target.value) return 'Válassz játékost a keresőben.'
    if (!confirm(selected() + ' · ' + mode.selectedOptions[0].text + '?')) return
    await api('moderate', {
      id: target.value,
      mode: mode.value,
      reason: find('#reason').value,
      hours: Number(find('#banDuration input').value),
    })
    find('#inspection').replaceChildren()
    return 'Művelet végrehajtva.'
  })
  function control(root, label, fn) {
    const b = document.createElement('button')
    b.textContent = label
    b.className = 'secondary'
    root.append(b)
    bind(b, fn)
  }
  for (const [op, list] of [
    ['reports', 'reportList'],
    ['codes', 'codeList'],
    ['history', 'historyList'],
  ]) {
    async function load(offset = 0) {
      const { rows } = await api(op, { offset })
      const root = find('#' + list)
      if (!offset) root.replaceChildren()
      for (const r of rows) {
        if (op === 'history')
          line(root, time(r.at) + ' · ' + r.label + ' · ' + r.player.slice(0, 10) + ' · ' + r.detail)
        if (op === 'reports') {
          const card = document.createElement('div')
          root.append(card)
          line(
            card,
            time(r.at) + ' · Bejelentő ' + r.player.slice(0, 10) + ' · ' + r.subject + ' — ' + r.reason,
          )
          control(card, 'Lezárás', async () => {
            await api('resolve', { report: r.id })
            card.remove()
          })
        }
        if (op === 'codes') {
          line(root, r.code + ' · ' + r.label + ' · ' + time(r.expires) + ' · ' + r.remaining + ' maradt')
          if (r.remaining && r.expires > Date.now())
            control(root, 'Érvénytelenítés', async () => {
              if (confirm('Érvényteleníted ezt a kódot?')) {
                await api('revoke', { code: r.code })
                await load()
              }
            })
        }
      }
      if (op === 'history' && rows.length === 50)
        control(root, 'Korábbiak', async () => {
          root.lastChild.previousSibling.remove()
          await load(offset + 50)
        })
      if (!rows.length) return 'Nincs több tétel.'
    }
    bind('#' + op, () => load())
  }
  const prize = () =>
    gift.selectedOptions[0].text + (['coins', 'chests'].includes(gift.value) ? ' · ' + reward().amount : '')
  bind('#generate', async () => {
    if (!confirm('Ajándékkód készítése · ' + prize() + '?')) return
    const d = await api('generate', {
      ...reward(),
      hours: Number(find('#expires').value),
      limit: Number(find('#limit').value),
    })
    find('#generated').textContent = d.code
  })
  for (const [button, op, body] of [
    ['badge', 'badge', () => ({ name: find('#badgeName').value })],
    ['publish', 'notice', () => ({ text: find('#message').value.trim() })],
    ['clearMessage', 'notice', () => ({ text: '' })],
    ['double', 'double', () => ({ hours: Number(find('#hours').value) || -1 })],
    ['stopDouble', 'double', () => ({ hours: 0 })],
    [
      'sale',
      'sale',
      () => ({
        item: find('#product').value,
        percent: Number(find('#discount').value),
        hours: Number(find('#hours').value) || -1,
      }),
    ],
    ['stopSale', 'sale', () => ({ hours: 0 })],
    [
      'schedule',
      'cup',
      () => ({ ...reward(), size: Number(find('#eventSize').value), name: find('#eventName').value }),
    ],
    ['cancelCup', 'cancelCup', () => ({})],
    ['maintenance', 'maintenance', () => ({ on: !state.maintenance })],
  ])
    bind('#' + button, async () => {
      if (button === 'publish' && !find('#message').value.trim()) return 'Írd be a közleményt.'
      if (!confirm(find('#' + button).textContent + (op === 'cup' ? ' · ' + prize() : '') + '?')) return
      await api(op, body())
      await reload()
      return 'Mentve.'
    })
}
