import { currentAccount } from './account.js'
import { portrait } from './profile-editor.js'

const $ = (id) => document.getElementById(id)
function reveal(node) {
  if (!node) return
  const details = node.closest('details')
  if (details) details.open = true
  requestAnimationFrame(() => {
    if (node.isConnected) (details || node).scrollIntoView({ block: 'start' })
  })
}
export function navigation({ icon, player, play, club, store, profile }) {
  const account = currentAccount()
  const bar = $('topbar'),
    groups = $('categories'),
    burger = $('burger')
  const compact = matchMedia('(max-width: 1000px)')
  let active
  function close() {
    if (active) {
      active.setAttribute('aria-expanded', 'false')
      $(active.getAttribute('aria-controls')).hidden = true
      active = null
    }
    burger.setAttribute('aria-expanded', 'false')
    bar.classList.remove('expanded')
  }
  function toggle(trigger) {
    const wasOpen = active === trigger
    close()
    if (wasOpen && (!compact.matches || trigger === $('profileMenu'))) return
    if (compact.matches && trigger !== $('profileMenu')) {
      bar.classList.add('expanded')
      burger.setAttribute('aria-expanded', 'true')
      if (wasOpen) return
    }
    trigger.setAttribute('aria-expanded', 'true')
    const pane = $(trigger.getAttribute('aria-controls'))
    pane.hidden = false
    active = trigger
    if (!compact.matches) {
      pane.style.setProperty('--shift', '0px')
      const rect = pane.getBoundingClientRect()
      pane.style.setProperty('--shift', Math.min(0, innerWidth - 12 - rect.right) + 'px')
    }
  }
  const click = (id) => () => $(id).click()
  const online = (section) => () => {
    $('playersOnline').click()
    const lobby = $('onlineLobby')
    if (!lobby) return
    if (section === 'live') {
      const live = $('liveSection')
      if (live.hidden) {
        const note = document.createElement('p')
        note.className = 'note'
        note.textContent = 'Most nincs nézhető parti.'
        live.before(note)
        note.id = 'noLive'
      }
      reveal(live.hidden ? live.previousElementSibling : live)
      return
    }
    const button = lobby.querySelector('[data-section="' + section + '"]')
    if (button.disabled) lobby.dataset.requested = section
    else button.click()
  }
  const rewards = (selector) => () => {
    $('rewards').click()
    const node = document.querySelector(selector)
    if (node?.matches('button')) node.click()
    else reveal(node)
  }
  const edit = (selector) => () => {
    profile()
    if (selector === '#openSets') $('openSets').click()
    else if (selector) reveal(document.querySelector(selector))
  }
  const admin = (selector) => () => {
    $('admin').click()
    if (selector) reveal(document.querySelector(selector))
  }
  function group(id, title, items, profileGroup = false) {
    const wrap = document.createElement('div')
    wrap.className = 'category'
    const trigger = document.createElement('button')
    trigger.id = id
    trigger.className = 'trigger'
    trigger.setAttribute('aria-controls', id + 'List')
    trigger.setAttribute('aria-expanded', 'false')
    trigger.innerHTML = profileGroup
      ? '<span class="portrait"></span><b hidden class="unread"></b>'
      : title + icon('chevron-down')
    trigger.onclick = () => toggle(trigger)
    const panel = document.createElement('div')
    panel.className = 'menuPane'
    panel.id = id + 'List'
    panel.hidden = true
    panel.setAttribute('role', 'group')
    panel.setAttribute('aria-label', title)
    for (const [name, symbol, action] of items) {
      const button = document.createElement('button')
      button.className = 'linkItem'
      button.innerHTML = icon(symbol) + '<span>' + name + '</span>'
      if (name === 'Üzenetek') button.insertAdjacentHTML('beforeend', '<b hidden class="unread"></b>')
      if (name === 'Online játékosok') button.append($('onlineCount'))
      button.onclick = () => {
        close()
        trigger.focus({ preventScroll: true })
        action()
      }
      panel.append(button)
    }
    wrap.append(trigger, panel)
    ;(profileGroup ? bar : groups).append(wrap)
  }
  group('gameMenu', 'Játék', [
    ['Gép elleni játék', 'bot', () => play('computer')],
    ['Két játékos', 'chess-pawn', () => play('local')],
    ['Gyors játék', 'shuffle', online('quick')],
    ['Online játékosok', 'users-round', click('playersOnline')],
    ['Online privát játék', 'lock', click('online')],
    ['Versenyek', 'trophy', online('cup')],
    ['Tanulás és fejlődés', 'book', click('learn')],
  ])
  group('arenaMenu', 'Aréna', [
    ['ArénaLista', 'list-ordered', online('leaders')],
    ['Barátlista', 'users-round', online('friends')],
    ['Klánok', 'flag', () => club(3)],
    ['Élő partik', 'eye', online('live')],
  ])
  group('rewardMenu', 'Jutalmak', [
    ['Jutalmak és fejlődés', 'star', click('rewards')],
    ['Napi szerencsekerék', 'rotate-ccw', rewards('.clubBar .primary')],
    ['Napi jutalom', 'star', () => store('.wallet')],
    ['Heti kihívások', 'flag', () => club(0, 'weekly')],
    ['Kincsesládák', 'box', () => club(0, 'chests')],
    ['Győzelmi sorozatok', 'history', () => club(0, 'runs')],
    ['Rangok', 'crown', () => club(0, 'rankLevels')],
    ['Trófeavitrin', 'trophy', edit('.displayCase:has(.prizes)')],
    ['Szezonok', 'clock-3', rewards('.season')],
  ])
  group('shopMenu', 'Bolt', [
    ['Arénabolt', 'star', click('arenaShop')],
    ['Bábukészletek', 'chess-knight', edit('#openSets')],
    ['Sakktáblák', 'box', () => store('#shopBoards')],
    ['Hátterek', 'eye', () => store('#shopScenes')],
    ['Animációk', 'play', () => store('#shopEffects')],
    ['Ajándékozás', 'users-round', () => club(2)],
    ['Ajándékkód beváltása', 'scroll-text', account ? () => store('.redeem') : click('account')],
  ])
  if (account?.player.arena)
    group('adminMenu', 'Admin', [
      ['Vezérlőpult', 'crown', admin('#metrics')],
      ['Játékoskezelés', 'users-round', admin('#record')],
      ['Ajándékozás', 'box', admin('#bulk')],
      ['Moderáció', 'flag', admin('#inspect')],
      ['Klánkezelés', 'users-round', admin('#teams')],
      ['Események', 'clock-3', admin('#limited')],
      ['Közlemények', 'scroll-text', admin('#publish')],
      ['Műveleti napló', 'history', admin('#audit')],
      ['Alapítói eszközök', 'star', admin('#sandbox')],
    ])
  group(
    'profileMenu',
    'Profil',
    [
      ['Profil szerkesztése', 'pencil', edit()],
      ['Üzenetek', 'scroll-text', () => club(1)],
      ['Statisztikák', 'history', rewards('[data-panel=rating]')],
      ['Saját gyűjtemény', 'box', edit('#openSets')],
      [
        'Saját rang és cím',
        'crown',
        () => {
          profile()
          reveal(document.querySelector('.displayCase:has(select)'))
        },
      ],
      [account ? 'Fiókom' : 'Bejelentkezés', 'user-round', click('account')],
      ['Súgó', 'circle-question-mark', click('help')],
      ...(account
        ? [
            [
              'Kijelentkezés',
              'chevron-left',
              () => {
                $('account').click()
                if ($('logout') && confirm('Kijelentkezel a SakkArénából?')) $('logout').click()
              },
            ],
          ]
        : []),
    ],
    true,
  )
  const refresh = () => {
    const data = account?.rewards
    $('balance').textContent = (data?.coins || 0).toLocaleString('hu-HU')
    const unread = data?.unread || 0
    for (const badge of bar.querySelectorAll('.unread')) {
      badge.hidden = !unread
      badge.textContent = unread
    }
    $('profileMenu').ariaLabel = 'Profil' + (unread ? ' · ' + unread + ' olvasatlan üzenet' : '')
    portrait($('profileMenu').querySelector('.portrait'), player.avatar)
  }
  refresh()
  document.addEventListener('arena:refresh', refresh)
  $('balanceButton').onclick = () => {
    close()
    store('.wallet')
  }
  burger.onclick = () => {
    const open = bar.classList.contains('expanded')
    close()
    if (!open) {
      bar.classList.add('expanded')
      burger.setAttribute('aria-expanded', 'true')
    }
  }
  bar.addEventListener('click', (e) => {
    if (e.target.closest('#sound,#settings')) close()
  })
  document.addEventListener('pointerdown', (e) => {
    if (!bar.contains(e.target)) close()
  })
  document.addEventListener('focusin', (e) => {
    if (!bar.contains(e.target)) close()
  })
  bar.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (active || bar.classList.contains('expanded')) e.stopPropagation()
      const target = compact.matches && active !== $('profileMenu') ? burger : active || burger
      close()
      target.focus()
    }
    if (e.key === 'ArrowDown' && e.target.matches('.trigger')) {
      e.preventDefault()
      if (active !== e.target) toggle(e.target)
      $(e.target.getAttribute('aria-controls')).firstChild.focus()
    }
  })
  compact.addEventListener('change', close)
}
