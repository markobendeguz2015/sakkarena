import { saveGame, showHistory } from './archive.js'
import { enterAdmin, godMode, preview } from './owner-tools.js'
import { openTreasury } from './treasury.js'
import { setupLanguage, languagePanel, tr } from './languages.js'
import { backRank, bosses, positionFor, summit } from './academy.js'
import { career, stages, nextRobot } from './career.js'
import { founderStudio } from './founder.js'
import { ownerCursor } from './cursors.js'
import { recordComputerMove } from './daily-sync.js'
import { cityWins } from './catalog.js'
import { cosmetics, selectedMate } from './cosmetics.js'
import { navigation } from './navigation.js'
import { rankBadge } from './ranks.js'
import { hub } from './hub.js'
import { startNotices } from './notices.js'
import { shop } from './shop.js'
import { rareMove, celebrateWin, playMate } from './effects.js'
import { seasonPanel, showcase, titleName, refreshRewards } from './showcase.js'
import { decorate, clubPanels } from './club.js'
import { CompetitionGame, competitionSummary } from './competition.js'
import { profiles, score, engineRatings } from './profile.js'
import {
  currentAccount,
  restoreAccount,
  scoped,
  signedInPlayer,
  syncPlayer,
  setupAccount,
} from './account.js'
import { cancelAnalysis, dailyPuzzle, learningMenu, requestAnalysis } from './learning.js'
import { editProfile, portrait } from './profile-editor.js'
import { activeSet, atlas, boardSets, gifts } from './piece-sets.js'
import { collectionButton, unlockNotice } from './collection.js'
import { createBoard } from './board.js'
import { Engine, levels } from './engine.js'
import { Match, defaults, colorName, pieceName, other, timeControls } from './game.js'
import { input, flatBoard, sprite } from './controls.js'
import { unlock, playSound, stopSounds, voices } from './sound.js?v=5'
import { latestResult } from './progress.js'
import { statisticsPanel, rewardsPanel, matchReward, mateCelebration } from './rewards.js'
import { themes, unlockedBoard, defaultTheme } from './themes.js'
import {
  backgroundPicker,
  reconcileBackground,
  restoreBackground,
  chooseBackground,
} from './backgrounds.js'
import { OnlineGame } from './online.js'
import { setupLobby } from './lobby.js'
import { identity } from './channel.js'
import { generateCode, parseCode, displayCode } from './room.js'

const $ = (id) => document.getElementById(id)
const icon = (name) =>
  '<svg class="icon" aria-hidden="true"><use href="./assets/icons.svg?v=4#' + name + '"></use></svg>'
for (const el of document.querySelectorAll('[data-icon]')) {
  el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon))
  if (el.ariaLabel) el.title = el.ariaLabel
}
await restoreAccount()
setupLanguage(scoped('sakkarena.language'), currentAccount())
const cursorPicker = signedInPlayer()?.arena ? ownerCursor(scoped('sakkarena.cursor')) : null
const studio = cursorPicker ? founderStudio(scoped('sakkarena.studio')) : null
if(currentAccount()) await import('./designer.js').then(m=>m.loadDesigns()).catch(()=>{})
const key = scoped('sakkarena.v1')
const roomKey = scoped('sakkarena.online.v1')
const profileKey = scoped('sakkarena.profiles.v1')
const finishedKey = scoped('sakkarena.finished.v1')
let online = null
let lobby
let players
try {
  players = profiles(JSON.parse(localStorage.getItem(profileKey)))
} catch {
  players = profiles()
}
if (signedInPlayer()) {
  players.player = signedInPlayer()
  // Seed the new profile counter once with the older confirmed online total.
  const mates = currentAccount().rewards?.mates
  if (mates && !players.player.progress?.mates)
    players.player.progress = { ...players.player.progress, mates }
}
restoreBackground(players.player)
function saveProfiles(sync = true) {
  try {
    localStorage.setItem(profileKey, JSON.stringify(players))
  } catch {
    notify('A profil mentését a böngésző nem engedélyezi.')
  }
  if (sync) syncPlayer(players.player, notify)
  document.dispatchEvent(new Event('arena:refresh'))
  online?.setProfile(players.player)
}
function updateScores() {
  journey.finish(match)
  const changed = score(players, match)
  if (changed) {
    saveProfiles()
    reconcileBackground()
  }
  if (match.over) {
    // Only store the game. Evaluation starts exclusively on the player's request.
    try {
      saveGame(match)
      localStorage.setItem(finishedKey, match.serialize())
    } catch {}
  }
  if (!changed || !match.winner) return
  if (match.winner === match.options.side) return players.player
  if (match.options.mode === 'local') return players.local
}

function lastFinished() {
  try {
    const saved = JSON.parse(localStorage.getItem(finishedKey))
    if (saved) {
      const previous = new Match(saved)
      if (previous.over && previous.history.length) return previous
    }
  } catch {}
  return match.over ? match : null
}

function restore() {
  try {
    return new Match(JSON.parse(localStorage.getItem(key)))
  } catch {
    return new Match()
  }
}
function save() {
  try {
    if (online?.stopped) {
      localStorage.removeItem(roomKey)
    } else if (online) {
      localStorage.setItem(
        roomKey,
        JSON.stringify({ seat: online.seat, game: JSON.parse(match.serialize()) }),
      )
    } else localStorage.setItem(key, match.serialize())
  } catch {
    notify('A böngésző nem engedélyezi a mentést.')
  }
}

let match = restore(),
  board,
  selected,
  legal = [],
  hint,
  suggesting = false
let hover, focus, toastTimer, resetCursor
const journey = career(scoped('sakkarena.career.v1'))
const engine = new Engine()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const canPlay = () =>
  match.review === null &&
  !match.computer &&
  !match.over &&
  (!online || (online.ready && !online.pending && match.game.turn() === match.options.side))
const isLegal = (square) => legal.some((move) => move.to === square)
const index = () => match.review ?? match.history.length

