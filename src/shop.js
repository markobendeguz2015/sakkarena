import { prism } from './piece-sets.js'
import { treasures } from './treasures.js'
import { chestIcon } from './chest-art.js'
import { ultraCard } from './vault.js'
import { christmasActive, winterActive, winterPacks, holidayComplete } from './holiday.js'
import { chestBundles, merchant } from './prizes.js'
import { hub } from './hub.js'
import { progressFor, mates, hasItem, cost, cities, boards, effects, catalog } from './catalog.js'
import { clubCall, currentAccount } from './account.js'
import { celebrateWin, playMate } from './effects.js'
import { refreshRewards } from './showcase.js'

import { designs, loadDesigns } from './designer.js'
export const tiers = [
  [100, 'Gyakori', 'Fehér', '#dce3f0'],
  [500, 'Nem mindennapi', 'Zöld', '#61e29a'],
  [1000, 'Ritka', 'Kék', '#5aabff'],
  [2000, 'Epikus', 'Lila', '#be87ff'],
  [3500, 'Legendás', 'Narancs', '#ffa04b'],
  [5000, 'Mitikus', 'Piros', '#ff596e'],
  [Infinity, 'Exotikus', 'Kék–lila', '#6380ff', '#bb60ff'],
]
const tint = ([, , , start, end]) => `--start:${start};--end:${end || start}`
const legend = [...tiers,...treasures.map(s=>[0,s.rarity,s.color,s.accent,s.end])].map((t) => `<li style="${tint(t)}"><b>${t[1]}</b> · ${t[2]}</li>`).join('')

