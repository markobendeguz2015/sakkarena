import { dashboard } from './admin.js'
import { catalog } from './catalog.js'
import { glow, seasonPanel } from './showcase.js'
import { seasonLabel, titles, auras, cups, seasonItems } from './seasons.js'
import { clubCall, currentAccount } from './account.js'
import { frames, giftableSets } from './piece-sets.js'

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
      btn.onclick = admin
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
 <label>Profilkereted<select disabled></select></label><small></small>`,
    )
    const disk = find('.prizeWheel'),
      spin = find('button'),
      select = find('select'),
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
      select.replaceChildren(
        new Option('Keret nélkül', -1),
        ...data.frames.map((i) => new Option(frames[i], i)),
      )
      select.value = data.frame
      select.disabled = false
      spin.disabled = !data.ready
      if (!data.ready) spin.textContent = 'Ma már pörgettél'
      find('label + small').textContent = 'Ajándékazonosítód · ' + account.id.slice(0, 10)
    }
    select.onchange = async () => {
      select.disabled = true
      try {
        const frame = Number(select.value)
        await clubCall('frame', { frame })
        account.frame = frame
        decorate(document.querySelector('#player .portrait'))
        status.textContent = 'Keret mentve.'
      } catch {
        select.value = account.frame
        status.textContent = 'Nem sikerült menteni.'
      }
      select.disabled = false
    }
    spin.onclick = async () => {
      spin.disabled = select.disabled = true
      try {
        const data = await clubCall('spin')
        const turn = 'rotate(' + (1440 - data.frame * 60) + 'deg)'
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
          await disk.animate([{ transform: 'rotate(0deg)' }, { transform: turn }], {
            duration: 2150,
            easing: 'cubic-bezier(.15,.55,.18,1)',
          }).finished
        disk.style.transform = turn
        show(data)
        status.textContent = 'Nyereményed · ' + frames[data.frame] + ' keret!'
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
      ['Arénabolt', Object.entries(catalog).map(([id, item]) => ({ id, name: item.name }))],
      ['Címek', titles],
      ['Animált keretek', auras],
      [seasonLabel, seasonItems(month)],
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
    give.after(status)
    input.oninput = () => {
      give.disabled = target.disabled = true
      target.replaceChildren()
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
      results.forEach((r) =>
        target.add(new Option((r.name || 'Játékos') + ' · ' + r.id.slice(0, 10), r.id)),
      )
      target.disabled = give.disabled = false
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