function notify(text) {
  clearTimeout(toastTimer)
  $('toast').textContent = text
  $('toast').hidden = false
  toastTimer = setTimeout(() => ($('toast').hidden = true), 2900)
}
function currentSets() {
  const sets = boardSets(players, match.options, online?.remoteProfile)
  if (match.bossId !== undefined) sets.b = gifts.find(s => s.id === bosses[match.bossId].set)
  if (preview?.pieces) return {w:preview.pieces,b:preview.pieces}
  return studio?.apply(sets, match.options) ?? sets
}
function boardStars() {
  const local = match.options.mode === 'local' ? players.local.progress?.stars : 0
  return Math.max(players.player.progress?.stars || 0, local || 0)
}
function draw(move) {
  if (
    !unlockedBoard(
      match.options.theme,
      boardStars(),
      currentAccount()?.rewards?.items,
      signedInPlayer()?.arena,
      cityWins(players.player, currentAccount()?.rewards),
    )
  )
    match.options.theme = defaultTheme
  const position = match.position
  const pieces = position.board().flat().filter(Boolean)
  const check = position.inCheck()
    ? pieces.find((p) => p.type === 'k' && p.color === position.turn()).square
    : null
  board.render(
    {
      ...match.options,
      theme: preview?.theme || (currentAccount()?.rewards?.specials?.board === 'volcanic' ? 'lava' : currentAccount()?.rewards?.specials?.board === 'polarBoard' ? 'ocean' : currentAccount()?.rewards?.specials?.board === 'astralBoard' ? 'cosmos' : match.options.theme),
      sets: currentSets(),
      summit: match.hill ? summit : null,
      pieces,
      last: match.history[index() - 1],
      check,
      selected,
      hint,
      hover,
      focus,
      legal: match.options.highlights ? legal : [],
      animate: match.options.animate && !reducedMotion.matches,
    },
    move,
  )
  if (move && match.options.animate) rareMove(board, move, currentSets()[move.color],
    signedInPlayer()?.arena && move.color === match.options.side && currentAccount().rewards.royal?.trail !== false)
}
function clearSelection() {
  selected = null
  legal = []
  hover = hint = null
  if (suggesting) engine.cancel()
  suggesting = false
}
function resetBoardInput() {
  clearSelection()
  focus = null
  resetCursor?.()
}
function select(square) {
  clearSelection()
  if (square && canPlay() && match.game.get(square)?.color === match.game.turn()) {
    selected = square
    legal = match.game.moves({ square, verbose: true })
  }
  draw()
  status()
}
function click(square) {
  if (match.review !== null) return review(match.history.length)
  if (!canPlay()) return
  if (isLegal(square)) {
    const choices = legal.filter((move) => move.to === square)
    if (choices.length === 1) play(choices[0])
    else promote(choices)
  } else select(selected === square ? null : square)
}
function play(move) {
  if (match.over || (online && !canPlay())) return
  clearSelection()
  if (online?.seat.managed) return online.action('move', move.lan)
  const played = match.play(move)
  if (!played) return timeExpired()
  afterMove(played)
  online?.sync()
}
function timeExpired() {
  recordComputerMove(match, null, notify)
  engine.cancel()
  clearSelection()
  const winner = updateScores()
  online?.sync()
  save()
  render()
  result(winner)
}
function afterMove(played) {
  recordComputerMove(match, played, notify)
  if ($('modal').open && $('decision')) $('modal').close()
  const winner = match.over ? updateScores() : null
  moveSound(played)
  save()
  render(played)
  if (match.over) result(winner)
  else computerMove()
}
function computerMove() {
  if (!match.computer) return
  engine.choose(match.game, match.history, match.options.level, (move, fallback) => {
    if (fallback) notify('A Stockfish nem érhető el. Kezdő szintű lépés következik.')
    play(move)
  }, false, match.hill)
}
function status() {
  const { game, options } = match
  let text = match.result()
  if (match.review !== null) text = 'Visszajátszás · ' + index() + ' / ' + match.history.length
  else if (!text) {
    text = online
      ? !online.ready
        ? roomStatus[online.status]
        : game.turn() === options.side
          ? 'Te következel'
          : 'Az ellenfél következik'
      : match.computer
        ? 'A gép gondolkodik…'
        : suggesting
          ? 'Tipp keresése…'
          : hint
            ? 'Tipp · ' +
              hint.from +
              ' → ' +
              hint.to +
              (hint.promotion ? ' · ' + pieceName[hint.promotion] : '')
            : options.mode === 'local'
              ? colorName[game.turn()] + ' következik'
              : 'Te következel'
    if (game.inCheck()) text = 'Sakk! ' + text
  }
  $('turn').textContent = text
  $('turn').parentNode.className =
    'status' +
    (match.computer || suggesting || (online && !match.over && !canPlay()) ? ' busy' : '') +
    (match.position.inCheck() ? ' warning' : '')
  $('hint').disabled = !!online || !canPlay() || suggesting
  $('hint').hidden = $('undo').hidden = !!online
  const latest = latestResult(players.player, match.rewardUndo?.player)
  $('undo').disabled = (journey.active(match) && match.over) || !match.canUndo || match.review !== null || !latest
  $('undo').title = latest ? '' : 'Azóta újabb partit fejeztél be.'
}
function setupCollection(second = false) {
  const who = second ? players.local : players.player
  collectionButton($('openSets'), who, icon, (set) => {
    if (!second) studio?.disable()
    if (set) who.pieceSet = set.id
    else delete who.pieceSet
    saveProfiles(!second)
    online?.sync()
    renderPlayers()
    draw()
  }, currentAccount()?.rewards.legacy)
}
function showProfile(second = false) {
  const who = second ? players.local : players.player
  editProfile(
    who,
    second,
    modal,
    (changes) => {
      Object.assign(who, changes)
      saveProfiles(!second)
      online?.sync()
      $('modal').close()
      renderPlayers()
    },
    !!signedInPlayer(),
  )
  setupCollection(second)
  showcase(who, icon, second)
  const badge = rankBadge(who.wins, who.arena, second ? null : myRank())
  $('preview').parentElement.insertAdjacentHTML(
    'afterend',
    '<div class="profileRank">' + (badge || 'Réz rang · még ' + (10 - who.wins) + ' győzelem') + '</div>',
  )
  $('profileRewards').onclick = () => {
    // Restore the same form so even unsaved names and photos survive a visit.
    const form = $('profileEditor')
    const title = $('modalHeading').textContent
    const scroll = $('modal').scrollTop
    showRewards(second, () => {
      $('modalHeading').textContent = title
      $('modalContent').replaceChildren(form)
      $('profileStars').textContent = who.progress?.stars || 0
      $('profileRewards').focus({ preventScroll: true })
      $('modal').scrollTop = scroll
    })
  }
}
$('player').querySelector('.avatar').onclick = () => showProfile()
$('opponent').querySelector('.avatar').onclick = () => {
  if (match.options.mode === 'local') showProfile(true)
}
function player(id, color, data, fallback) {
  const root = $(id)
  const active = match.game.turn() === color && !match.over
  root.classList.toggle('active', active)
  $('clock-' + color).classList.toggle('active', active)
  const heading = root.querySelector('h2')
  const challenge = match.hill ? 'Király a hegyen' : bosses[match.bossId]?.name || (match.randomId !== undefined ? 'RandomSakk #' + match.randomId :
    journey.active(match) ? journey.state.name + ' · Robot' : null)
  heading.toggleAttribute('data-default', !data?.name)
  heading.textContent = heading.title = (id === 'opponent' && challenge) || data?.name || fallback
  if (id === 'player' && (preview?.caption || titleName())) heading.textContent += ' · ' + (preview?.caption || titleName())
  if (id === 'player' && signedInPlayer()?.arena) {
    heading.classList.add('royalName')
    const crown = document.createElement('span')
    crown.className = 'ownerCrown'
    const royal = currentAccount().rewards.royal
    crown.textContent = royal?.crest || '♛'
    crown.classList.add('founderShield')
    crown.style.setProperty('--crest', royal?.color || '#ffdc82')
    heading.prepend(crown, ' ')
    heading.title += ' · Tulajdonos'
  }
  const badge =
    data !== players.computer &&
    rankBadge(
      data?.wins,
      id === 'player' ? signedInPlayer()?.arena : data?.founder,
      id === 'player' ? myRank() : data?.customRank,
    )
  if (badge) {
    const name = document.createElement('span')
    name.className = 'rankedName'
    name.append(...heading.childNodes)
    heading.append(name)
    heading.insertAdjacentHTML('beforeend', badge)
  }
  const edit = root.querySelector('.avatar')
  edit.disabled = id === 'opponent' && match.options.mode !== 'local'
  edit.title = edit.ariaLabel = edit.disabled
    ? heading.textContent
    : id === 'player'
      ? 'Saját profil szerkesztése'
      : 'Második játékos profiljának szerkesztése'
  const picture = root.querySelector('.portrait')
  portrait(picture, data?.avatar || 'q')
  const luxury = id === 'player' ? currentAccount()?.rewards?.specials : data?.specials
  edit.classList.toggle('dragonKing', !luxury?.frame && (id === 'player' ? !!currentAccount()?.rewards?.dragon : !!data?.dragon))
  for (const key of ['wolfKing','fireCrown','goldEagle','saturnRing','pantherKing','megalodon','hydra','seraphim']) edit.classList.toggle(key,luxury?.frame === key)
  heading.classList.toggle('immortalName',['immortal','samurai'].includes(luxury?.name))
  heading.classList.toggle('samuraiName',luxury?.name === 'samurai')
  edit.classList.toggle('seraphWing',luxury?.wings === 'seraph' && luxury?.frame !== 'goldEagle')
  if (id === 'player') updateSky(luxury)
  if (id === 'player') {
    decorate(picture)
    if (preview?.border) {
      picture.classList.remove('founderFrame')
      picture.style.boxShadow = '0 0 0 3px '+preview.border.color
      picture.classList.toggle('glowing',!!preview.border.id)
      picture.style.setProperty('--aura',preview.border.color)
    }
  }
  picture.style.setProperty('--pieces', atlas(activeSet(data)))
  root.querySelector('.record').hidden = !data
  root.querySelector('.wins').textContent = data?.wins ?? 0
  root.querySelector('.losses').textContent = data?.losses ?? 0
  root.querySelector('.color').className = 'color ' + (color === 'w' ? 'white' : 'black')
  root.querySelector('.color span').textContent = colorName[color]
}
function format(seconds) {
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
function clocks() {
  const { limit, times } = match
  for (const side of ['w', 'b']) {
    const clock = $('clock-' + side)
    const player = $(side === match.options.side ? 'player' : 'opponent')
    const remaining = limit - times[side]
    const value = format(limit ? Math.ceil(remaining / 1000) : Math.floor(times[side] / 1000))
    clock.classList.toggle('low', !!limit && remaining <= 30000)
    for (const root of [clock, player]) {
      const time = root.querySelector('time')
      if (time.textContent !== value) time.textContent = value
    }
  }
}
function history() {
  const moves = match.history,
    n = index()
  $('empty').hidden = !!moves.length
  $('moves').hidden = !moves.length
  $('prev').disabled = !n || match.computer
  $('next').disabled = $('latest').disabled = n === moves.length
  const rows = []
  for (let i = 0; i < moves.length; i += 2) {
    const pair = moves
      .slice(i, i + 2)
      .map(
        (m, j) =>
          '<button data-index="' +
          (i + j + 1) +
          '" class="' +
          (n === i + j + 1 ? 'current' : '') +
          '"' +
          (match.computer ? ' disabled' : '') +
          '>' +
          m.san +
          '</button>',
      )
    rows.push('<div class="move-row"><span>' + (i / 2 + 1) + '.</span>' + pair.join('') + '</div>')
  }
  $('moves').innerHTML = rows.join('')
  const current = $('moves').querySelector('.current')
  if (!n) $('moves').scrollTop = 0
  else if (current)
    $('moves').scrollTop =
      current.parentNode.offsetTop - $('moves').offsetTop - $('moves').clientHeight / 2 + 16
}
function bars(n) {
  return (
    '<span class="bars">' +
    levels.map((_, i) => '<i' + (i <= n ? ' class="on"' : '') + '></i>').join('') +
    '</span>'
  )
}
function setIcon(id, name, label) {
  const button = $(id)
  button.innerHTML = icon(name)
  button.title = button.ariaLabel = label
}
function updateSky(luxury) {
  const stage = document.querySelector('.stage > .board')
  document.body.classList.toggle('crimsonSky',luxury?.sky === 'redMoon')
  const astral = luxury?.board === 'astralBoard'
  if (stage && astral !== stage.classList.contains('astralSurface')) {
    stage.classList.toggle('astralSurface',astral)
    requestAnimationFrame(()=>draw())
  }
  const polar = luxury?.board === 'polarBoard'
  if (stage && polar !== stage.classList.contains('polarSky')) {
    stage.classList.toggle('polarSky',polar)
    requestAnimationFrame(()=>draw())
  }
  const volcano = luxury?.board === 'volcanic'
  if (stage && volcano !== stage.classList.contains('erupting')) {
    stage.classList.toggle('erupting',volcano)
    if (volcano) {
      const sparks = document.createElement('span')
      sparks.className = 'eruption'
      sparks.ariaHidden = 'true'
      for (let i=0;i<32;i++) {
        const ember = document.createElement('i')
        ember.style.setProperty('--dx',(Math.sin(i*17)*43)+'%')
        ember.style.setProperty('--rise',(-15-i%8*8)+'%')
        ember.style.animationDelay = (-i*.21)+'s'
        sparks.append(ember)
      }
      stage.append(sparks)
    } else stage.querySelector('.eruption')?.remove()
    requestAnimationFrame(()=>draw())
  }
  const sky = luxury?.sky === 'voidStar'
  if (sky && !document.getElementById('starVortex')) {
    const field = document.createElement('div')
    field.id = 'starVortex'
    field.ariaHidden = 'true'
    for (let n=0;n<100;n++) {
      const star = document.createElement('i')
      star.style.setProperty('--angle', (n*137.5)+'deg')
      star.style.animationDelay = (-n*0.173)+'s'
      field.append(star)
    }
    document.body.prepend(field)
  }
  if (!sky) document.getElementById('starVortex')?.remove()
  const eye = document.getElementById('oracle')
  if (!eye && luxury?.eye === 'oracleEye') {
    const el = document.createElement('span')
    el.id='oracle'
    el.ariaHidden='true'
    document.getElementById('player').querySelector('.avatar').append(el)
  } else if (luxury?.eye !== 'oracleEye') eye?.remove()
}
document.addEventListener('pointermove', e => {
  const eye = document.getElementById('oracle')
  if (!eye || reducedMotion.matches) return
  const r = eye.getBoundingClientRect()
  const angle = Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2)
  eye.style.setProperty('--look', Math.cos(angle)*4+'px,'+Math.sin(angle)*2+'px')
},{passive:true})
function myRank() {
  const rewards = currentAccount()?.rewards
  return rewards?.playCount >= 1000 ? {galaxy:true} : rewards?.rank
}
document.addEventListener('arena:refresh', () => { if (typeof match !== 'undefined' && match) renderPlayers() })
function renderPlayers() {
  const { side, mode } = match.options
  const local = mode === 'local'
  player(
    'opponent',
    other(side),
    online ? online.remoteProfile : players[mode],
    online ? 'Ellenfél' : local ? '2. játékos' : 'Számítógép',
  )
  player('player', side, players.player, local ? '1. játékos' : 'Te')
  if ($('modal').open && $('standings')) standings()
}
function render(move) {
  const { mode, level, sound } = match.options
  const local = mode === 'local'
  renderPlayers()
  $('level').parentNode.hidden = local || !!online
  $('room').hidden = !online
  rematchControls()
  actionControls()
  lobby?.sync()
  const publicGame = !!online?.seat.ticket
  $('online').classList.toggle('joined', !!online && !publicGame)
  $('playersOnline').classList.toggle('joined', publicGame)
  $('new').innerHTML = online
    ? icon('chevron-left') + (publicGame ? 'Kilépés a partiból' : 'Kilépés a szobából')
    : icon('plus') + 'Új játék'
  if (online) {
    $('room').firstElementChild.textContent = online.seat.managed
      ? online.seat.size
        ? 'Verseny'
        : 'Gyors játék'
      : publicGame
        ? 'Online játék'
        : 'Szobakód'
    $('code').textContent = publicGame
      ? online.ready
        ? online.seat.share
          ? 'Nézhető'
          : 'Élő'
        : '…'
      : displayCode(online.seat.code)
  }
  $('level').disabled = journey.active(match) || match.bossId !== undefined
  $('levelName').textContent = levels[level].name
  $('level').querySelector('.bars').outerHTML = bars(level)
  $('level').ariaLabel = 'Nehézségi szint – ' + levels[level].name
  $('levels').innerHTML = levels
    .map(
      ({ name }, i) =>
        '<button data-level="' +
        i +
        '" aria-pressed="' +
        (level === i) +
        '">' +
        bars(i) +
        name +
        (level === i ? icon('check') : '') +
        '</button>',
    )
    .join('')
  $('sound').setAttribute('aria-pressed', String(sound))
  setIcon('sound', sound ? 'volume-2' : 'volume-x', sound ? 'Hang kikapcsolása' : 'Hang bekapcsolása')
  clocks()
  history()
  status()
  draw(move)
}

