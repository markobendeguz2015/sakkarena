import { tr } from './languages.js'
import { currentAccount } from './account.js'
import { portrait } from './profile-editor.js'

const $ = (id) => document.getElementById(id)
export function navigation({ earnRewards, language, editProfile, career, finalBoss, randomSakk, hill, archive, icon, player, live, club, store, statistics, monthly }) {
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
    const button = lobby.querySelector('[data-section="' + section + '"]')
    if (button.disabled) lobby.dataset.requested = section
    else button.click()
  }
  const symbols = { arenaMenu: 'trophy', rewardMenu: 'book', shopMenu: 'shopping-bag', adminMenu: 'crown' }
  const menuLabel = (id, title) => '<span class="menuLabel">' + icon(symbols[id]) + title + '</span>'
  function direct(id, title, action) {
    const button = document.createElement('button')
    button.id = id
    button.className = 'trigger direct'
    button.innerHTML = menuLabel(id, title)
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
      : menuLabel(id, title) + icon('chevron-down')
    trigger.onclick = () => toggle(trigger)
    const panel = document.createElement('div')
    panel.className = 'menuPane'
    panel.id = id + 'List'
    panel.hidden = true
    panel.setAttribute('role', 'group')
    panel.setAttribute('aria-label', title)
    function appendItem(parent, [name, symbol, action]) {
      if (Array.isArray(action)) {
        const section = document.createElement('details')
        section.name = id + 'Sections'
        section.innerHTML = '<summary class="linkItem">' + icon(symbol) + '<span>' + name +
          '</span>' + icon('chevron-down') + '</summary>'
        action.forEach(item => appendItem(section, item))
        parent.append(section)
        return
      }
      const button = document.createElement('button')
      button.className = 'linkItem'
      if (name === 'Alkalmazás telepítése') button.id = 'installGame'
      button.innerHTML = icon(symbol) + '<span>' + name + '</span>'
      if (name === 'Üzenetek') button.insertAdjacentHTML('beforeend', '<b hidden class="unread"></b>')
      button.onclick = () => {
        close()
        trigger.focus({ preventScroll: true })
        action()
      }
      parent.append(button)
    }
    items.forEach(item => appendItem(panel, item))
    wrap.append(trigger, panel)
    ;(profileGroup ? bar : groups).append(wrap)
  }
  group('arenaMenu', 'Aréna', [
    ['Versenyek', 'trophy', online('cup')],
    ['Toplista', 'list-ordered', online('leaders')],
    ['Barátlista', 'users-round', online('friends')],
    ['Klánok', 'flag', () => club(3)],
    ['Élő partik', 'eye', live],
  ])
  group('rewardMenu', 'Akadémia', [
    ['Fejlődés', 'book', click('learn')],
    ['Játékmódok', 'shuffle', [
      ['Karrier mód', 'crown', career],
      ['FinalBoss', 'crown', finalBoss],
      ['RandomSakk', 'shuffle', randomSakk],
      ['Király a hegyen', 'crown', hill],
    ]],
    ['Jutalmak', 'trophy', click('rewards')],
    ['Teljesítményjutalmak', 'star', () => club(7)],
    ['Időszakos kihívások', 'flag', [
      ['Heti kihívások', 'flag', () => club(4)],
      ['Havi kihívások', 'clock-3', monthly],
    ]],
  ])
  group('shopMenu', 'ChessShop', [
    ['Arénabolt', 'shopping-bag', click('arenaShop')],
    ['Különlegességek', 'crown', () => import('./vault.js').then(m=>m.specialShop())],
    ['Aukciósház', 'gavel', account ? () => import('./auction.js').then(m=>m.auction()) : click('account')],
    ['Szerezhető jutalmak', 'trophy', earnRewards],
    ['ArénaPass', 'crown', () => club(5)],
    ['Kincsesládák', 'box', () => club(0)],
  ])
  if (account?.player.arena) direct('adminMenu', 'Admin', click('admin'))
  group(
    'profileMenu',
    'Profil',
    [
      ['Profil szerkesztése', 'user-round', editProfile],
      ['Nyelv', 'flag', language],
      ['Partielőzmények', 'history', archive],
      ['Statisztikák', 'history', statistics],
      ['Üzenetek', 'scroll-text', () => club(1)],
      [account ? 'Fiókom' : 'Bejelentkezés', 'user-round', click('account')],
      ...(navigator.standalone || matchMedia('(display-mode: standalone)').matches ? [] : [['Alkalmazás telepítése', 'download', () => window.installArena()]]),
      ['Súgó', 'circle-question-mark', click('help')],
      ...(account
        ? [
            [
              'Kijelentkezés',
              'chevron-left',
              () => {
                $('account').click()
                if ($('logout') && confirm(tr('Kijelentkezel a SakkArénából?'))) $('logout').click()
              },
            ],
          ]
        : []),
    ],
    true,
  )
  const refresh = () => {
    const data = account?.rewards
    if (data?.secretAccess || account?.player.arena) {
      if (!$('secretStore')) {
        const button = document.createElement('button')
        button.className = 'linkItem'
        button.id = 'secretStore'
        button.innerHTML = icon('crown') + '<span>Titkos bolt</span>'
        button.onclick = () => {
          close()
          import('./vault.js').then((m) => m.secretShop())
        }
        $('shopMenuList').prepend(button)
      }
    } else $('secretStore')?.remove()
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
