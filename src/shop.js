import { cities, boards, effects, catalog } from './catalog.js'
import { clubCall, currentAccount } from './account.js'
import { celebrateWin } from './effects.js'
import { refreshRewards } from './showcase.js'

export async function shop(modal, back, apply) {
  const account = currentAccount()
  modal('Arénabolt', '<section id="shop">Egyenleg betöltése…</section>')
  const root = document.getElementById('shop')
  function render(data) {
    const { items, coins, chain, bonus, played, victory, effect } = data
    const cards = (list) =>
      Object.entries(list)
        .map(([id, item]) => {
          const own = items.includes(id)
          const art = item.landmark
            ? `<img alt="${item.landmark}" src="./assets/backgrounds/${id}-mini.webp">`
            : item.symbol
              ? `<span>${item.symbol}</span>`
              : `<i style="--a:${item.light};--b:${item.dark}"></i>`
          return `<article>${art}<strong>${item.name}</strong>
 ${item.landmark ? `<small>${item.landmark}</small>${!own ? `<small>Ingyen · ${data.wins || 0} / ${item.goal} győzelem</small>` : ''}` : ''}
 ${item.symbol ? '<button class="try" data-preview="' + id + '">Előnézet</button>' : ''}
 <button class="secondary" data-item="${id}" ${!own && coins < item.price ? 'disabled' : ''}>${own ? (effect === id ? 'Kikapcsolás' : 'Használat') : item.price + ' érme'}</button></article>`
        })
        .join('')
    const wallet = account
      ? `<div class="wallet"><b>◈ ${coins} Arénaérme</b><small>Mai belépés +${bonus} · ${chain}. nap</small>
 <div>${Array.from({ length: 7 }, (_, i) => '<i class="' + (i <= (chain - 1) % 7 ? 'lit' : '') + '">' + (i === 6 ? '♛' : i + 1) + '</i>').join('')}</div>
 <small>Napi 5 érme és minden hetedik egymást követő napon 100 bónuszérme. Az első hétnapos sorozatért a Hetedik ég animált keret is jár. A nap budapesti éjfélkor vált.</small></div>
 <h3>Napi érmeküldetések</h3>
 <div class="taskLine">Fejezz be egy partit <b>${played ? '✓ ' : ''}+10</b></div>
 <div class="taskLine">Nyerj egy partit <b>${victory ? '✓ ' : ''}+15</b></div>
 <small>Minden győzelemért további 10 érme jár. Két bejelentkezett játékos gyors- és versenypartijai számítanak, ha mindketten léptek.</small>`
      : '<div class="wallet">Az érmegyűjtéshez és a vásárláshoz jelentkezz be.<button class="primary" data-login>Bejelentkezés</button></div>'
    root.innerHTML = `${wallet}
 <h3>Különleges hátterek</h3><small>Gyűjts győzelmeket vagy váltsd ki a hátteret érmékért.</small><div class="goods boards cities">${cards(cities)}</div>
 <h3>Győzelmi animációk</h3><div class="goods">${cards(effects)}</div>
 <h3>Sakktáblák</h3><div class="goods boards">${cards(boards)}</div>
 <button class="secondary" data-back>${back ? 'Vissza a jutalmakhoz' : 'Vissza a játékhoz'}</button>`
  }
  let busy = false
  root.onclick = async (e) => {
    const button = e.target.closest('button')
    if (!button || busy) return
    if (button.hasAttribute('data-back')) return back ? back() : document.getElementById('modal').close()
    if (button.dataset.preview) return celebrateWin(button.dataset.preview)
    if (!account) return document.getElementById('account').click()
    const id = button.dataset.item
    const data = account.rewards
    const buy = !data.items.includes(id)
    if (buy && !confirm(catalog[id].name + ' · Megveszed ' + catalog[id].price + ' Arénaérméért?')) return
    busy = true
    button.disabled = true
    try {
      if (buy) account.rewards = await clubCall('buy', { item: id })
      else if (boards[id] || cities[id]) return apply(id)
      else account.rewards = await clubCall('effect', { item: data.effect === id ? '' : id })
      if (root.isConnected) {
        render(account.rewards)
        if (!buy && account.rewards.effect) celebrateWin(id)
      }
    } catch {
      alert('A művelet nem sikerült. Nyisd meg újra a boltot az egyenleg frissítéséhez.')
    } finally {
      busy = false
      button.disabled = false
    }
  }
  try {
    render(account ? await refreshRewards() : { items: [], coins: 0 })
  } catch {
    root.textContent = 'A bolt most nem érhető el. Próbáld újra.'
  }
}
