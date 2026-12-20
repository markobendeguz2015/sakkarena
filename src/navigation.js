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
export function navigation({ icon, player, play, club, store, statistics, monthly }) {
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
  function direct(id, title, action) {
    const button = document.createElement('button')
    button.id = id
    button.className = 'trigger direct'
    button.textContent = title
    button.setAttribute('aria-haspopup', 'dialog')
    button.onclick = () => {
      close()
      action()
    }
    groups.append(button)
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
  ])
  group('arenaMenu', 'Aréna', [
    ['Versenyek', 'trophy', online('cup')],
    ['Tanulás és fejlődés', 'book', click('learn')],
    ['Arénalista', 'list-ordered', online('leaders')],
    ['Barátlista', 'users-round', online('friends')],
    ['Klánok', 'flag', () => club(3)],
    ['Élő partik', 'eye', online('live')],
  ])
  group('rewardMenu', 'Jutalmak', [
    ['Jutalmak', 'trophy', click('rewards')],
    ['Fejlődés', 'star', () => club(0)],
    ['Heti kihívások', 'flag', () => club(0, 'weekly')],
    ['Rangtáblázat', 'crown', () => club(0, 'rankLevels')],
    ['2026/27-es havi kihívások', 'clock-3', monthly],
  ])
  direct('shopMenu', 'ArénaBolt', click('arenaShop'))
  if (account?.player.arena) direct('adminMenu', 'Admin', click('admin'))
  group(
    'profileMenu',
    'Profil',
    [
      ['Statisztikák', 'history', statistics],
      ['Üzenetek', 'scroll-text', () => club(1)],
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
    if (e.key === 'ArrowDown' && e.target.matches('.trigger[aria-controls]')) {
      e.preventDefault()
      if (active !== e.target) toggle(e.target)
      $(e.target.getAttribute('aria-controls')).firstChild.focus()
    }
  })
  compact.addEventListener('change', close)
}