function review(n) {
  if (match.computer) return
  clearSelection()
  match.review = n >= match.history.length ? null : Math.max(0, n)
  render()
}
$('prev').onclick = () => review(index() - 1)
$('next').onclick = () => review(index() + 1)
$('latest').onclick = () => review(match.history.length)
$('moves').onclick = (e) => {
  if (e.target.dataset.index) review(Number(e.target.dataset.index))
}
$('undo').onclick = () => {
  engine.cancel()
  clearSelection()
  if (match.over && match.canUndo) {
    try {
      const previous = JSON.parse(localStorage.getItem(finishedKey))
      if (previous?.date === match.date && previous.moves.join() === match.history.map((m) => m.lan).join())
        localStorage.removeItem(finishedKey)
    } catch {}
  }
  match.undo()
  if (match.timeout) return timeExpired()
  updateScores()
  save()
  render()
}
$('hint').onclick = () => {
  if (online) return
  clearSelection()
  suggesting = true
  status()
  draw()
  engine.choose(
    match.game,
    match.history,
    3,
    (move, fallback) => {
      suggesting = false
      if (fallback) notify('A Stockfish jelenleg nem érhető el.')
      else hint = move
      status()
      draw()
    },
    true, match.hill,
  )
}

function togglePopup(id, button, show) {
  $(id).hidden = !show
  $(button).setAttribute('aria-expanded', String(show))
}
function closePopups() {
  togglePopup('levels', 'level', false)
  togglePopup('viewOptions', 'camera', false)
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('.dropdown')) togglePopup('levels', 'level', false)
  if (!e.target.closest('.tools')) togglePopup('viewOptions', 'camera', false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!$('modal').open && $('viewOptions').hidden && boardView() && !nativeFullscreen()) {
      showFullscreen(false)
      return
    }
    closePopups()
    if (match.review !== null && !$('modal').open) review(match.history.length)
  }
})
$('level').onclick = () => togglePopup('levels', 'level', $('levels').hidden)
$('levels').onclick = (e) => {
  const button = e.target.closest('button')
  if (!button) return
  engine.cancel()
  clearSelection()
  match.options.level = Number(button.dataset.level)
  closePopups()
  save()
  render()
  computerMove()
  $('level').focus()
}
$('camera').onclick = () => {
  $('tilt').value = match.options.tilt
  $('yaw').value = match.options.yaw
  togglePopup('viewOptions', 'camera', $('viewOptions').hidden)
}
for (const option of ['tilt', 'yaw'])
  $(option).oninput = (e) => {
    match.options[option] = Number(e.target.value)
    draw()
    save()
  }
$('defaultView').onclick = () => {
  for (const name of ['tilt', 'yaw']) $(name).value = match.options[name] = defaults[name]
  draw()
  save()
}
$('flip').onclick = () => {
  closePopups()
  match.options.flip = !match.options.flip
  draw()
  save()
}
const root = document.documentElement
const smallScreen = matchMedia('(pointer: coarse), (max-width: 860px), (max-height: 540px)')
const nativeFullscreen = () => document.fullscreenElement || document.webkitFullscreenElement
const boardView = () => root.classList.contains('board-view')
let scrollBeforeBoard
function showFullscreen(full) {
  const focusBoard = full && (smallScreen.matches || !nativeFullscreen())
  if (focusBoard !== boardView()) {
    if (focusBoard) scrollBeforeBoard = window.scrollY
    root.classList.toggle('board-view', focusBoard)
    if (!focusBoard) window.scrollTo(0, scrollBeforeBoard)
  }
  setIcon(
    'fullscreen',
    full ? 'minimize' : 'maximize',
    full ? 'Kilépés a teljes képernyőről' : 'Teljes képernyő',
  )
}
$('fullscreen').onclick = async () => {
  closePopups()
  if (nativeFullscreen()) {
    try {
      if (document.exitFullscreen) await document.exitFullscreen()
      else document.webkitExitFullscreen()
    } catch {
      notify('A kilépéshez használd a böngésző teljes képernyős vezérlőjét.')
    }
    return
  }
  if (boardView()) return showFullscreen(false)

  // iPhone browsers and embedded pages may lack or reject the fullscreen API.
  // In that case the same button expands the board within the visible viewport.
  try {
    if (root.requestFullscreen && document.fullscreenEnabled !== false)
      await root.requestFullscreen({ navigationUI: 'hide' })
    else if (document.webkitFullscreenEnabled) root.webkitRequestFullscreen()
  } catch {}
  showFullscreen(true)
}
const syncFullscreen = () => showFullscreen(!!nativeFullscreen())
document.addEventListener('fullscreenchange', syncFullscreen)
document.addEventListener('webkitfullscreenchange', syncFullscreen)
smallScreen.addEventListener('change', () => {
  if (nativeFullscreen()) syncFullscreen()
})
let muteReminder = false
function moveSound(move) {
  if (match.options.sound) playSound(move, match.options.voice)
  else if (!muteReminder) {
    muteReminder = true
    notify('A játék néma. A felső hangszóróval kapcsolhatod be a hangot.')
  }
}
function enableSound() {
  if (match.options.sound) unlock()
}
document.addEventListener('soundblocked', () =>
  notify('A böngésző blokkolta a hangot. Engedélyezd a webhely hangját.'),
)
for (const event of ['pointerdown', 'pointerup', 'touchend', 'click'])
  document.addEventListener(event, enableSound, { capture: true, passive: true })