export async function shop(modal, back, player, apply) {
  const account = currentAccount()
  modal('Arénabolt', '<section id="shop">Egyenleg betöltése…</section>')
  const root = document.getElementById('shop')
  let grid = false
  function render(data) {
    const { coins, chain, bonus, played, victory, effect } = data
    const cards = (list) =>
      Object.entries(list)
        .filter(([, item]) => !item.chestOnly)
        .map(([id, item]) => {
          const own = hasItem(id, player, data)
          const price = item.kind
            ? Math.ceil(item.price * (item.tier >= 5 && holidayComplete(data) ? 0.6 : 1))
            : cost(id, data.sale, data)
          const art = item.thumb
            ? `<img alt="" src="${item.thumb}">`
            : item.landmark
              ? `<img alt="${item.landmark}" src="./assets/backgrounds/${id}-mini.webp">`
              : item.symbol
                ? `<span>${item.symbol}</span>`
                : `<i style="--a:${item.light};--b:${item.dark}"></i>`
          const tier = tiers[item.tier] || tiers.find(([limit]) => item.price <= limit)
          const mate = Object.hasOwn(mates, id)
          const action = mate ? 'Huszár · Beállítások' : effect === id ? 'Kikapcsolás' : 'Használat'
          return `<article style="${tint(tier)}"><div class="rarity">${tier[1]}</div>${art}<strong>${item.name}</strong>
 ${item.landmark ? `<small>${item.landmark}</small>` : ''}
 ${item.goal && !own ? `<small>${progressFor(id, player, data)} / ${item.goal} ${mate ? 'matt' : 'győzelem'}</small>` : ''}
 ${item.symbol || item.kind === 'mate' ? '<button class="try" data-preview="' + id + '">Előnézet</button>' : ''}
 <button class="secondary" data-item="${id}" ${!own && coins < price ? 'disabled' : ''}>${own ? action : (price < item.price ? '<s>' + item.price + '</s> ' : '') + price + ' érme'}</button></article>`
        })
        .join('')
    const wallet = account
      ? `<div class="wallet"><b>◈ ${coins} Arénaérme</b><small>Mai belépés +${bonus} · ${chain}. nap</small>
 <div>${Array.from({ length: 7 }, (_, i) => '<i class="' + (i <= (chain - 1) % 7 ? 'lit' : '') + '">' + (i === 6 ? '♛' : i + 1) + '</i>').join('')}</div>
 <small>Napi 5 érme és minden hetedik egymást követő napon 100 bónuszérme. Az első hétnapos sorozatért a Hetedik ég animált keret is jár. A nap budapesti éjfélkor vált.</small></div>
 <h3>Napi érmeküldetések</h3>
 <div class="taskLine">Fejezz be egy partit <b>${played ? '✓ ' : ''}+10</b></div>
 <div class="taskLine">Nyerj egy partit <b>${victory ? '✓ ' : ''}+15</b></div>
 <small>Minden győzelemért további 10 érme jár. Gép ellen, gyors- és versenypartikban is teljesíthető.</small>`
      : '<div class="wallet">Az érmegyűjtéshez és a vásárláshoz jelentkezz be.<button class="primary" data-login>Bejelentkezés</button></div>'
    const row = (
      title,
      id,
      list,
      content = cards(list),
    ) => `<div class="shelfTitle"><h3 id="${id}">${title}</h3>
      <button data-step="-1" aria-label="${title} balra">‹</button><button data-step="1" aria-label="${title} jobbra">›</button></div>
      <div tabindex="0" aria-labelledby="${id}" class="goods boards ${list === cities ? 'cities' : ''}">${content}</div>`
    const winter = winterActive
      ? row(
          'Téli Csomagok',
          'winterPacks',
          null,
          Object.entries(winterPacks).filter(([id])=>id !== 'christmas' || christmasActive(data.questDate))
            .map(
              ([id, pack]) =>
                `<article class="winterCard" style="--start:#78d9ff;--end:#b384ff"><strong>${pack.name}</strong>${chestIcon(pack.winner)}<small>${id === 'christmas' ? '1 db · '+(data.odds?.[3]??20)+'% esély karácsonyi tárgyra · Nyitható 2027. január 16-ig' : '2 db · garantált ládatípus'}</small><button class="secondary" data-winter="${id}" ${account && coins < pack.price ? 'disabled' : ''}>${pack.price} érme</button></article>`,
            )
            .join(''),
        )
      : ''
    const packs = [...chestBundles]
      .map(
        ([n, price]) => `<article style="--start:#ffcf80;--end:#f5a364">
      <strong>${n} láda</strong>${chestIcon(9)}
      <small>${(price / n).toLocaleString('hu-HU')} érme / láda</small>
      <button class="secondary" data-pack="${n}" ${account && coins < price ? 'disabled' : ''}>${price} érme</button></article>`,
      )
      .join('')
    const deal = merchant(
      data.questDate || new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(),
    )
    const price = deal ? Math.ceil(catalog[deal].price / 2) : 0
    const trader = deal
      ? `<article class="passHero merchantHero"><h3>Titokzatos kereskedő</h3><strong>${catalog[deal].name} · −50%</strong><small>Csak hétfőn, budapesti éjfélig.</small>
    <button class="secondary" data-deal="${deal}" data-price="${price}" ${coins < price || hasItem(deal, player, data) ? 'disabled' : ''}>${hasItem(deal, player, data) ? 'Már megvan' : price + ' érme'}</button></article>`
      : ''
    root.innerHTML = `${trader}<div class="shopBalance">${account ? '◈ ' + coins + ' Arénaérme' : 'Vendég'}</div><details class="legend"><summary>Ritkasági sorrend</summary><ol>${legend}</ol></details>
 <div class="ultraSlot"></div><div class="shopViews"><button data-layout="row" aria-pressed="${!grid}">Vízszintes</button><button data-layout="grid" aria-pressed="${grid}">Rácsnézet</button></div>
 ${winter}
 ${holidayComplete(data) ? '<p>Karácsonyi gyűjtemény kész · −40% a mitikus és exotikus tárgyakra</p>' : ''}
 ${row('Ládacsomagok', 'shopBundles', null, packs)}
 <small>${data.odds?.[0]??10}% Exotikus · ${data.odds?.[1]??20}% Misztikus. 40 Exotikus nélküli nyitás után a következő biztosan Exotikus.</small>
 <div role="status" id="packNotice"></div>
 ${account ? `<button class="secondary" data-vault>Kincsesládák · ${data.purchasedChests || 0} vásárolt</button>` : ''}
 ${Object.keys(designs).length ? row('Saját tervezésű tárgyak', 'shopDesigns', designs) : ''}
 ${row('Különleges hátterek', 'shopScenes', cities)}
 ${row('Mattanimációk', 'shopMates', Object.fromEntries(Object.entries(mates).filter(([, m]) => !m.kind)))}
 ${row('Sakktáblák', 'shopBoards', boards)}
 ${row('Győzelmi animációk', 'shopEffects', effects)}
 <button class="secondary" data-hub>Ajándékozás barátnak</button>${account ? '<div class="redeem"><input aria-label="Ajándékkód" placeholder="Ajándékkód" maxlength="32"><button class="secondary" data-redeem>Beváltás</button></div><output role="status"></output>' : ''}
 ${data.double ? '<p>Dupla érme esemény · a feltüntetett alapjutalmak kétszerese jár!</p>' : ''}
 ${data.sale ? '<p>Akció · −' + data.sale.percent + '% · ' + new Date(data.sale.until).toLocaleString('hu-HU') + '-ig</p>' : ''}
 ${wallet}
 <button class="secondary" data-back>${back ? 'Vissza a jutalmakhoz' : 'Vissza a játékhoz'}</button>`
    const slot = root.querySelector('.ultraSlot')
    for (const set of [prism, undefined]) ultraCard(slot,data,async()=>render(await refreshRewards()),set)
  }
  let busy = false
  root.onclick = async (e) => {
    const button = e.target.closest('button')
    if (!button || busy) return
    if (button.hasAttribute('data-vault'))
      return hub(modal, player, () => shop(modal, back, player, apply), 0)
    if (button.dataset.winter) {
      if (!account) return document.getElementById('account').click()
      const pack = winterPacks[button.dataset.winter]
      if (!confirm(pack.name + ' · Megveszed ' + pack.price + ' érméért?')) return
      busy = true
      try {
        const result = await clubCall('hub', {
          action: 'winterBuy',
          pack: button.dataset.winter,
          price: pack.price,
        })
        account.rewards = result.rewards
        render(result.rewards)
        root.querySelector('#packNotice').textContent = result.notice
      } catch {
        root.querySelector('#packNotice').textContent = 'Nem sikerült a vásárlás. Ellenőrizd az egyenlegedet.'
      } finally {
        busy = false
      }
      return
    }
    if (button.dataset.pack) {
      if (!account) return document.getElementById('account').click()
      const quantity = Number(button.dataset.pack)
      const price = chestBundles.get(quantity)
      if (!confirm(quantity + ' láda · Megveszed ' + price + ' Arénaérméért?')) return
      busy = true
      try {
        const result = await clubCall('hub', { action: 'bundle', quantity, price })
        account.rewards = { ...account.rewards, ...result.rewards }
        const offset = root.querySelector('#shopBundles').parentElement.nextElementSibling.scrollLeft
        render(account.rewards)
        root.querySelector('#shopBundles').parentElement.nextElementSibling.scrollLeft = offset
        root.querySelector('#packNotice').textContent = result.notice
      } catch {
        root.querySelector('#packNotice').textContent =
          'Ellenőrizd az egyenlegedet a bolt újbóli megnyitásával.'
      } finally {
        busy = false
      }
      return
    }
    if (button.dataset.deal) {
      if (!confirm('Megveszed a kereskedő ajánlatát ' + button.dataset.price + ' érméért?')) return
      busy = true
      try {
        await clubCall('hub', {
          action: 'merchant',
          item: button.dataset.deal,
          price: Number(button.dataset.price),
        })
        render(await refreshRewards())
      } catch {
        alert('Az ajánlat már nem elérhető.')
      } finally {
        busy = false
      }
      return
    }
    if (button.dataset.layout) {
      grid = button.dataset.layout === 'grid'
      root.classList.toggle('gridView', grid)
      for (const b of root.querySelectorAll('[data-layout]')) b.setAttribute('aria-pressed', b === button)
      return
    }
    if (button.dataset.step) {
      const rail = button.parentElement.nextElementSibling
      rail.scrollBy({
        left: Number(button.dataset.step) * (rail.firstElementChild.offsetWidth + 12),
        behavior: 'smooth',
      })
      return
    }
    if (button.hasAttribute('data-hub')) return hub(modal, player, () => shop(modal, back, player, apply), 2)
    if (button.hasAttribute('data-back')) return back ? back() : document.getElementById('modal').close()
    if (button.dataset.preview) {
      const key = button.dataset.preview
      return mates[key] ? playMate(key) : celebrateWin(key)
    }
    const id = button.dataset.item
    if (hasItem(id, player, account?.rewards)) {
      if (mates[id]) return document.getElementById('settings').click()
      if (boards[id] || cities[id] || designs[id]) return apply(id)
    }
    if (!account) return document.getElementById('account').click()
    if (button.hasAttribute('data-redeem')) {
      busy = true
      try {
        const { label } = await clubCall('redeem', { code: root.querySelector('input').value })
        render(await refreshRewards())
        root.querySelector('output').textContent = 'Beváltva · ' + label
      } catch {
        root.querySelector('output').textContent = 'A kód érvénytelen, lejárt vagy már megvan az ajándék.'
      } finally {
        busy = false
      }
      return
    }
    const data = account.rewards
    const buy = !hasItem(id, player, data)
    if (designs[id]) {
      const item = designs[id]
      const price = Math.ceil(item.price * (item.tier >= 5 && holidayComplete(data) ? 0.6 : 1))
      if (!confirm(item.name + ' · Megveszed ' + price + ' érméért?')) return
      busy = true
      try {
        await loadDesigns({ action: 'buy', id, price })
        render(await refreshRewards())
      } catch {
        alert('Nem sikerült a vásárlás.')
      } finally {
        busy = false
      }
      return
    }
    if (buy && !confirm(catalog[id].name + ' · Megveszed ' + cost(id, data.sale, data) + ' Arénaérméért?'))
      return
    busy = true
    button.disabled = true
    try {
      if (buy) account.rewards = await clubCall('buy', { item: id, quotedPrice: cost(id, data.sale, data) })
      else account.rewards = await clubCall('effect', { item: data.effect === id ? '' : id })
      if (root.isConnected) {
        const offsets = [...root.querySelectorAll('.goods')].map((el) => el.scrollLeft)
        render(account.rewards)
        root.querySelectorAll('.goods').forEach((el, i) => (el.scrollLeft = offsets[i]))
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
    if (account) await loadDesigns()
    render(account ? await refreshRewards() : { items: [], coins: 0 })
  } catch {
    root.textContent = 'A bolt most nem érhető el. Próbáld újra.'
  }
}
