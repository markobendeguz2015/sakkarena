import { currentAccount, pulse, scoped } from './account.js'
export function startNotices(sound) {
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
      const account = currentAccount()
      const before = account?.rewards
      const data = await pulse()
      if (data.arrival && !shown.has(data.arrival)) {
        shown.add(data.arrival)
        let seen = false
        try {
          seen = sessionStorage.getItem('lastFounder') === data.arrival
          sessionStorage.setItem('lastFounder', data.arrival)
        } catch {}
        if (!seen) {
          const banner = document.createElement('div')
          banner.id = 'goldArrival'
          banner.role = 'status'
          banner.textContent = '♛ Az Alapító belépett a SakkArénába!'
          if (banner.showPopover) banner.popover = 'manual'
          document.body.append(banner)
          banner.showPopover?.()
          setTimeout(() => banner.remove(), 6500)
        }
      }
      if (account && account.rewards === before && Number.isSafeInteger(data.coins)) {
        account.rewards = { ...before, coins: data.coins, unread: data.unread }
      }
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
              localStorage.removeItem('sakkarena.session.v1')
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
        localStorage.removeItem('sakkarena.session.v1')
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
    entry.textContent = '♛  SakkArena · Alapító'
    function chime() {
      if (!sound() || !window.AudioContext) return
      const ctx = new AudioContext()
      if (ctx.state === 'suspended' && !navigator.userActivation?.isActive) {
        ctx.close()
        document.addEventListener('pointerdown', chime, { once: true })
        return
      }
      ctx.resume().catch(() => {})
      for (const [i, hz] of [523.25, 659.25, 783.99, 1046.5].entries()) {
        const tone = ctx.createOscillator(),
          gain = ctx.createGain(),
          t = ctx.currentTime + i * 0.095
        tone.frequency.value = hz
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(0.043, t + 0.024)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.72)
        tone.connect(gain).connect(ctx.destination)
        tone.start(t)
        tone.stop(t + 0.75)
      }
      setTimeout(() => ctx.close(), 1400)
    }
    try {
      chime()
    } catch {}
    document.body.append(entry)
    setTimeout(() => entry.remove(), 2200)
  }
}