document.addEventListener('keydown', enableSound, true)
$('sound').onclick = () => {
  match.options.sound = !match.options.sound
  if (!match.options.sound) stopSounds()
  if (match.options.sound) {
    unlock()
    playSound(null, match.options.voice)
  }
  save()
  render()
}

function modal(title, html) {
  cancelAnalysis()
  closePopups()
  $('modalHeading').textContent = title
  $('modalContent').innerHTML = html
  $('modal').scrollTop = 0
  $('modal').showModal()
  lobby?.sync()
}
$('modal').addEventListener('close', () => {
  if (!$('modal').open) cancelAnalysis()
})
$('close').onclick = () => $('modal').close()
setupAccount({
  modal,
  notify,
  player: () => players.player,
  inRoom: () => !!online,
  edit: () => showProfile(),
})
function openStore(back) {
  return shop(modal, back, players.player, (id) => {
    if (!Object.hasOwn(themes, id)) {
      chooseBackground(id, notify)
      $('modal').close()
      return
    }
    match.options.theme = id
    draw()
    save()
    $('modal').close()
    notify(themes[id].name + ' tábla kiválasztva.')
  })
}
$('arenaShop').onclick = () => openStore()
function showRewards(second = false, back) {
  const who = second ? players.local : players.player
  rewardsPanel({
    player: who,
    icon,
    modal,
    theme: match.options.theme,
    second,
    puzzle: () =>
      dailyPuzzle(
        modal,
        match.options.theme,
        who,
        () => saveProfiles(!second),
        () => showRewards(second, back),
      ),
    apply(id) {
      if (!unlockedBoard(id, who.progress?.stars || 0)) return
      match.options.theme = id
      draw()
      save()
      if (back) return back()
      $('modal').close()
      notify(themes[id].name + ' tábla kiválasztva.')
    },
  })
  if (!second) {
    const returnToRewards = () => showRewards(second, back)
    clubPanels(modal, returnToRewards).rewards()
  }
  if (back) {
    const button = document.createElement('button')
    button.className = 'secondary'
    button.id = 'backProfile'
    button.textContent = 'Vissza a profilhoz'
    button.onclick = back
    $('rewardHub').append(button)
  }
}
$('rewards').onclick = () => showRewards()
if (signedInPlayer()?.arena) {
  const button = document.createElement('button')
  button.id = 'admin'
  button.textContent = 'Admin'
  button.onclick = () => enterAdmin(modal, () => {
    clubPanels(modal, () => $('modal').close()).admin()
    $('modalHeading').textContent = 'Admin · Vezérlőpult'
    $('godMode').onclick = () => godMode(modal, () => render())
  })
  $('actions').append(button)
}
$('learn').onclick = () =>
  learningMenu(
    modal,
    players.player,
    lastFinished(),
    match.options.theme,
    !!match.history.length && !!match.limit && !match.over && (!online || online.ready),
    () => saveProfiles(),
  )
$('modal').onclick = (e) => {
  if (e.target !== $('modal')) return
  const { left, right, top, bottom } = $('modal').getBoundingClientRect()
  if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) $('modal').close()
}
function promote(choices) {
  modal(
    'Gyalogátváltozás',
    '<p>Válassz figurát!</p><div class="options promotion">' +
      choices
        .map(
          (m) =>
            '<button title="' +
            pieceName[m.promotion] +
            '">' +
            sprite({ color: m.color, type: m.promotion }) +
            '</button>',
        )
        .join('') +
      '</div>',
  )
  document.querySelector('.promotion').style.setProperty('--pieces', atlas(currentSets()[choices[0].color]))
  document.querySelectorAll('.promotion button').forEach((el, i) => {
    el.onclick = () => {
      $('modal').close()
      play(choices[i])
    }
  })
}
function actionControls() {
  $('gameActions').hidden =
    match.over || match.review !== null || (online ? !online.ready : !match.history.length)
  const offered = online?.drawBy
  const mine = offered === match.options.side
  const declined = online?.seat.declined === match.history.length
  $('offerDraw').disabled = mine || declined
  $('offerDraw').textContent = mine
    ? 'Ajánlat elküldve'
    : declined
      ? 'Elutasítva'
      : offered
        ? 'Ajánlat megnyitása'
        : 'Döntetlen ajánlása'
  $('offerDraw').classList.toggle('incoming', !!offered && !mine)
}

function finishAction(ending) {
  engine.cancel()
  resetBoardInput()
  match.ending = ending
  recordComputerMove(match, null, notify)
  match.review = null
  const winner = updateScores()
  save()
  render()
  result(winner)
}
function decision(title, text, yes, no, respond) {
  const game = match,
    ply = match.history.length
  modal(
    title,
    `<div id="decision"><p>${text}</p><div class="resultActions">
    <button class="secondary" id="decisionNo">${no}</button>
    <button class="primary" id="decisionYes">${yes}</button></div></div>`,
  )
  for (const name of ['decisionYes', 'decisionNo'])
    $(name).onclick = () => {
      $('modal').close()
      if (game === match && game.history.length === ply && !game.over) respond(name === 'decisionYes')
    }
}
function drawDecision() {
  decision(
    'Döntetlenajánlat',
    online
      ? 'Az ellenfeled döntetlent ajánl. Elfogadod?'
      : colorName[other(match.game.turn())] + ', elfogadod a döntetlent?',
    'Elfogadás',
    'Elutasítás',
    (accept) => {
      if (online) online.action(accept ? 'acceptDraw' : 'rejectDraw')
      else if (accept) finishAction('draw')
    },
  )
}
$('offerDraw').onclick = () => {
  if (online?.drawBy || match.options.mode === 'local') return drawDecision()
  if (online) return online.action('draw')
  // The computer accepts a draw in a materially lost position.
  const values = { p: 1, b: 3, n: 3, r: 5, q: 9, k: 0 }
  const advantage = match.game
    .board()
    .flat()
    .reduce((n, p) => (p ? n + values[p.type] * (p.color === match.options.side ? 1 : -1) : n), 0)
  if (advantage >= 3) finishAction('draw')
  else notify('A gép elutasította a döntetlent.')
}
$('resign').onclick = () => {
  const side = match.options.mode === 'local' ? match.game.turn() : match.options.side
  decision(
    'Feladod a partit?',
    colorName[other(side)] + ' kapja a győzelmet. A feladás végleges.',
    'Feladás',
    'Mégse',
    (yes) => {
      if (!yes) return
      if (online) online.action('resign')
      else finishAction(side)
    },
  )
}

function rematchControls() {
  const available = match.over && (!online || (!online.stopped && online.supportsRematch))
  const waiting = online?.seat.requested
  const label = match.bossId !== undefined ? 'FinalBoss' : journey.active(match) ? 'Karrier folytatása' : waiting
    ? 'Várakozás az ellenfélre…'
    : online?.offered
      ? 'Visszavágó elfogadása'
      : 'Visszavágó'
  for (const button of [$('again'), $('rematch')]) {
    if (!button) continue
    button.hidden = !available
    button.disabled = !!waiting || !!(online && !online.ready)
    button.innerHTML = icon('rotate-ccw') + label
  }
  $('new').className = available ? 'secondary' : 'primary'
  if ($('offerStatus')) {
    $('offerStatus').textContent = online?.seat.size
      ? ''
      : online?.stopped
        ? roomStatus[online.status]
        : online && !online.ready
          ? roomStatus[online.status]
          : !available
            ? 'A visszavágóhoz mindketten frissítsétek az oldalt.'
            : waiting
              ? 'Elküldtük a visszavágó kérését.'
              : online?.offered
                ? 'Az ellenfeled visszavágót kér.'
                : match.bossId !== undefined ? 'Válassz újra főellenséget!' : 'A visszavágón színt cseréltek, és az órák újraindulnak.'
  }
}

function startRematch(next) {
  engine.cancel()
  $('modal').close()
  resetBoardInput()
  match = next
  save()
  render()
  computerMove()
  window.scrollTo(0, 0)
}
function rematch() {
  if (!match.over) return
  if (online) return online.requestRematch()
  if (match.bossId !== undefined) return showBosses()
  if(journey.active(match)) return showCareer()
  startRematch(match.rematch())
}
$('again').onclick = rematch

