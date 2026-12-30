import { vaultPanel } from './vault.js'
import { designPanel } from './designer.js'
import { tiers } from './shop.js'
import { dashboard } from './admin.js'
import { catalog } from './catalog.js'
import { glow, seasonPanel } from './showcase.js'
import { monthLabel, seasonLabel, titles, auras, cups, seasonItems } from './seasons.js'
import { clubCall, currentAccount } from './account.js'
import { copyBases, copiedSet, frames, giftableSets } from './piece-sets.js'

const colors = ['#ffc659', '#41e1d9', '#c398ff', '#ff846e', '#78efaa', '#b5ccff']
export function decorate(picture) {
  picture.classList.toggle('founderFrame', !!currentAccount()?.player.arena)
  glow(picture)
  const color = colors[currentAccount()?.frame]
  picture.style.boxShadow = color ? '0 0 0 3px ' + color + ',0 0 15px ' + color + '99' : ''
}
function action(button, status, fn) {
  button.onclick = async () => {
    button.disabled = true
    status.textContent = ''
    try {
      await fn()
    } catch (e) {
      status.textContent =
        e.status === 409
          ? 'Ezt már megkaptad vagy kiosztottad.'
          : e.status === 401
            ? 'Jelentkezz be újra.'
            : 'Nem sikerült. Próbáld újra.'
    } finally {
      button.disabled = false
    }
  }
}
export function clubPanels(modal, back) {
  const account = currentAccount()
  function rewards() {
    const bar = document.createElement('div')
    bar.className = 'clubBar'
    document.getElementById('rewardHub').prepend(bar)
    seasonPanel(bar)
    bar.innerHTML = '<button class="primary">Napi szerencsekerék</button>'
    bar.firstChild.onclick = () => (account ? wheel() : document.getElementById('account').click())
    if (!account) bar.firstChild.textContent += ' · Belépés'
    if (account?.player.arena) {
      const btn = document.createElement('button')
      btn.className = 'secondary'
      btn.textContent = 'Admin'
      btn.onclick = () => document.getElementById('admin').click()
      bar.append(btn)
    }
  }
  return { rewards, admin }
  function panel(title, body) {
    modal(
      title,
      '<section class="club">' +
        body +
        '<output role="status"></output><button class="secondary" data-back>Vissza a jutalmakhoz</button></section>',
    )
    const root = document.querySelector('.club')
    root.querySelector('[data-back]').onclick = back
    return (sel) => root.querySelector(sel)
  }
  async function wheel() {
    const find = panel(
      'Napi szerencsekerék',
      `<div class="wheelClip"><div class="prizeWheel" aria-hidden="true"></div></div>
 <button class="primary" disabled>Pörgetés ingyen</button>
 <small>Naponta egyszer, budapesti éjféltől. Először a hiányzó kereteket kapod meg.</small>
 <small>A keretet a fehér huszárnál állíthatod be.</small><small id="giftId"></small>`,
    )
    const disk = find('.prizeWheel'),
      spin = find('button'),
      status = find('output')
    disk.style.background =
      'conic-gradient(from -30deg,' +
      colors.map((c, i) => c + ' ' + i * 60 + 'deg ' + (i + 1) * 60 + 'deg').join(',') +
      ')'
    frames.forEach((name, i) => {
      const b = document.createElement('b')
      b.style.transform = 'rotate(' + i * 60 + 'deg) translateY(-76px)'
      b.textContent = name
      disk.append(b)
    })
    function show(data) {
      account.frame = data.frame
      account.player.owned = data.owned
      decorate(document.querySelector('#player .portrait'))
      account.rewards = { ...account.rewards, frames: data.frames }
      spin.disabled = !data.ready
      if (!data.ready) spin.textContent = 'Ma már pörgettél'
      find('#giftId').textContent = 'Ajándékazonosítód · ' + account.id.slice(0, 10)
    }
    spin.onclick = async () => {
      spin.disabled = true
      try {
        const data = await clubCall('spin')
        const turn = 'rotate(' + (1440 - data.prize * 60) + 'deg)'
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
          await disk.animate([{ transform: 'rotate(0deg)' }, { transform: turn }], {
            duration: 2150,
            easing: 'cubic-bezier(.15,.55,.18,1)',
          }).finished
        disk.style.transform = turn
        show(data)
        status.textContent = 'Nyereményed · ' + frames[data.prize] + ' keret!'
      } catch {
        status.textContent = 'Nyisd meg újra a kereket a napi állapot ellenőrzéséhez.'
      }
    }
    try {
      show(await clubCall('club'))
    } catch {
      status.textContent = 'Nem sikerült betölteni a kereteket.'
    }
  }
  function admin() {
    const find = panel(
      'Adminisztráció',
      `<label>Név, teljes e-mail-cím vagy azonosító<input maxlength="254" type="search"></label>
 <button class="secondary" id="lookup">Keresés</button>
 <select aria-label="Címzett" disabled></select>
 <label>Ajándék<select id="gift"><optgroup label="Bábukészletek"></optgroup><optgroup label="Profilkeretek"></optgroup></select></label>
 <label id="coinField" hidden>Arénaérme mennyisége<input type="number" min="1" max="1000000" id="amount" value="100"></label>
 <button class="primary" id="give" disabled>Ajándék küldése</button>
 <button class="secondary" id="flags">Gyanús partik</button>`,
    )
    const status = find('output'),
      target = find('select'),
      gift = find('#gift'),
      give = find('#give'),
      input = find('input')
    giftableSets.forEach((s) => gift.children[0].append(new Option(s.name, s.id)))
    frames.forEach((name, i) => gift.children[1].append(new Option(name + ' · keret', i)))
    const month = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format().slice(0, 7)
    for (const [label, items] of [
      ['ChessShop', Object.entries(catalog).map(([id, item]) => ({ id, name: item.name }))],
      ['Címek', titles],
      ['Animált keretek', auras],
      [monthLabel(month) + ' · Havi jutalmak', seasonItems(month)],
      ['Trófeák', cups],
    ]) {
      const group = document.createElement('optgroup')
      group.label = label
      items.forEach((item) => group.append(new Option(item.name, item.id)))
      gift.append(group)
    }
    gift.insertBefore(new Option('Arénaérmék', 'coins'), gift.firstChild)
    gift.insertBefore(new Option('Kincsesládák', 'chests'), gift.firstChild)
    gift.onchange = () => {
      find('#coinField').hidden = !['coins', 'chests'].includes(gift.value)
      find('#coinField').firstChild.textContent =
        gift.value === 'chests' ? 'Ládák száma' : 'Arénaérme mennyisége'
    }
    gift.value = 'coins'
    gift.onchange()
    const reward = () => ({
      item: /^[0-9]+$/.test(gift.value) ? Number(gift.value) : gift.value,
      amount: Number(find('#amount').value),
    })
    dashboard(find, reward)
    royalPanel(find(".overview"))
    personalPanel(target)
    vaultPanel(find('.overview'),target)
    designPanel(
      find('.overview'),
      tiers.map((t) => t[1]),
    )
    give.after(status)
    input.oninput = () => {
      give.disabled = target.disabled = true
      target.replaceChildren()
      target.dispatchEvent(new Event("change"))
    }
    action(find('#lookup'), status, async () => {
      input.oninput()
      const q = input.value.trim()
      if (!q) {
        status.textContent = 'Írj be nevet vagy azonosítót.'
        return
      }
      const { results } = await clubCall('players', { q })
      if (q !== input.value.trim()) return
      if (!results.length) {
        status.textContent = 'Nincs ilyen játékos.'
        return
      }
      results.forEach((r) => target.add(new Option((r.name || 'Játékos') + ' · ' + r.id.slice(0, 10), r.id)))
      target.disabled = give.disabled = false
      target.dispatchEvent(new Event("change"))
    })
    action(give, status, async () => {
      const id = target.value
      if (
        !id ||
        !confirm(
          target.selectedOptions[0].text +
            ' részére elküldöd ezt az ajándékot? ' +
            gift.selectedOptions[0].text +
            (['coins', 'chests'].includes(gift.value) ? ' · ' + reward().amount : ''),
        )
      )
        return
      await clubCall('gift', { id, ...reward() })
      status.textContent = 'Ajándék elküldve. A játékos frissítés után látja.'
    })
    action(find('#flags'), status, async () => {
      const { items } = await clubCall('reviews')
      if (!status.isConnected) return
      const view = panel(
        'Gyanús partik',
        '<small>Gyorsjátékok és versenyek szokatlanul egyenletes lépésidőkkel. A jelzés önmagában nem bizonyít csalást.</small><div></div>',
      )
      const list = view('div')
      if (!items.length) list.textContent = 'Nincs új jelzés.'
      for (const item of items) {
        const card = document.createElement('details')
        card.innerHTML = '<summary></summary><p></p><p></p><button class="secondary">Ellenőrizve</button>'
        card.firstChild.textContent =
          item.names.join(' – ') +
          ' · ' +
          (item.side ? 'Sötét' : 'Világos') +
          (item.registered ? '' : ' (vendég)')
        card.children[1].textContent =
          new Date(item.at).toLocaleString('hu') +
          ' · A 8. lépés után ' +
          item.count +
          ' lépésből ' +
          item.close +
          ' időtartama ' +
          item.median +
          ' ± 180 ms.'
        card.children[2].textContent = item.moves
        action(card.lastChild, view('output'), async () => {
          await clubCall('dismiss', { id: item.id })
          card.remove()
        })
        list.append(card)
      }
    })
  }
}

