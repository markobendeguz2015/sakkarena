import { currentAccount, pulse, scoped } from './account.js'
export function startNotices() {
  const owner = currentAccount()?.player.arena
  const area = document.createElement('div')
  area.id = 'bulletins'
  area.setAttribute('aria-live', 'polite')
  document.body.append(area)
  const shown = new Set()
  function message(key, text) {
    if (shown.has(key)) return
    shown.add(key)
    try {
      if (localStorage.getItem(scoped(key))) return
    } catch {}
    const card = document.createElement('div')
    const close = document.createElement('button')
    close.textContent = '×'
    close.ariaLabel = 'Bezárás'
    card.textContent = text
    card.append(close)
    close.onclick = () => {
      card.remove()
      try {
        localStorage.setItem(scoped(key), '1')
      } catch {}
    }
    area.append(card)
    return card
  }
  let active, notice, previous
  async function check() {
    if (active || document.hidden) return
    active = true
    try {
      const data = await pulse()
      if (data.maintenance && !owner) {
        document.documentElement.classList.add('servicePause')
        if (!document.getElementById('pauseGate')) {
          document.getElementById('modal').close()
          const gate = document.createElement('section')
          gate.id = 'pauseGate'
          gate.innerHTML =
            '<h1>SakkArena</h1><p>Karbantartás zajlik. Hamarosan visszatérünk.</p><button class="primary">Tulajdonosi belépés</button>'
          gate.querySelector('button').onclick = () => {
            if (currentAccount()) {
              sessionStorage.removeItem('sakkarena.session.v1')
              location.reload()
            } else document.getElementById('account').click()
          }
          document.body.append(gate)
        }
      } else if (document.getElementById('pauseGate')) location.reload()
      if (previous !== data.notice?.id) {
        notice?.remove()
        previous = data.notice?.id
        if (previous) notice = message('announcement' + previous, 'SakkArena · ' + data.notice.text)
      }
      if (data.warning) message('warning' + data.warning.id, 'Figyelmeztetés · ' + data.warning.detail)
    } catch (e) {
      if (e.status === 401 && currentAccount()) {
        sessionStorage.removeItem('sakkarena.session.v1')
        location.reload()
      }
    } finally {
      active = false
    }
  }
  check()
  setInterval(check, 15000)
  document.addEventListener('visibilitychange', check)
  if (owner) {
    const entry = document.createElement('div')
    entry.id = 'ownerEntrance'
    entry.textContent = '♛  SakkArena · Tulajdonos'
    document.body.append(entry)
    setTimeout(() => entry.remove(), 2200)
  }
}