function standings() {
  const rows = ['player', 'opponent'].map((id) => {
    const root = $(id)
    const row = document.createElement('div')
    const color = id === 'player' ? match.options.side : other(match.options.side)
    if (match.winner === color) row.innerHTML = icon('crown')
    row.prepend(
      root.querySelector('.portrait').cloneNode(true),
      root.querySelector('.identity').cloneNode(true),
    )
    const own = id === 'player'
    const bot = !own && match.options.mode === 'computer'
    const points = own
      ? players.player.rating
      : bot
        ? engineRatings[match.options.level]
        : online
          ? online.remoteProfile?.rating
          : players.local.rating
    if (points !== undefined) {
      const text = document.createElement('span')
      const delta = own ? match.ratingDelta : -match.ratingDelta
      text.className = 'ratingText'
      text.textContent =
        (bot ? 'Becsült erősség ' : 'Élő ') +
        points +
        (bot || !delta || (online && !own) ? '' : ' (' + (delta > 0 ? '+' : '') + delta + ')')
      row.querySelector('.identity').append(text)
    }
    row.append(root.querySelector('.color').cloneNode(true))
    return row
  })
  $('standings').replaceChildren(...rows)
}

async function result(winner) {
  const celebrate =
    match.game.isCheckmate() && !match.timeout && match.options.mateEffect && !reducedMotion.matches
  if (celebrate) {
    const finished = match
    const luxury = winner === players.player && currentAccount()?.rewards?.specials?.mate
    const animation = luxury || (winner === players.player && signedInPlayer()?.arena &&
      currentAccount().rewards.royal?.eclipse !== false ? 'solarEclipse' : selectedMate(players.player))
    if (animation) {
      const king = match.game.board().flat().find(p => p?.type === 'k' && p.color === match.game.turn())
      const stones = animation === 'medusaStone' ? match.game.board().flat()
        .filter(p=>p?.color === match.game.turn()).map(p=>({...board.center(p.square),type:p.type})) : []
      await playMate(animation, king && board.center(king.square), stones, animation === 'chronos' ? board.snapshot() : null)
    } else {
      const flash = document.createElement('dialog')
      flash.id = 'mateFlash'
      flash.ariaLabel = 'Sakk-matt!'
      document.body.append(flash)
      flash.showModal()
      await Promise.race([
        new Promise((resolve) => flash.addEventListener('animationend', resolve, { once: true })),
        new Promise((resolve) => setTimeout(resolve, 750)),
      ])
      flash.close()
      flash.remove()
    }
    if (finished !== match || !match.game.isCheckmate()) return
  }
  const title =
    match.ending && match.ending !== 'draw'
      ? 'Feladás'
      : match.timeout
        ? 'Lejárt az idő!'
        : match.hillWin ? 'Király a hegyen!' : match.game.isCheckmate()
          ? 'Sakk-matt!'
          : 'Döntetlen'
  modal(
    title,
    `
    ${celebrate ? mateCelebration(icon) : ''}
    <p>${match.result().replace('Matt! ', '')}</p>
    <div id="standings"></div><div class="competitionInfo" id="cupSummary"></div>
    ${journey.active(match)?`<p>Karrier · ${journey.state.wins===10?'Világbajnok lettél!':journey.state.wins+'/10 győzelem'}</p>`:''}
    ${unlockNotice(winner)}
    ${matchReward(match, icon)}
    <button id="analyze" class="secondary">${icon('book')}Elemzés és lépéspontosság</button>
    <p class="note" role="status" id="offerStatus"></p>
    <button class="primary" id="rematch">Visszavágó</button>
    <div class="resultActions">
      <button id="reviewGame" class="secondary">Táblanézet</button>
      <button class="secondary" id="restart">${online?.seat.ticket ? 'Kilépés a partiból' : online ? 'Kilépés a szobából' : 'Új játék'}</button>
    </div>`,
  )
  if (winner === players.player && signedInPlayer()?.arena && currentAccount().rewards.victoryText) {
    const note=document.createElement('p')
    note.className='royalLetter'
    note.textContent='♛ '+currentAccount().rewards.victoryText
    $('modalContent').prepend(note)
  }
  if (winner === players.player) celebrateWin(currentAccount()?.rewards?.effect)
  standings()
  competitionSummary(online, $('cupSummary'))
  $('analyze').hidden = !match.history.length
  rematchControls()
  $('analyze').onclick = () => requestAnalysis(modal, match, match.options.theme)
  $('rematch').onclick = rematch
  $('reviewGame').onclick = $('close').onclick
  $('restart').onclick = online ? confirmLeave : newGame
}
const roomStatus = {
  connecting: 'Kapcsolódás…',
  waiting: 'Várakozás az ellenfélre…',
  joining: 'Szoba keresése…',
  missing: 'A szoba nem található',
  ready: 'Az ellenfél csatlakozott',
  reconnecting: 'Újracsatlakozás…',
  offline: 'Nincs kapcsolat. Újrapróbálkozás…',
  full: 'A szoba már megtelt',
  conflict: 'A két állás eltér. Új játszma szükséges.',
  left: 'Az ellenfél kilépett',
  error: 'Nem sikerült kapcsolódni',
}

function timeSelection() {
  const options = timeControls.map((minutes) => {
    const selected = match.options.minutes === minutes ? ' selected' : ''
    return (
      '<option value="' +
      minutes +
      '"' +
      selected +
      '>' +
      (minutes ? minutes + ' perc / játékos' : 'Időkorlát nélkül') +
      '</option>'
    )
  })
  return '<label>Gondolkodási idő<select name="minutes">' + options.join('') + '</select></label>'
}

function onlineSetup() {
  if (!globalThis.crypto?.subtle) {
    modal(
      'Online privát játék',
      '<p>A biztonságos kapcsolathoz nyisd meg a játékot HTTPS-címen, friss böngészővel.</p>',
    )
    return
  }
  modal(
    'Online privát játék',
    `
    <form id="createRoom">
      <label>A te színed
        <select name="side">
          <option value="w">Világos</option>
          <option value="b">Sötét</option>
          <option value="random">Véletlenszerű</option>
        </select>
      </label>
      ${timeSelection()}
      <button class="primary">${icon('plus')}Szoba létrehozása</button>
    </form>
    <div class="divider">vagy</div>
    <form id="joinRoom">
      <label for="roomCode">Szobakód</label>
      <input id="roomCode" type="text" placeholder="ABCD-2345" maxlength="14" autocomplete="off"
        spellcheck="false" autocapitalize="characters" required>
      <button class="secondary">${icon('users-round')}Csatlakozás kóddal</button>
    </form>
    <p class="note">A szobakódot csak a játékostársaddal oszd meg. Látni fogja a játékosnevedet, a profilképedet, a mérlegedet és az Élő-pontszámodat. A titkosított üzeneteket az EMQX és szükség esetén a HiveMQ továbbítja.</p>
    <div role="alert" id="roomError"></div>`,
  )
  $('createRoom').onsubmit = (e) => {
    e.preventDefault()
    const side = e.target.elements.side.value
    startRoom(true, generateCode(), side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side)
  }
  $('joinRoom').onsubmit = (e) => {
    e.preventDefault()
    const code = parseCode($('roomCode').value)
    if (!code) {
      $('roomError').textContent = 'Írd be a 8 karakteres kódot. A kódban nincs 0, 1, I vagy O.'
      $('roomCode').focus()
      return
    }
    startRoom(false, code, 'b')
  }
}

async function startRoom(host, code, side) {
  const panel = $('createRoom')
  const minutes = Number(panel.elements.minutes.value)
  $('createRoom').querySelector('button').disabled = $('joinRoom').querySelector('button').disabled = true
  let keys
  try {
    keys = await identity()
  } catch {
    if (panel.isConnected) {
      $('roomError').textContent = 'A titkosított kapcsolat nem érhető el ebben a böngészőben.'
      $('createRoom').querySelector('button').disabled = $('joinRoom').querySelector('button').disabled =
        false
    }
    return
  }
  if (!panel.isConnected || !$('modal').open || online) return
  save()
  const game = new Match()
  game.options = { ...match.options, mode: 'online', side, minutes, flip: side === 'b' }
  connectRoom(game, { ...keys, host, code, peer: null })
  showRoom()
  window.scrollTo(0, 0)
}

function connectRoom(game, seat) {
  engine.cancel()
  engine.dispose()
  resetBoardInput()
  match = game
  const Room = seat.managed ? CompetitionGame : OnlineGame
  const room = new Room(match, seat, (move, event) => {
    if (room !== online) return
    if (event === 'complete') {
      if (seat.managed && signedInPlayer())
        refreshRewards().catch(() => notify('A jutalmakat a Jutalmak menüben frissítheted.'))
      engine.cancel()
      resetBoardInput()
      if (move) moveSound(move)
      match.review = null
      const winner = updateScores()
      save()
      render(move)
      result(winner)
      return
    }
    if (event === 'draw') {
      save()
      render()
      if (room.drawBy === other(match.options.side)) drawDecision()
      else if (room.drawBy) notify('Döntetlenajánlat elküldve.')
      else notify('A döntetlenajánlatot elutasították.')
      return
    }
    if (event === 'competition') {
      if ($('modal').open && $('roomInfo') && room.ready) $('modal').close()
      save()
      render()
      competitionSummary(room, $('cupSummary'))
      return
    }
    if (event === 'private') {
      save()
      render()
      $('hideStream')?.remove()
      notify('A parti már nem nézhető.')
      return
    }
    if (event === 'profile') {
      renderPlayers()
      return draw()
    }
    if (event === 'rematch') return startRematch(room.match)
    if (event === 'offer') {
      save()
      rematchControls()
      if (room.offered && !$('modal').open) notify('Az ellenfeled visszavágót kér.')
      return
    }
    if (event === 'timeout') return timeExpired()
    if (move) {
      clearSelection()
      afterMove(move)
      return
    }
    if (!room.ready) clearSelection()
    if ($('modal').open && $('roomInfo')) {
      if (room.ready) $('modal').close()
      else showRoom()
    } else if (room.stopped && !match.over) {
      if ($('modal').open) $('modal').close()
      showRoom()
    }
    save()
    render()
  })
  online = room
  room.setProfile(players.player)
  save()
  render()
  room.start()
}