function personalPanel(target) {
  const box = document.createElement('div')
  box.className = 'overview'
  target.after(box)
  box.innerHTML = `
    <details><summary>Tárgymásolás</summary>
      <label>Eredeti bábukészlet<select id="copyBase"></select></label>
      <label>Színváltozat<input type="range" min="1" max="359" value="140"></label>
      <img alt="A másolat előnézete" style="width:100%;height:auto">
      <strong></strong><p>A másolat külön készlet, saját sorszám nélkül.</p>
      <button class="primary" id="copySet">Másolat küldése</button><output role="status"></output>
    </details>
    <details><summary>Az Alapító személyes kihívása</summary>
      <p></p><button class="secondary" id="readPersonal">Állapot frissítése</button>
      <button class="secondary" hidden id="cancelPersonal">Kihívás visszavonása</button>
      <label>Feladat<select id="metric"><option value="games">Partik befejezése</option><option value="wins">Győzelmek</option></select></label>
      <label>Játszmák száma<input type="number" required min="1" max="10000" value="15"></label>
      <label>Jutalom Arénaérmében<input type="number" required min="1" max="1000000" value="5000"></label>
      <label>Napok száma (0 = időkorlát nélkül)<input type="number" required min="0" max="365" value="3"></label>
      <button class="primary" id="sendPersonal">Kihívás indítása</button><output role="status"></output>
    </details>`
  const find = s => box.querySelector(s)
  const base = find('#copyBase'), slider = find('[type=range]'), preview = find('img')
  copyBases.forEach(s => base.add(new Option(s.name, s.id)))
  const variant = () => copiedSet('cp' + slider.value + '-' + base.value)
  base.onchange = slider.oninput = () => {
    const s = variant()
    preview.src = 'assets/' + (s.model === 'wood' ? 'pieces' : 'sets/' + s.model) + '.webp'
    preview.style.filter = 'hue-rotate(' + s.hue + 'deg)'
    find('strong').textContent = s.name
  }
  base.onchange()
  const recipient = () => target.selectedOptions[0]?.text
  const output = find('details:last-child output'), info = find('details:last-child p')
  const cancel = find('#cancelPersonal'), send = find('#sendPersonal')
  let challenge, revision = 0
  async function refresh() {
    const id = target.value, request = ++revision
    cancel.hidden = true
    send.disabled = true
    challenge = null
    info.textContent = id ? 'Betöltés…' : 'Keress rá egy játékosra fent.'
    if (!id) return
    try {
      const { personal: p } = await clubCall('admin', { op: 'personalStatus', id })
      if (request !== revision) return
      const expired = p?.until && p.until <= Date.now()
      challenge = p && !p.done && !expired ? p.id : null
      cancel.hidden = !challenge
      send.disabled = !!challenge
      info.textContent = p ? (p.done ? 'Teljesítve' : expired ? 'Lejárt' : 'Aktív') +
        ' · ' + p.count + '/' + p.goal + (p.metric === 'wins' ? ' győzelem' : ' parti') +
        ' · ' + p.amount + ' Arénaérme' + (p.until ? ' · ' + new Date(p.until).toLocaleString('hu') : '') : 'Nincs aktív kihívás.'
    } catch {
      if (request === revision) info.textContent = 'Nem sikerült betölteni. Frissítsd az állapotot.'
    }
  }
  target.addEventListener('change', () => {
    box.querySelectorAll('output').forEach(el => el.textContent = '')
    refresh()
  })
  find('#readPersonal').onclick = refresh
  refresh()
  action(find('#copySet'), find('output'), async () => {
    const id = target.value, set = variant()
    if (!id) return find('output').textContent = 'Válassz játékost a keresőben.'
    if (!confirm(recipient() + ' · ' + set.name + ' másolatát elküldöd?')) return
    await clubCall('admin', { op: 'copySet', id, item: set.id })
    const account = currentAccount()
    if (account?.id === id) for (const data of [account.player, account.rewards]) {
      if (data && !(data.owned ??= []).includes(set.id)) data.owned.push(set.id)
    }
    if (id === target.value) find('output').textContent = 'Elküldve · ' + set.name
  })
  for (const button of [send, cancel]) button.onclick = async () => {
    const id = target.value, stop = button === cancel
    const inputs = [...box.querySelectorAll('[type=number]')]
    if (!id || (!stop && !inputs.every(input => input.reportValidity()))) return
    const [goal, amount, days] = inputs.map(el => el.valueAsNumber)
    const metric = find('#metric').value
    if (!confirm(recipient() + ' · ' + (stop ? 'Visszavonod a kihívást?' :
      goal + (metric === 'wins' ? ' győzelem' : ' parti') + ' · ' + amount + ' Arénaérme. Indítod?'))) return
    button.disabled = true
    try {
      const result = await clubCall('admin', stop ? { op: 'cancelPersonal', id, challenge } :
        { op: 'personal', id, metric, goal, amount, days })
      if (target.value === id) output.textContent = result.label
    } catch {
      if (target.value === id) output.textContent = 'Nem sikerült módosítani a kihívást.'
    } finally {
      cancel.disabled = false
      await refresh()
    }
  }
}

