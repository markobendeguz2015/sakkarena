import { rankBadge } from './ranks.js'
const $ = (id) => document.getElementById(id)
const labels = { quick: 'Gyors játék', friends: 'Barátlista', leaders: 'Toplista', cup: 'Versenyek' }
const icons = { quick: 'shuffle', friends: 'users-round', leaders: 'list-ordered', cup: 'trophy' }

export function communityMenu(icon) {
  return `<div class="communityMenu">${Object.entries(labels)
    .map(
      ([id, label]) =>
        `<button data-section="${id}">${icon(icons[id])}<span>${label}</span>${id === 'friends' ? '<b id="pending" hidden></b>' : ''}</button>`,
    )
    .join('')}</div>`
}
function button(label, fn, style = 'challenge') {
  const b = document.createElement('button')
  b.textContent = label
  b.className = style
  b.onclick = fn
  return b
}
export function communityView({ send, icon, timeSelection, challenge, allowed }) {
  let details,
    section,
    queue,
    leaders,
    page = 0
  const contacts = () => details?.contacts || []
  function reset() {
    details = queue = leaders = section = null
  }
  function back() {
    if (queue) send({ type: 'unqueue' })
    queue = section = null
    if (!$('community')) return
    if ($('modalHeading').textContent === labels.friends) $('modalHeading').textContent = 'Online játék'
    $('community').hidden = true
    $('community').replaceChildren()
    $('publicPlayers').hidden = false
    $('modal').scrollTop = 0
  }
  function launch(size, event) {
    queue = { event, size, minutes: size ? 5 : Number($('community').querySelector('select').value) }
    send({ type: 'queue', ...queue })
    render()
  }
  function open(id) {
    if (!details) return
    section = id
    $('onlineNotice').textContent = ''
    $('publicPlayers').hidden = true
    $('community').hidden = false
    $('modal').scrollTop = 0
    if (id === 'leaders') requestPage(0)
    render()
  }
  function requestPage(n) {
    page = n
    send({ type: 'leaders', page })
  }
  function entry(name, caption) {
    const row = document.createElement('div')
    row.className = 'socialRow'
    row.innerHTML = '<div><strong></strong><small></small></div>'
    row.querySelector('strong').textContent = name
    row.querySelector('small').textContent = caption
    return row
  }
  function renderFriends(root) {
    if (!contacts().length)
      root.innerHTML =
        '<p class="arenaBlank">A játékosok listáján a + gombbal jelölhetsz be valakit. Itt láthatod majd a barátaidat és a beérkezett jelöléseket.</p>'
    const order = { incoming: 0, friends: 1, sent: 2 }
    for (const f of [...contacts()].sort(
      (a, b) => order[a.state] - order[b.state] || Number(b.online) - Number(a.online),
    )) {
      const friend = f.state === 'friends',
        incoming = f.state === 'incoming'
      const status = !friend
        ? incoming
          ? 'Barátnak jelölt'
          : 'Jelölés elküldve'
        : !f.online
          ? 'Nincs online'
          : f.busy
            ? 'Foglalt'
            : 'Online'
      const row = entry(f.name, status)
      row
        .querySelector('strong')
        .insertAdjacentHTML('beforeend', rankBadge(f.wins, f.founder, f.customRank))
      if (friend && f.online) row.classList.add('present')
      const act = (action) => send({ type: 'friend', action, ref: f.ref })
      if (incoming) row.append(button('Elfogadás', () => act('accept')))
      if (friend && f.target && !f.busy && allowed())
        row.append(button('Kihívás', () => challenge(f.target)))
      const remove = button(
        '×',
        () => {
          if (friend) {
            const confirm = button('Törlés', () => act('remove'), 'challenge removeFriend')
            row.replaceChildren(row.firstChild, confirm, button('Mégse', render, 'subtle'))
          } else act('remove')
        },
        'subtle',
      )
      remove.ariaLabel = remove.title = friend ? 'Barát törlése' : incoming ? 'Elutasítás' : 'Visszavonás'
      row.append(remove)
      root.append(row)
    }
  }
  function renderLeaders(root) {
    if (!leaders) {
      root.textContent = 'Ranglista betöltése…'
      return
    }
    const { mine, total, rows, pages } = leaders
    root.innerHTML = `<div class="myStanding"><span>${icon('crown')} SakkArena · ${total} játékos</span><strong>${mine ? mine.position + '. hely · ' + mine.points + ' pont' : '350 kezdőpont'}</strong></div>`
    if (!total)
      root.innerHTML +=
        '<p class="arenaBlank">Még nincs rangsorolt játszma. Az első értékelt parti után itt jelennek meg a játékosok.</p>'
    rows.forEach((p, i) => {
      const row = entry(p.name + (p.me ? ' · Te' : ''), p.games + ' parti · ' + p.wins + ' győzelem')
      row.classList.toggle('selfRank', !!p.me)
      const place = document.createElement('b'),
        score = document.createElement('strong')
      place.textContent = page * 25 + i + 1 + '.'
      score.textContent = p.points
      row.prepend(place)
      row.append(score)
      root.append(row)
    })
    if (pages > 1) {
      const nav = document.createElement('div')
      nav.className = 'rankNav'
      if (page > 0) nav.append(button('Előző', () => requestPage(page - 1), 'subtle'))
      nav.append(page + 1 + ' / ' + pages)
      if (page + 1 < pages) nav.append(button('Tovább', () => requestPage(page + 1), 'subtle'))
      root.append(nav)
    }
    const note = document.createElement('p')
    note.className = 'note'
    note.textContent =
      'Csak a SakkArena játékosai. Két bejelentkezett játékos gyors vagy versenypartija számít, ha már mindketten léptek. A sorrendet az online Élő-pont, azonos pontszámnál a győzelmek száma adja.'
    root.append(note)
  }
  function render() {
    const root = $('community')
    if (!root || !section || !details) return
    const saved = root.querySelector('select')?.value
    if (section === 'friends') {
      $('modalHeading').textContent = labels.friends
      root.innerHTML = '<div id="communityBody"></div>'
      return renderFriends($('communityBody'))
    }
    root.innerHTML = `<div class="sectionHead">${section === 'quick' ? '<button id="backList" aria-label="Vissza a listához">' + icon('chevron-left') + '</button>' : ''}<h3>${labels[section]}</h3></div><div id="communityBody"></div>`
    if ($('backList')) $('backList').onclick = back
    const body = $('communityBody')
    if (section === 'leaders') return renderLeaders(body)
    const cup = section === 'cup'
    const sizes = [4, 8, 16]
    if (queue) {
      const { minutes, size } = queue
      const count = queue.event ? details.event?.count || 1 : details.sizes[sizes.indexOf(size)] || 1
      body.innerHTML = `<div class="matchSearch">${icon(cup ? 'trophy' : 'shuffle')}<strong>${cup ? 'Nevezés · ' + count + ' / ' + size : 'Ellenfél keresése…'}</strong>
      <span>${minutes} perc / játékos</span><p class="note">${cup ? 'A sorsolás után a verseny automatikusan indul.' : 'Hasonló pontszámú ellenfelet keresünk. Várakozás közben tágul a keresési tartomány.'}</p></div>
      <button id="stopQueue" class="secondary">${cup ? 'Nevezés visszavonása' : 'Keresés leállítása'}</button>`
      $('stopQueue').onclick = back
      return
    }
    const disabled = allowed() ? '' : 'disabled'
    const info = details.registered
      ? 'Online Élő · ' + details.points
      : 'Vendégként a parti nem számít bele az ArénaListába.'
    const note = `<p class="note">${allowed() ? info : 'A játékhoz engedélyezd a kihívásokat a listán.'} A szerver ellenőrzi a lépéseket. Két bejelentkezett játékos értékelt partiján a játékosnevek és az eredmények felkerülnek az ArénaListára.</p>`
    if (cup) {
      body.innerHTML = `<p class="note">Kieséses verseny · 5 perc játékosonként. A győztes továbbjut, döntetlennél színt cseréltek, és újra játszotok.</p>
      ${sizes.map((size, i) => `<button class="cupSize" data-size="${size}" ${disabled}>${icon('trophy')}<span>${size} játékos<small>${details.sizes[i]} / ${size} nevező</small></span><b>Nevezés</b></button>`).join('')}${note}`
      if (details.event) {
        const event = details.event
        const enter = document.createElement('button')
        enter.className = 'primary'
        enter.disabled = !allowed() || !details.registered
        enter.textContent =
          event.name +
          ' · ' +
          event.count +
          '/' +
          event.size +
          ' · Díj: ' +
          event.prize +
          (details.registered ? ' · Nevezés' : ' · Belépés szükséges')
        enter.onclick = () => launch(event.size, event.id)
        body.prepend(enter)
      }
      for (const b of body.querySelectorAll('.cupSize')) b.onclick = () => launch(Number(b.dataset.size))
    } else {
      body.innerHTML = `<p class="note">Hasonló Élő-pontszámú játékossal párosítunk. A parti rögtön indul, amint találtunk ellenfelet.</p>${timeSelection()}
      <button id="findGame" class="primary" ${disabled}>${icon('shuffle')}Keresés indítása</button>${note}`
      const select = body.querySelector('select')
      select.querySelector('[value="0"]')?.remove()
      if (saved) select.value = saved
      else if (Number($('publicPlayers select')?.value)) select.value = $('publicPlayers select').value
      else select.value = '5'
      $('findGame').onclick = () => launch(0)
    }
  }
  function refresh() {
    if (!$('community')) return
    for (const button of document.querySelectorAll('[data-section]')) {
      button.disabled = !details
      button.onclick = () => open(button.dataset.section)
    }
    const lobby = $('onlineLobby')
    if (details && lobby?.dataset.requested) {
      const id = lobby.dataset.requested
      delete lobby.dataset.requested
      open(id)
    }
    const pending = contacts().filter((f) => f.state === 'incoming').length
    $('pending').hidden = !pending
    $('pending').textContent = pending
  }
  function handle(msg) {
    if (msg.type === 'contacts') {
      const changed = JSON.stringify(details) !== JSON.stringify(msg)
      details = msg
      refresh()
      if (changed && section !== 'quick' && section !== 'leaders') render()
    } else if (msg.type === 'leaders') {
      leaders = msg
      page = msg.page
      if (section === 'leaders') render()
    } else if (msg.type === 'queue') {
      if (msg.error) {
        back()
        if ($('onlineNotice'))
          $('onlineNotice').textContent =
            'Most nem tudsz csatlakozni. Ellenőrizd, hogy egy másik lapon nem játszol-e.'
      } else if (!msg.minutes && queue?.event) {
        queue = null
        render()
      } else if (msg.minutes && queue) {
        queue = msg
        render()
      }
    } else if (msg.type === 'friendError' && $('onlineNotice'))
      $('onlineNotice').textContent = 'A jelölés már nem elérhető.'
    else return false
    return true
  }
  function addFriend(row, p) {
    if (!details || !allowed()) return
    const known = contacts().find((c) => c.target === p.id)
    const b = button(
      known ? (known.state === 'friends' ? '✓' : '…') : '+',
      () => {
        if (known) open('friends')
        else {
          b.disabled = true
          send({ type: 'friend', action: 'request', target: p.id })
        }
      },
      'addFriend',
    )
    b.ariaLabel = b.title = known ? 'Barátlista' : p.name + ' megjelölése barátként'
    row.append(b)
  }
  return {
    handle,
    reset,
    back,
    refresh,
    addFriend,
    get queued() {
      return !!queue
    },
    get section() {
      return section
    },
  }
}