function resumeRoom() {
  try {
    const saved = JSON.parse(localStorage.getItem(roomKey))
    if (!saved) return false
    const { seat, game } = saved
    const validRoom = seat.ticket
      ? /^[\w-]{43}$/.test(seat.ticket) && (!!seat.peer || seat.managed)
      : typeof seat.code === 'string' && parseCode(seat.code) === seat.code
    if (game.options.mode !== 'online' || !validRoom || (!seat.managed && (!seat.key || !seat.id)))
      return false
    connectRoom(new Match(game), seat)
    if (!seat.peer && !seat.managed) showRoom()
    return true
  } catch {
    return false
  }
}

function showRoom() {
  const { status, seat, stopped } = online
  if (seat.ticket) {
    modal(
      seat.managed ? (seat.size ? 'Verseny' : 'Gyors játék') : 'Online játék',
      `<div id="roomInfo"><p role="status">${roomStatus[status]}</p></div><div id="cupRoom" class="competitionInfo"></div>
      ${seat.share && !stopped ? '<button class="secondary" id="hideStream">Nézők kikapcsolása</button>' : ''}
      <button class="secondary" id="cancelRoom">${stopped ? 'Vissza a játékhoz' : 'Kilépés a partiból'}</button>`,
    )
    competitionSummary(online, $('cupRoom'))
    if ($('hideStream')) $('hideStream').onclick = () => online.channel?.hide()
    $('cancelRoom').onclick = confirmLeave
    return
  }
  const copy = seat.host && !seat.peer && !stopped
  const retry = ['full', 'missing', 'error'].includes(status)
  const cancel = stopped ? 'Vissza a játékhoz' : seat.host ? 'Szoba bezárása' : 'Csatlakozás megszakítása'
  modal(
    'Online privát játék',
    `
    <div id="roomInfo">
      <span>Szobakód</span>
      <strong id="inviteCode">${displayCode(seat.code)}</strong>
      <p role="status">${roomStatus[status]}</p>
    </div>
    ${copy ? '<p>A társad válassza az <b>Online privát játék</b> menüt a saját eszközén, írja be ezt a kódot, majd nyomja meg a <b>Csatlakozás kóddal</b> gombot.</p><button class="primary" id="copyCode">Kód másolása</button>' : ''}
    ${retry ? '<button class="primary" id="retryRoom">Másik kód megadása</button>' : ''}
    ${stopped || !seat.peer ? '<button class="secondary" id="cancelRoom">' + cancel + '</button>' : ''}
    `,
  )
  if ($('copyCode'))
    $('copyCode').onclick = async (e) => {
      const button = e.currentTarget
      try {
        await navigator.clipboard.writeText(seat.code)
        button.textContent = 'Kód kimásolva'
      } catch {
        if (!$('inviteCode')) return
        const range = document.createRange()
        range.selectNodeContents($('inviteCode'))
        const selection = window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
        button.textContent = 'Másold ki a kijelölt kódot'
      }
    }
  if ($('cancelRoom')) $('cancelRoom').onclick = leaveRoom
  if ($('retryRoom'))
    $('retryRoom').onclick = () => {
      leaveRoom()
      onlineSetup()
      $('roomCode').focus()
    }
}

function confirmLeave() {
  if (
    online.seat.managed &&
    !online.stopped &&
    (!match.over || ['advance', 'replay'].includes(online.board?.stage))
  ) {
    decisionLeave()
    return
  }
  if (!online.seat.peer || online.stopped || match.over) return leaveRoom()
  modal(
    online.seat.ticket ? 'Kilépsz a partiból?' : 'Kilépsz a szobából?',
    '<p>A közös játszma véget ér. Visszatérhetsz a korábbi játékodhoz.</p><button class="secondary" id="stay">Folytatás</button><button class="primary" id="leave">Kilépés</button>',
  )
  $('stay').onclick = $('close').onclick
  $('leave').onclick = leaveRoom
}

function decisionLeave() {
  modal(
    'Biztosan kilépsz?',
    `<p>${match.over ? 'A versenyt ezzel befejezed.' : 'Kilépéskor feladod a partit, az ellenfeled nyer.'}</p>
  <button class="secondary" id="stay">Folytatás</button><button class="primary" id="leave">Kilépés</button>`,
  )
  $('stay').onclick = $('close').onclick
  $('leave').onclick = () => {
    if (!match.over && online.ready) {
      online.action('resign')
      $('modal').close()
    } else leaveRoom()
  }
}

function leaveRoom() {
  $('modal').close()
  online.stop(true)
  online = null
  try {
    localStorage.removeItem(roomKey)
  } catch {}
  resetBoardInput()
  match = restore()
  render()
  computerMove()
}

lobby = setupLobby({
  modal,
  icon,
  timeSelection,
  preference: scoped('sakkarena.invites.v1'),
  player: () => players.player,
  inGame: () => !!online,
  busy: () => !!match.history.length && !match.over,
  privateGame: onlineSetup,
  start(seat, minutes) {
    save()
    const game = new Match()
    const side = seat.host ? 'w' : 'b'
    game.options = { ...match.options, mode: 'online', side, minutes, flip: side === 'b' }
    connectRoom(game, seat)
    showRoom()
    window.scrollTo(0, 0)
  },
})
$('playersOnline').onclick = () => (online ? showRoom() : lobby.show())
$('online').onclick = () => (online ? showRoom() : onlineSetup())
$('room').onclick = showRoom