function royalPanel(root) {
  const account = currentAccount()
  const data = account.rewards
  const prefs = data.royal || {}
  const box = document.createElement('details')
  box.innerHTML = `<summary>♛ Királyi jutalmak</summary>
    <p>Királyi örökség · ${data.legacy?.[0] || ''} · 1/1</p>
    <small>A havi készletedet, a Prizmát és a 25 győzelmenként fejlődő Főnixet a profilod bábukészleteinél találod.</small>
    <label>Alapítói címer<select><option>♛</option><option>♞</option><option>♜</option><option>♚</option></select></label>
    <label>Szín<input type="color"></label>
    <label class="switch">Győzelmi nyom<input type="checkbox"></label>
    <label class="switch">Napfogyatkozás mattnál<input type="checkbox"></label>
    <button class="secondary">Mentés</button><output></output>
    <h3>Jokerkártya</h3><small>Hetente egy feladat ládajutalmát duplázhatod meg a teljesítés előtt.</small>
    <button class="secondary">15 parti · 2 láda</button>
    <button class="secondary">10 győzelem · 2 láda</button><output></output>`
  root.append(box)
  const [color, trail, eclipse] = box.querySelectorAll('input')
  const crest = box.querySelector('select')
  const [save, games, wins] = box.querySelectorAll('button')
  const [status, message] = box.querySelectorAll('output')
  color.value = prefs.color || '#ffdc82'
  crest.value = prefs.crest || '♛'
  trail.checked = prefs.trail !== false
  eclipse.checked = prefs.eclipse !== false
  function preview() {
    crest.style.color = color.value
    crest.style.fontSize = '24px'
  }
  color.oninput = preview
  preview()
  action(save,status,async () => {
    const result = await clubCall('admin',{op:'royal',color:color.value,crest:crest.value,trail:trail.checked,eclipse:eclipse.checked})
    account.rewards.royal = result.royal
    document.dispatchEvent(new Event('arena:refresh'))
    status.textContent = 'Elmentve'
  })
  function update(w = {}) {
    games.disabled = !!w.joker || w.games >= 15
    wins.disabled = !!w.joker || w.wins >= 10
    message.textContent = w.joker ? 'Heti választás · ' + (w.joker === 'games' ? '15 parti' : '10 győzelem') : ''
  }
  update(data.week)
  for (const button of [games,wins]) button.onclick = async () => {
    if (!confirm('Erre használod a heti Jokerkártyát? ' + button.textContent)) return
    games.disabled = wins.disabled = true
    try {
      const result = await clubCall('admin',{op:'royal',joker:button === games ? 'games' : 'wins'})
      account.rewards.week = result.week
      update(result.week)
    } catch { message.textContent = 'Nem sikerült. Ellenőrizd a heti feladatokat.' }
  }
}
