import { isDesign } from './avatar.js'
import { rankBadge } from './ranks.js'
import { lobbyIdentity } from './account.js'
import { communityView, communityMenu } from './community.js'
import { colorName, pieceName } from './game.js'
import { sprite } from './controls.js'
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
    games = [],
    watching,
    previous,
    autoOpened = false
  let allowed = true,
    suspended = false
  try {
    allowed = localStorage.getItem(preference) !== 'off'
  } catch {}
  const liveOnly = () => !!$('liveOnly')
  const panel = () => $('modal').open && $('onlineLobby')
  const send = (data) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data))
  }
  const social = communityView({
    send,
    icon,
    timeSelection,
    allowed: () => allowed,
    challenge(target) {
      social.back()
      send({
        type: 'challenge',
        target,
        minutes: Number($('publicPlayers').querySelector('select').value),
        share: $('allowWatch').checked,
      })
    },
  })
  function presence() {
    if (!allowed) return { visible: false, busy: true }
    const current = player()
    const listed = panel() && !autoOpened && !liveOnly()
    return {
      visible: allowed,
      busy: !!watching || (!listed && !offer && (busy() || $('modal').open)),
      name: listed ? current.name : '',
      rating: current.rating,
      wins: current.wins,
      losses: current.losses,
      pieceSet: current.pieceSet,
      avatar: avatars.includes(current.avatar) || isDesign(current.avatar) ? current.avatar : 'n',
    }
  }

  function row(p) {
    const el = document.createElement('div')
    el.className = 'onlinePlayer'
    el.innerHTML = '<span class="portrait"></span><div><strong></strong><small></small></div>'
    portrait(el.firstElementChild, p.avatar)
    el.querySelector('strong').textContent = p.name
    el.querySelector('strong').insertAdjacentHTML('beforeend', rankBadge(p.wins, p.founder, p.customRank))
    el.querySelector('small').textContent = p.rating + ' Élő-pont'
    return el
  }

  function leaveWatch(reason = '') {
    if (!watching) return
    watching = null
    send({ type: 'watch', id: null })
    if (panel()) {
      $('liveView').hidden = true
      $('publicPlayers').hidden = false
      $('onlineNotice').textContent = reason
      renderList()
    }
    sync()
  }
  function showPosition(msg) {
    if (!panel() || watching?.id !== msg.id) return
    const [white, black] = msg.round % 2 ? watching.names : [...watching.names].reverse()
    $('watchWhite').textContent = 'Világos · ' + white
    $('watchBlack').textContent = 'Sötét · ' + black
    $('watchTurn').textContent = msg.result
      ? msg.result === 'draw'
        ? 'Döntetlen'
        : msg.result === 'w'
          ? 'Világos nyert'
          : 'Sötét nyert'
      : msg.turn === 'w'
        ? 'Világos következik'
        : 'Sötét következik'
    const description = []
    $('watchBoard').innerHTML = Array.from(msg.board, (ch, i) => {
      const type = ch.toLowerCase(),
        color = ch === ch.toUpperCase() ? 'w' : 'b'
      const piece = ch === '.' ? '' : sprite({ type, color })
      if (piece)
        description.push(
          'abcdefgh'[i % 8] + (8 - Math.floor(i / 8)) + ' ' + colorName[color] + ' ' + pieceName[type],
        )
      return '<div class="' + ((i + Math.floor(i / 8)) % 2 ? 'dark' : 'light') + '">' + piece + '</div>'
    }).join('')
    $('watchBoard').setAttribute('aria-label', description.join(', '))
  }
  function renderGames() {
    const list = $('liveGames')
    list.replaceChildren()
    for (const game of games) {
      const row = document.createElement('button')
      row.className = 'watchButton'
      row.innerHTML = icon('eye') + '<span></span><b>Nézem</b>'
      row.querySelector('span').textContent = game.names.join(' – ')
      row.onclick = () => {
        watching = game
        $('publicPlayers').hidden = true
        $('liveView').hidden = false
        $('onlineNotice').textContent = ''
        $('watchTurn').textContent = 'Kapcsolódás…'
        for (const id of ['watchBoard', 'watchWhite', 'watchBlack']) $(id).replaceChildren()
        $('modal').scrollTop = 0
        sync()
        send({ type: 'watch', id: game.id })
      }
      list.append(row)
    }
    $('liveSection').hidden = games.length === 0
    if (liveOnly()) $('onlineEmpty').textContent = games.length ? '' : 'Most nincs élő parti'
  }

  function renderList() {
    if (!panel() || offer || watching) return
    renderGames()
    if (liveOnly()) return
    social.refresh()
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
          share: $('allowWatch').checked,
          minutes: Number($('onlineLobby').querySelector('select').value),
        })
      }
      item.append(action)
      const wrap = document.createElement('div')
      wrap.className = 'lobbyEntry'
      wrap.append(item)
      social.addFriend(wrap, p)
      list.append(wrap)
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

  function show(automatic = false, live = false) {
    autoOpened = automatic
    modal(
      live ? 'Élő partik' : 'Online játék',
      `<div id="onlineLobby">
      <div id="onlineNotice" role="status"></div>
      <div id="publicPlayers">
        ${live ? '<div id="liveOnly"><div id="liveSection" hidden><div id="liveGames"></div></div><p id="onlineEmpty" role="status"></p></div>' : `
        <div class="lobbyTop"><strong>Online játékosok <b id="onlineTotal">–</b></strong><span id="onlineStatus"></span></div>
        ${communityMenu(icon)}
        <label class="switch">Kihívásokat fogadok<input type="checkbox" id="invites" ${allowed ? 'checked' : ''}></label>
        <div id="liveSection" hidden><h3>Élő játszmák</h3><div id="liveGames"></div></div>
        ${timeSelection()}
        <label class="switch">Nézőket engedek a partira<input type="checkbox" id="allowWatch"></label>
        <div id="onlineList"></div>
        <p id="onlineEmpty"></p>
        <p class="note" id="onlineDetails"></p>
        <p class="note watchHelp">Ha mindketten engeditek, mások élőben láthatják a neveteket és az állást a visszavágókon is. A parti alatt az Online játék gombbal leállíthatod a közvetítést.</p>
        <button id="openPrivate" class="secondary">${icon('lock')}Online privát játék</button>`}
      </div>
      ${live ? '' : '<div id="community" hidden></div>'}
      <div id="liveView" hidden>
        <h3>Néző mód</h3><div id="watchBlack"></div>
        <div id="watchBoard" role="img" aria-label="Élő játszma"></div>
        <div id="watchWhite"></div><p id="watchTurn" role="status"></p>
        <button id="leaveWatch" class="secondary">Vissza a listához</button>
      </div>
      <div id="invitation" hidden></div></div>`,
    )
    $('leaveWatch').onclick = () => leaveWatch()
    if (live) {
      renderList()
      sync()
      return
    }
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
    if (
      watching ||
      (panel() && liveOnly()) ||
      !allowed ||
      inGame() ||
      (!panel() && ($('modal').open || busy())) ||
      (!data.incoming && !panel())
    ) {
      return send({ type: 'cancel', id: data.id })
    }
    if (social.section) social.back()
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
      ${data.share && data.incoming ? '<label class="switch">Nézőket engedek<input type="checkbox" id="acceptWatch"></label><p class="note">Ha bekapcsolod, mások láthatják a neveteket és az állást a visszavágókon is.</p>' : ''}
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
        send({
          type: button.id === 'acceptChallenge' ? 'accept' : 'cancel',
          id: data.id,
          share: $('acceptWatch')?.checked === true,
        })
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
    social.back()
    social.reset()
    users = []
    games = []
    if (watching) {
      watching = null
      if (panel()) {
        $('liveView').hidden = true
        $('publicPlayers').hidden = false
      }
    }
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
        send({ type: 'join', key: keys.id, ...info, ...lobbyIdentity() })
      } catch {
        ws.close()
      }
    }
    ws.onmessage = ({ data }) => {
      if (ws !== socket) return
      const msg = JSON.parse(data)
      if (social.handle(msg)) {
        if (msg.type === 'contacts') renderList()
        return
      }
      if (msg.type === 'joined') {
        me = msg
        if (panel()) $('onlineNotice').textContent = ''
        sync()
      }
      if (msg.type === 'list') {
        users = msg.users
        games = msg.games || []
        renderList()
      }
      if (msg.type === 'position') showPosition(msg)
      if (msg.type === 'endedWatch' && watching?.id === msg.id) leaveWatch('A közvetítés véget ért.')
      if (msg.type === 'offer') showOffer(msg)
      if (msg.type === 'ended') resetOffer(ended[msg.reason])
      if (msg.type === 'match' && msg.managed && !inGame()) {
        const { ticket, host, size, name, opponent } = msg
        disconnect()
        start({ ticket, host, size, name, opponent, managed: true }, msg.minutes)
        return
      }
      if (msg.type === 'match' && panel() && offer && !inGame()) {
        const seat = {
          ...keys,
          host: msg.host,
          ticket: msg.ticket,
          share: msg.share === true,
          peer: msg.peer,
          name: msg.name,
          opponent: msg.opponent,
          opponentRank: msg.opponentRank,
          opponentFounder: msg.opponentFounder,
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
    if (social.section && !panel()) social.back()
    if (watching && !panel()) return leaveWatch()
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
  return { show: () => show(), showLive: () => show(false, true), sync }
}