function newGame() {
  const { mode, level, side } = match.options
  modal(
    'Új játék',
    '<form id="setup"><label>Játékmód<select name="mode">' +
      '<option value="computer">Gép ellen</option><option value="local">Két játékos egy eszközön</option><option value="public">Online játék</option><option value="online">Online privát játék</option></select></label>' +
      '<label id="difficulty">Nehézségi szint<select name="level">' +
      levels.map(({ name }, i) => '<option value="' + i + '">' + name + '</option>').join('') +
      '</select></label><label id="sideLabel"><span></span><select name="side">' +
      '<option value="w">Világos</option><option value="b">Sötét</option><option value="random">Véletlenszerű</option></select></label>' +
      timeSelection() +
      (match.history.length && !match.over
        ? '<p class="note">Az új játék indításával a mostani játszma véget ér.</p>'
        : '') +
      '<button class="primary">' +
      icon('play') +
      'Játék indítása</button></form>',
  )
  const setup = $('setup'),
    fields = setup.elements
  fields.mode.value = mode
  fields.level.value = level
  fields.side.value = side
  fields.mode.onchange = () => {
    if (fields.mode.value === 'public') return lobby.show()
    if (fields.mode.value === 'online') return onlineSetup()
    const local = fields.mode.value === 'local'
    $('difficulty').hidden = local
    $('sideLabel').firstElementChild.textContent = local ? 'Az első játékos színe' : 'A te színed'
  }
  fields.mode.onchange()
  setup.onsubmit = (e) => {
    e.preventDefault()
    engine.cancel()
    engine.dispose()
    resetBoardInput()
    const options = {
      ...match.options,
      mode: fields.mode.value,
      level: Number(fields.level.value),
      minutes: Number(fields.minutes.value),
      side: fields.side.value,
    }
    if (options.side === 'random') options.side = Math.random() < 0.5 ? 'w' : 'b'
    options.flip = options.side === 'b'
    match = new Match()
    match.options = options
    $('modal').close()
    save()
    render()
    computerMove()
    window.scrollTo(0, 0)
  }
}
$('new').onclick = () => (online ? confirmLeave() : newGame())
$('settings').onclick = () => {
  const options = {
    sound: 'Lépéshang bekapcsolva',
    labels: 'Mezők jelölése',
    highlights: 'Lehetséges lépések',
    animate: 'Lépésanimációk',
    mateEffect: 'Mattanimáció',
  }
  const swatches = Object.entries(themes)
    .filter(([, theme]) => !theme.owner || signedInPlayer()?.arena)
    .map(
      ([id, theme]) => `
    <label>
      <input type="radio" name="theme" value="${id}" ${match.options.theme === id ? 'checked' : ''}
        style="--light:${theme.light}; --dark:${theme.dark}" ${unlockedBoard(id, boardStars(), currentAccount()?.rewards?.items, signedInPlayer()?.arena, cityWins(players.player, currentAccount()?.rewards)) ? '' : 'disabled'}>
      <span>${theme.name}${theme.price ? '<small>ChessShop</small>' : theme.stars ? '<small>' + theme.stars + ' ★</small>' : ''}</span>${icon('check')}
    </label>`,
    )
    .join('')
  modal(
    'Beállítások',
    '<button type="button" class="openSets" id="openSets"></button>' +
      '<div id="cosmetics"></div>' +
      '<fieldset id="backgrounds"><legend>Háttér</legend></fieldset>' +
      '<fieldset id="boardThemes"><legend>Tábla színe</legend>' +
      swatches +
      '</fieldset>' +
      '<div class="soundPicker"><label>Lépéshang<select id="voice">' +
      Object.entries(voices)
        .map(
          ([v, label]) =>
            '<option value="' +
            v +
            '" ' +
            (match.options.voice === v ? 'selected' : '') +
            '>' +
            label +
            '</option>',
        )
        .join('') +
      '</select></label><button type="button" class="secondary" id="sampleSound" aria-label="Hang kipróbálása">' +
      icon('volume-2') +
      'Próba</button></div><div id="soundFeedback" role="status"></div>' +
      Object.entries(options)
        .map(
          ([key, label]) =>
            '<label class="switch">' +
            label +
            '<input type="checkbox" data-option="' +
            key +
            '"' +
            (match.options[key] ? ' checked' : '') +
            '></label>',
        )
        .join('') +
      '<button class="secondary" id="myProfile">' +
      icon('user-round') +
      'Saját profil</button>' +
      '<button class="secondary" id="export"' +
      (match.history.length ? '' : ' disabled') +
      '>' +
      icon('download') +
      'Játszma mentése (PGN)</button>',
  )
  cursorPicker?.($('openSets'))
  studio?.menu($('openSets'), draw)
  cosmetics($('cosmetics'), players.player, notify)
  backgroundPicker($('backgrounds'), icon('check'), notify)
  setupCollection()
  $('myProfile').onclick = () => showProfile()
  $('sampleSound').onclick = async () => {
    if (!match.options.sound) {
      match.options.sound = true
      document.querySelector('[data-option=sound]').checked = true
      save()
      render()
    }
    unlock()
    const feedback = $('soundFeedback')
    const ok = await playSound(null, match.options.voice)
    if (feedback && match.options.sound)
      feedback.textContent = ok
        ? 'A lejátszás elindult. Ha nincs hang, ellenőrizd a böngészőlap némítását és a rendszer hangerőkeverőjét.'
        : 'Nem indult el a hang. Engedélyezd a hangot a böngésző webhelybeállításaiban.'
  }
  $('voice').onchange = () => {
    match.options.voice = $('voice').value
    match.options.voicePicked = true
    $('sampleSound').click()
    save()
  }
  $('boardThemes').onchange = (event) => {
    if (
      !unlockedBoard(
        event.target.value,
        boardStars(),
        currentAccount()?.rewards?.items,
        signedInPlayer()?.arena,
        cityWins(players.player, currentAccount()?.rewards),
      )
    )
      return
    match.options.theme = event.target.value
    draw()
    save()
  }
  document.querySelectorAll('[data-option]').forEach(
    (element) =>
      (element.onchange = () => {
        match.options[element.dataset.option] = element.checked
        if (element.dataset.option === 'sound') {
          if (element.checked) $('sampleSound').click()
          else {
            stopSounds()
            $('soundFeedback').textContent = 'A lépéshang ki van kapcsolva.'
          }
          render()
        }
        draw()
        save()
      }),
  )
  $('export').onclick = () => {
    const { game, options } = match
    const name = (color) => {
      const own = options.side === color
      if (!own && options.mode === 'computer') return bosses[match.bossId]?.name || 'Számítógép / ' + levels[options.level].name
      return $(own ? 'player' : 'opponent')
        .querySelector('h2')
        .textContent.replace(/["\\]/g, '')
    }
    const winner = match.winner
    const result = !match.over ? '*' : winner === 'w' ? '1-0' : winner === 'b' ? '0-1' : '1/2-1/2'
    game.setHeader('TimeControl', match.limit ? String(match.limit / 1000) : '-')
    if (match.timeout) game.setHeader('Termination', 'time forfeit')
    game.setHeader('Event', 'SakkArena')
    game.setHeader('Date', match.date)
    game.setHeader('White', name('w'))
    game.setHeader('Black', name('b'))
    game.setHeader('Result', result)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([game.pgn()], { type: 'application/x-chess-pgn' }))
    link.download = 'SakkArena.pgn'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
}
$('help').onclick = () =>
  modal(
    'Hogyan játssz?',
    '<p>A <b>Tanulás</b> menüben naponta új mattfeladvány vár. Az <b>Elemzés kérése</b> gombbal nézheted át az utolsó befejezett partit. A <b>Javaslat</b> megmutatja a Stockfish lépését. Az Élő-pontszám játékbeli becslés.</p>' +
      '<p>A <b>serleg</b> alatt találod a napi küldetéseket, a trófeáidat és az Élő-grafikont. Csillagokkal új táblákat oldhatsz fel. A Beállításokban lépéshangot választhatsz, és kikapcsolhatod a mattanimációt.</p>' +
      '<p>A <b>profilképedre</b> koppintva nevet, képet és bábukészletet választhatsz. Fa bábukkal indulsz, 10 győzelem után bronzot kapsz. A bábukészleteknél a többi jutalmat is láthatod. Egy eszközön a második játékosnak is külön profilja van.</p>' +
      '<p>A <b>Visszavágó</b> új partit indít fordított színekkel és ugyanannyi kezdőidővel. Online a másik játékosnak is el kell fogadnia a kérést.</p>' +
      '<p>Az <b>Online játékosok</b> listáján válassz időt, majd hívd ki a másik játékost. A lista megnyitásáig vendégnéven látszol. A kihívásokat a listában kapcsolhatod ki.</p>' +
      '<p>Az <b>Élő játszmák</b> listában csak akkor látszik a parti, ha mindketten engeditek a nézőket. Az <b>Online játék</b> gombbal bármelyikőtök kikapcsolhatja a közvetítést.</p>' +
      '<p>Az <b>Online privát játék</b> gombbal hozz létre egy szobát. A másik játékos a saját eszközén ugyanitt írhatja be a szobakódot. Online játszmában nincs tipp vagy visszavonás.</p>' +
      '<p>Válassz ki egy bábut, majd a célmezőt, vagy húzd oda a figurát. Billentyűzettel a nyilakat és az Entert használd.</p>' +
      '<p>Telefonon a tábla alatti <b>négy sarok</b> ikonra koppintva nagyíthatod ki a játékteret. Ugyanott tudsz visszaváltani. Fekvő helyzetben az órák és a gombok a tábla mellé kerülnek.</p>' +
      '<p>A pontok a szabad célmezőket, a karikák az ütéseket jelzik. Sáncoláshoz lépj a királlyal két mezőt a bástya felé. A gyalog az utolsó sorban átváltozhat.</p>' +
      '<p>A <b>Tipp</b> megmutat egy javasolt lépést. A <b>Vissza</b> a gép válaszát is visszavonja. A lépéslistával korábbi állásokat nézhetsz meg.</p>' +
      '<p>A <b>sakkóra</b> az első lépés után indul, és mindig a soron következő játékos idejét számolja. Az aranyszínű óra jár, az utolsó 30 másodpercben pirosra vált. Új játék vagy szoba indításakor időkorlát nélkül is játszhatsz. A böngésző automatikusan menti a játszmát.</p>' +
      '<p class="note"><details><summary>Háttérfotók és licencek</summary>WebP-re konvertált, átméretezett fotók, vágott előnézetekkel.<br><a href="https://images.unsplash.com/photo-1470770841072-f978cf4d019e">Alkony</a> · Unsplash<br><a href="https://images.unsplash.com/photo-1531366936337-7c912a4589a7">Északi fény</a> · Unsplash<br><a href="https://images.unsplash.com/photo-1483729558449-99ef09a8c325">Brazília</a> · Unsplash<br><a href="https://commons.wikimedia.org/wiki/File:Pyramids_of_the_Giza_Necropolis.jpg">Egyiptom</a> · KennyOMG · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a><br><a href="https://commons.wikimedia.org/wiki/File:Schloss_Neuschwanstein_%2845_mm%29.jpg">Kastély</a> · AuHaidhausen · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a><br><a href="https://commons.wikimedia.org/wiki/File:Levi_-_panoramio.jpg">Lappföld</a> · Oleg Krivolapov · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a><br><a href="https://commons.wikimedia.org/wiki/File:Elizabeth_Tower_and_the_north_front_of_the_Palace_of_Westminster%2C_London.jpg">London</a> · Christian David · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a><br><a href="https://commons.wikimedia.org/wiki/File:Fachada_de_la_Sagrada_Familia_-_2026_-_a.jpg">Sagrada Família</a> · ProtoplasmaKid · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a><br><a href="https://images.unsplash.com/photo-1489447068241-b3490214e879">Niagara</a> · Unsplash<br><a href="https://commons.wikimedia.org/wiki/File:Taj_Mahal_%28Edited%29.jpeg">Mennyei palota</a> · Yann, Jim Carter · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a><br><a href="https://images.unsplash.com/photo-1502602898657-3e91760cbb34">Párizs</a> · Unsplash<br><a href="https://images.unsplash.com/photo-1507525428034-b723cf961d3e">Tengerpart</a> · Unsplash<br><a href="https://images.unsplash.com/photo-1514890547357-a9ee288728e0">Velence</a> · Unsplash<br><a href="https://images.unsplash.com/photo-1462331940025-496dfbfc7564">Világűr</a> · Unsplash<br><a href="https://science.nasa.gov/photojournal/the-day-the-earth-smiled/">Univerzum</a> · NASA/JPL-Caltech/SSI, Cassini PIA17172<br></details>Argentína · <a href="https://commons.wikimedia.org/wiki/File:Fitz_Roy_wiki.jpg">Fitz Roy wiki – Dropus</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> (WebP, átméretezett előnézet). Amszterdam · <a href="https://images.unsplash.com/photo-1534351590666-13e3e96b5017">Unsplash</a>.</p>' +
      '<p class="note">Sakkmotorok · chess.js és <a href="https://github.com/nmrugg/stockfish.js/tree/3f5d4d17bee569cbec41d5f6abed23717eb17c01" target="_blank" rel="noopener">Stockfish 18</a> (<a href="./vendor/stockfish/Copying.txt" target="_blank">GPLv3</a>)</p>',
  )

const canvas = $('board')
if (canvas.getContext('webgl2', { alpha: true, antialias: true })) {
  board = createBoard(canvas)
  resetCursor = input(board, {
    click,
    select,
    legal: isLegal,
    canDrag: (square) => !!square && canPlay() && match.game.get(square)?.color === match.game.turn(),
    mark: (type, square) => {
      if ((type === 'focus' ? focus : hover) === square) return
      if (type === 'focus') focus = square
      else hover = square
      draw()
    },
    flipped: () => match.options.flip,
    piece: (square) => match.position.get(square),
  })
} else board = flatBoard(click)

function updateClock() {
  if (online?.seat.managed) {
    if (online.ready && !match.over) {
      const side = match.game.turn(),
        now = performance.now()
      match.times[side] = Math.min(match.limit - 1, match.times[side] + Math.max(0, now - match.started))
      match.started = now
      clocks()
    }
    return
  }
  if (!match.history.length || match.over || (online && !online.ready)) return
  if (match.tick()) return timeExpired()
  clocks()
}
setInterval(updateClock, 200)
document.addEventListener('visibilitychange', () => {
  updateClock()
  if (document.hidden) save()
  else online?.heartbeat()
})
window.addEventListener('pagehide', () => {
  updateClock()
  save()
})
if (!resumeRoom()) {
  render()
  computerMove()
}

function startAcademy(bossId, randomId, level, hill = false) {
  if (online) return notify('Előbb lépj ki az online szobából.')
  if (!match.over && match.history.length && !confirm(tr('Lecseréled a folyamatban lévő partit?'))) return
  const game = new Match()
  game.options = { ...match.options, mode: 'computer', side: 'w', flip: false, minutes: 0, level }
  if (hill) game.hill = true
  game.bossId = bossId
  game.randomId = randomId
  game.game = positionFor(randomId)
  startRematch(game)
}

function showBosses() {
  if (online) return notify('Előbb lépj ki az online szobából.')
  const account = currentAccount()
  const won = account?.rewards?.bossWins || []
  modal('FinalBoss', `<p>Válassz főellenséget! Világossal játszol, időkorlát nélkül.</p>
    <p class="note">${account ? 'Minden főellenség ellen az első mattért jár a ládajutalom.' : 'Vendégként is játszhatsz. A ládajutalomhoz a parti előtt jelentkezz be.'}</p>
    <div class="bossList">${bosses.map((boss,i) => `
      <button data-boss="${i}" style="--boss:url(assets/sets/${boss.set}.webp)">
        <i></i><span><strong>${boss.name}</strong><small>${levels[boss.level].name}</small></span>
        <b>${match.bossId === i && !match.over ? 'Folytatás' : won.includes(i) ? '✓ Legyőzve' : '+' + boss.chests + ' láda'}</b>
      </button>`).join('')}</div>`)
  document.querySelectorAll('[data-boss]').forEach(button => button.onclick = () => {
    const id = Number(button.dataset.boss)
    if (match.bossId === id && !match.over) return $('modal').close()
    startAcademy(id, undefined, bosses[id].level)
  })
}

function showRandom() {
  if (online) return notify('Előbb lépj ki az online szobából.')
  const id = Math.floor(Math.random() * 960)
  const symbols = { R:'♖', N:'♘', B:'♗', K:'♔', Q:'♕' }
  modal('RandomSakk', `<section class="careerPanel">
    <strong>Sakk960 · #${id}</strong>
    <div class="randomRank">${[...backRank(id)].map(p => '<span>'+symbols[p]+'</span>').join('')}</div>
    <p>Mindkét oldal ugyanabban a kisorsolt sorrendben kezd. Világossal játszol a gép ellen, időkorlát nélkül.</p>
    <p>Sáncoláshoz koppints a királyra, majd a saját bástyádra. A király a g vagy a c oszlopra kerül.</p>
    <label>Nehézség<select id="randomLevel">${levels.map((l,i) => `<option value="${i}" ${i===match.options.level?'selected':''}>${l.name}</option>`).join('')}</select></label>
    <button class="primary" id="randomStart">Parti indítása</button>
    <button class="secondary" id="randomDraw">Új sorsolás</button>
  </section>`)
  $('randomDraw').onclick = showRandom
  $('randomStart').onclick = () => startAcademy(undefined, id, Number($('randomLevel').value))
}

function showCareer() {
  if(online) return notify('Előbb lépj ki az online szobából.')
  const {wins,games,level}=journey.state
  const playing=journey.active(match)&&!match.over
  const bot=playing?journey.state:nextRobot(wins===10?0:wins,level)
  modal('Karrier mód',`<section class="careerPanel">
    <strong>${stages[wins] || '♛ Világbajnok'}</strong>
    <p>${wins}/10 győzelem · ${games} befejezett parti</p>
    <progress max="10" value="${wins}"></progress>
    <h3>${bot.name} · ${levels[bot.level].name}</h3>
    <p>Győzz tízszer a robotok ellen! Minden parti után változik az ellenfél erőssége. Vereséggel és döntetlennel nem veszítesz szintet.</p>
    <small>Világossal játszol, időkorlát nélkül. A haladásod ebben a böngészőben marad meg.</small>
    <button class="primary" id="careerStart">${playing?'Vissza a partihoz':wins===10?'Új karrier indítása':'Parti indítása'}</button>
  </section>`)
  $('careerStart').onclick=()=>{
    if(playing)return $('modal').close()
    if(!match.over && match.history.length && !confirm('Lecseréled a folyamatban lévő partit a karrierpartira?'))return
    const game=new Match()
    game.options={...match.options}
    journey.begin(game)
    startRematch(game)
  }
}
function earnRewards(tab = 0) {
  const tabs = ['Kincsek', 'Kirakósok', 'Jutalmazási rendszer']
  function panel(title, content) {
    modal('Szerezhető jutalmak', `<div class="earnTabs" role="group" aria-label="Szerezhető jutalmak">
      ${tabs.map((label, i) => `<button aria-pressed="${i === tab}">${label}</button>`).join('')}
    </div>${content}`)
    document.querySelectorAll('.earnTabs button').forEach((button, i) => {
      button.onclick = () => { if (i !== tab) earnRewards(i) }
    })
  }
  if (tab === 0) return openTreasury(panel, players.player)
  hub(panel, players.player, () => earnRewards(), tab === 1 ? 8 : 6)
}
saveGame(lastFinished())
navigation({
  archive: () => showHistory(modal,match.options.theme),
  earnRewards,
  language: () => languagePanel(modal),
  editProfile: () => showProfile(),
  career:showCareer,
  finalBoss:showBosses,
  randomSakk:showRandom,
  hill: () => {
    modal('Király a hegyen', `<section class="careerPanel">
      <p>Vidd a királyodat a négy aranyszínű mező egyikére (d4, e4, d5, e5), vagy adj mattot! Sakkba lépni tilos. A gép is nyerhet a középen.</p>
      <p>Világossal játszol, időkorlát nélkül.</p>
      <label>Nehézség<select id="hillLevel">${levels.map((l,i)=>`<option value="${i}" ${i===match.options.level?'selected':''}>${l.name}</option>`).join('')}</select></label>
      <button class="primary" id="hillStart">Parti indítása</button></section>`)
    $('hillStart').onclick = () => startAcademy(undefined,undefined,Number($('hillLevel').value),true)
  },
  icon,
  player: players.player,
  statistics: () => statisticsPanel(players.player, modal),
  live: () => lobby.showLive(),
  monthly: () => {
    modal('Havi kihívások', '<section id="monthTasks"></section>')
    seasonPanel($('monthTasks'), true)
  },
  club: (tab) => hub(modal, players.player, () => $('modal').close(), tab),
  async store(selector) {
    const opening = openStore()
    const root = $('shop')
    await opening
    if (!root?.isConnected) return
    root.querySelector(selector)?.scrollIntoView({ block: 'start' })
    if (selector === '.redeem') root.querySelector('.redeem input')?.focus()
  },
})
startNotices(() => match.options.sound)
if (!online && (!match.history.length || match.over)) window.offerArenaInstall?.(modal)
