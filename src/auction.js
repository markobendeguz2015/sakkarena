import { clubCall, currentAccount } from './account.js'
import { signedSets, weeklySet } from './lots.js'

const fmt = (n) => n.toLocaleString('hu-HU')
const preview = (
  s,
) => `<span class="arenaPair" style="--lot-hue:${s.hue || 0}deg;--gift:url(assets/sets/${s.model || s.id}.webp)"><i></i><i></i></span>
  <strong>${s.name}</strong><small>Bábukészlet · 001/001</small>`

export function auction() {
  const dialog = document.createElement('dialog')
  dialog.className = 'rareShop auction'
  dialog.innerHTML = `<button class="secondary">Bezárás</button><h2>Aukciósház</h2>
    <p role="status">Betöltés…</p><section></section>`
  document.body.append(dialog)
  dialog.showModal()
  const root = dialog.querySelector('section')
  const status = dialog.querySelector('p')
  dialog.querySelector('button').onclick = () => dialog.close()
  let busy = false
  async function load(op = 'market', fields = {}) {
    if (busy) return
    busy = true
    const input = root.querySelector('input')
    try {
      const result = await clubCall('vault', { op, ...fields })
      if (!dialog.open) return
      const { item, end, amount, leading, coins, owned, serials, sold } = result
      const account = currentAccount()
      Object.assign(account.rewards, { coins, owned, serials })
      Object.assign(account.player, { owned, serials })
      document.dispatchEvent(new Event('arena:refresh'))
      const s = weeklySet(item)
      const min = amount ? amount + 100 : 1000
      status.textContent =
        op === 'signed'
          ? 'A készlet a gyűjteményedbe került.'
          : leading
            ? 'Te vezetsz! A licitedet félretettük.'
            : 'Hetente új, egyetlen példányban létező készlet.'
      const keep = input?.dataset.item === item && op === 'market' && document.activeElement === input
      if (keep && !leading) {
        root.querySelector('.currentBid').textContent = amount
          ? 'Vezető licit · ' + fmt(amount) + ' érme'
          : 'Még nincs licit.'
        input.min = min
        root.querySelector('.balance').textContent = 'Elkölthető · ' + fmt(coins) + ' Arénaérme'
        return
      }
      root.innerHTML = `<strong class="balance">Elkölthető · ${fmt(coins)} Arénaérme</strong>
        <article class="lot" style="border-color:${s.accent}">
          ${preview(s)}
          <b class="currentBid">${amount ? 'Vezető licit · ' + fmt(amount) + ' érme' : 'Még nincs licit.'}</b>
          <small>Zárás · ${end} 00:00 (Budapest)</small>
          ${
            leading
              ? ''
              : `<form><label>Ajánlat érmében<input data-item="${item}" type="number" required min="${min}" max="${coins}" value="${min}"></label>
          <button class="primary" ${coins < min ? 'disabled' : ''}>${coins < min ? 'Kevés érme' : 'Licitálok'}</button></form>`
          }
          <small>Kezdőár 1 000 érme. Legalább 100 érmével emelj. Ha túllicitálnak, visszakapod az érméidet. A nyertes hétfőn megkapja a készletet.</small>
        </article>
        <strong>Alapítói aláírás · fix ár</strong>`
      const form = root.querySelector('form')
      if (form)
        form.onsubmit = (e) => {
          e.preventDefault()
          const amount = form.querySelector('input').valueAsNumber
          if (confirm(s.name + ' · Licitálsz ' + fmt(amount) + ' érmével?')) load('bid', { item, amount })
        }
      for (const set of signedSets) {
        const card = document.createElement('article')
        card.style.borderColor = set.accent
        card.innerHTML = preview(set) + '<em>♛ Beni · Alapító</em><button class="secondary"></button>'
        const button = card.querySelector('button')
        button.textContent = serials[set.id] ? 'Saját' : sold.includes(set.id) ? 'Elkelt' : '55 000 érme'
        button.disabled = sold.includes(set.id) || coins < set.price
        button.onclick = () => {
          if (confirm(set.name + ' · Megveszed 55 000 érméért?'))
            load('signed', { item: set.id, price: set.price })
        }
        root.append(card)
      }
    } catch {
      status.textContent = 'Az ajánlat vagy a készlet megváltozhatott. Frissítsd az aukciót.'
      const retry = document.createElement('button')
      retry.textContent = 'Frissítés'
      retry.onclick = () => load()
      root.replaceChildren(retry)
    } finally {
      busy = false
    }
  }
  const timer = setInterval(() => load(), 20000)
  dialog.onclose = () => {
    clearInterval(timer)
    dialog.remove()
  }
  load()
}
