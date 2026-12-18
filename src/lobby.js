import { identity } from './channel.js'
import { arenaSocket } from './arena-wire.js'
import { portrait } from './profile-editor.js'
import { avatars } from './profile.js'

const $ = (id) => document.getElementById(id)
const ended = {
  unavailable: 'A játékos most nem érhető el. Válassz másik ellenfelet, vagy várj egy kicsit.',
  cancelled: 'A kihívást visszavonták.',
  declined: 'A kihívást elutasították.',
  left: 'A másik játékos kilépett.',
  expired: 'Lejárt a kihívás. Választhatsz új ellenfelet.',
}

export function setupLobby({
  modal,
  icon,
  player,
  inGame,
  busy,
  timeSelection,
  start,
  privateGame,
  preference,
}) {
  let socket,
    keys,
    retry,
    countdown,
    awayTimer,
    offer,
    me,
    users = [],
    previous,
    autoOpened = false
  let allowed = true,
    suspended = false
  try {
    allowed = localStorage.getItem(preference) !== 'off'
  } catch {}
  const panel = () => $('modal').open && $('onlineLobby')
  const send = (data) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data))
  }
  function presence() {
    if (!allowed) return { visible: false, busy: true }
    const current = player()
    const listed = panel() && !autoOpened
    return {
      visible: allowed,
      busy: !listed && !offer && (busy() || $('modal').open),
      name: listed ? current.name : '',
      rating: current.rating,
      avatar: avatars.includes(current.avatar) ? current.avatar : 'n',
    }
  }

  function row(p) {
    const el = document.createElement('div')
    el.className = 'onlinePlayer'
    el.innerHTML = '<span class="portrait"></span><div><strong></strong><small></small></div>'
    portrait(el.firstElementChild, p.avatar)
    el.querySelector('strong').textContent = p.name
    el.querySelector('small').textContent = p.rating + ' Élő-pont'
    return el
  }

  function renderList() {
    $('onlineCount').textContent = me ? users.length : '–'
    if (!panel() || offer) return
    const others = users.filter((p) => p.id !== me?.id).sort((a, b) => a.busy - b.busy)
    const self = users.find((p) => p.id === me?.id)
    $('onlineStatus').textContent = !me ? 'Kapcsolódás…' : self ? self.name + ' · Te' : 'Rejtett mód'
    $('onlineStatus').classList.toggle('available', !!self)
    const list = $('onlineList')
    const focused = document.activeElement?.dataset.opponent
    list.replaceChildren()
    for (const p of others) {
      const item = row(p)
      const action = document.createElement('button')
      action.className = 'challenge'
      action.textContent = p.busy ? 'Foglalt' : 'Kihívás'
      action.disabled = p.busy || !allowed
      action.dataset.opponent = p.id
      action.setAttribute('aria-label', p.name + ' – ' + action.textContent)
      action.onclick = () => {
        action.disabled = true
        send({
          type: 'challenge',
          target: p.id,
          minutes: Number($('onlineLobby').querySelector('select').value),
        })
      }
      item.append(action)
      list.append(item)
      if (focused === p.id && !action.disabled) action.focus({ preventScroll: true })
    }
    $('onlineTotal').textContent = me ? users.length : '–'
    $('onlineEmpty').hidden = !!others.length
    $('onlineEmpty').textContent = !me
      ? 'Játékosok keresése…'
      : 'Most nincs másik játékos. A lista automatikusan frissül.'
    $('onlineDetails').textContent = allowed
      ? 'A listán a játékosneved, a figurád és az Élő-pontod látszik. Ha bezárod a listát, vendégnévre váltasz. A színeket kisorsoljuk.'
      : 'Rejtett módban nem látnak a többiek. Kapcsold be a kihívásokat a játékhoz.'
  }

  function show(automatic = false) {
    autoOpened = automatic
    modal(
      'Online játék',
      `<div id="onlineLobby">
      <div id="onlineNotice" role="status"></div>
      <div id="publicPlayers">
        <div class="lobbyTop"><strong>Online játékosok <b id="onlineTotal">–</b></strong><span id="onlineStatus"></span></div>
        <label class="switch">Kihívásokat fogadok<input type="checkbox" id="invites" ${allowed ? 'checked' : ''}></label>
        ${timeSelection()}
        <div id="onlineList"></div>
        <p id="onlineEmpty"></p>
        <p class="note" id="onlineDetails"></p>
        <button id="openPrivate" class="secondary">${icon('lock')}Online privát játék</button>
      </div>
      <div id="invitation" hidden></div></div>`,
    )
    $('invites').onchange = (event) => {
      allowed = event.target.checked
      try {
        localStorage.setItem(preference, allowed ? 'on' : 'off')
      } catch {}
      sync()
      renderList()
    }
    $('openPrivate').onclick = privateGame
    renderList()
    sync()
  }

  function showOffer(data) {
    if (!allowed || inGame() || (!panel() && ($('modal').open || busy())) || (!data.incoming && !panel())) {
      return send({ type: 'cancel', id: data.id })
    }
    offer = data
    if (!panel()) show(true)
    const box = $('invitation')
    $('publicPlayers').hidden = true
    $('onlineNotice').textContent = ''
    box.hidden = false
    const time = data.minutes ? data.minutes + ' perc / játékos' : 'Időkorlát nélkül'
    box.innerHTML = `<h3>${data.incoming ? 'Kihívást kaptál!' : 'Kihívás elküldve'}</h3>
      <div class="inviteMeta">${icon('clock-3')}${time} · Véletlen szín</div>
      <p class="note">${data.incoming ? 'Elfogadod a kihívást?' : 'Várakozás a válaszra…'} <b id="replyTime"></b></p>
      ${data.incoming ? '<button class="primary" id="acceptChallenge">Elfogadás</button>' : ''}
      <button class="secondary" id="cancelChallenge">${data.incoming ? 'Elutasítás' : 'Kihívás visszavonása'}</button>`
    box.querySelector('h3').after(row(data.other))
    const until = Date.now() + data.duration
    function tick() {
      if ($('replyTime'))
        $('replyTime').textContent = Math.max(0, Math.ceil((until - Date.now()) / 1000)) + ' mp'
    }
    tick()
    countdown = setInterval(tick, 500)
    for (const button of box.querySelectorAll('button'))
      button.onclick = () => {
        for (const b of box.querySelectorAll('button')) b.disabled = true
        send({ type: button.id === 'acceptChallenge' ? 'accept' : 'cancel', id: data.id })
      }
    $('modal').scrollTop = 0
  }

  function resetOffer(text) {
    clearInterval(countdown)
    offer = null
    if (!panel()) return
    if (autoOpened) return $('modal').close()
    $('onlineNotice').textContent = text
    $('invitation').hidden = true
    $('invitation').replaceChildren()
    $('publicPlayers').hidden = false
    renderList()
  }

  function disconnect() {
    clearTimeout(retry)
    retry = null
    socket?.close()
    socket = me = previous = null
    users = []
    if (offer) resetOffer('')
    renderList()
  }

  function connect() {
    if (!globalThis.crypto?.subtle || !globalThis.WebSocket) {
      if (panel()) $('onlineEmpty').textContent = 'Nyisd meg a játékot HTTPS-címen, friss böngészővel.'
      return
    }
    let ws
    try {
      ws = socket = arenaSocket()
    } catch {
      if (panel()) $('onlineEmpty').textContent = 'A böngésző nem engedi az online kapcsolatot.'
      return
    }
    ws.onopen = async () => {
      try {
        const pair = await identity()
        if (ws !== socket) return
        keys = pair
        const info = presence()
        previous = JSON.stringify(info)
        send({ type: 'join', key: keys.id, ...info })
      } catch {
        ws.close()
      }
    }
    ws.onmessage = ({ data }) => {
      if (ws !== socket) return
      const msg = JSON.parse(data)
      if (msg.type === 'joined') {
        me = msg
        if (panel()) $('onlineNotice').textContent = ''
        sync()
      }
      if (msg.type === 'list') {
        users = msg.users
        renderList()
      }
      if (msg.type === 'offer') showOffer(msg)
      if (msg.type === 'ended') resetOffer(ended[msg.reason])
      if (msg.type === 'match' && panel() && offer && !inGame()) {
        const seat = {
          ...keys,
          host: msg.host,
          ticket: msg.ticket,
          peer: msg.peer,
          name: msg.name,
          opponent: msg.opponent,
        }
        disconnect()
        start(seat, msg.minutes)
      }
    }
    ws.onclose = () => {
      if (ws !== socket) return
      resetOffer('Megszakadt a kapcsolat. Újracsatlakozás…')
      disconnect()
      retry = setTimeout(() => {
        retry = null
        sync()
      }, 4000)
    }
  }
  function sync() {
    if (suspended || inGame() || (!allowed && !panel())) {
      if (socket || retry) disconnect()
      return
    }
    if (!socket && !retry) return connect()
    if (!me) return
    if (offer && !panel()) {
      send({ type: 'cancel', id: offer.id })
      resetOffer('')
    }
    const info = presence()
    const state = JSON.stringify(info)
    if (previous !== state) {
      previous = state
      send({ type: 'presence', ...info })
    }
  }
  $('modal').addEventListener('close', sync)
  function suspend() {
    clearTimeout(awayTimer)
    suspended = true
    disconnect()
  }
  function visibility() {
    clearTimeout(awayTimer)
    if (document.hidden) awayTimer = setTimeout(suspend, 60000)
    else {
      suspended = false
      sync()
    }
  }
  // Don't keep an unattended tab in the list. An active game has its own connection.
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', suspend)
  window.addEventListener('pageshow', visibility)
  return { show: () => show(), sync }
}
