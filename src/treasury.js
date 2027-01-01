import { currentAccount, clubCall } from './account.js'
import { treasures } from './treasures.js'
import { waitForDaily } from './daily-sync.js'
import { tr } from './languages.js'

import { prism, royalSets, copiedSet, pieceSets, gifts, arenaSet, founderSet, chosenSet, exoticSets, editions, ultra } from './piece-sets.js'
import { models, weeklySet } from './lots.js'
import { holidaySets } from './holiday.js'

function source(set) {
  if (set.prime) return 'Prime'
  if (set.special) return 'S.P.E.C.!AL'
  if (set.legend) return tr('Legendák kincstára')
  if (set.id === 'omega') return 'Új évi különlegességek'
  if (set === prism) return tr('Arénabolt')
  if (set.id === 'evolving' || set.id.startsWith('royal')) return 'Alapítói'
  if (set.copy) return set.rarity
  if (pieceSets.includes(set)) return set.wins ? set.wins + ' ' + tr('győzelem') : tr('Kezdőkészlet')
  if (set.model || models.includes(set) || set.signed) return tr('Aukciósház')
  if (set === founderSet || set === arenaSet) return tr('Exkluzív')
  if (set === ultra) return tr('Arénabolt')
  if (editions.includes(set)) return tr('Titkos bolt')
  if (holidaySets.includes(set)) return tr('Karácsonyi láda')
  if (exoticSets.includes(set)) return tr('Exotikus láda')
  if (set.id.startsWith('mosaic')) return tr('Kirakósok')
  return tr('Különleges jutalom')
}

function gallery(root, player, data) {
  const owned = data?.owned || player.owned || []
  const lots = owned.map(weeklySet).filter(Boolean)
  const sets = [...(player.arena ? royalSets(player.wins,currentAccount()?.rewards.legacy) : [prism]), ...gifts, ...pieceSets, arenaSet, founderSet, ...lots, ...owned.map(copiedSet).filter(Boolean),
    ...models.slice(2).filter(base => !lots.some(lot => lot.model === base.id))]
  const list = root.querySelector('.setCatalogue')
  const search = root.querySelector('input[type=search]')
  const mine = root.querySelector('input[type=checkbox]')
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
  function render() {
    const query = normalize(search.value.trim())
    const matches = sets.filter(set => {
      const have = chosenSet(set.id, player.wins, player.arena, owned)
      return (!mine.checked || have) && normalize([set.name,tr(set.name),source(set),tr(set.rarity || '')].join(' ')).includes(query)
    })
    root.querySelector('.setCount').textContent = matches.length + ' / ' + sets.length
    list.innerHTML = matches.map(set => {
      const have = chosenSet(set.id, player.wins, player.arena, owned)
      const sale = treasures.includes(set)
      const sold = data?.sold.includes(set.id)
      const path = (set.model || set.id) === 'wood' ? 'pieces' : 'sets/' + (set.model || set.id)
      const label = [set.rarity && tr(set.rarity), set === prism ? (have ? (player.arena ? '001/002' : '002/002') : '2 példány') : set.legend ? player.serials?.[set.id] || set.limit+' példány' : set.limit && '1/' + set.limit].filter(Boolean).join(' · ')
      return `<article class="treasureSet" data-set="${set.id}" style="--shine:${set.accent};--deep:${set.end || set.dark || '#67421e'}">
        <strong>${tr(set.name)}</strong>
        <small>${label}</small>
        <img loading="lazy" decoding="async" alt="" src="assets/${path}.webp" style="filter:hue-rotate(${set.hue || 0}deg)">
        ${have ? '<b>✓ '+tr('Saját készlet')+'</b>' : !sale ? '<b>'+source(set)+'</b>' :
          sold ? '<b>'+tr('Elkelt')+'</b>' : `<button class="secondary" data-buy="${set.id}" ${!data || data.balance<set.price?'disabled':''}>◈ ${set.price.toLocaleString('hu-HU')}</button>`}
      </article>`
    }).join('') || '<p>'+tr('Nincs találat')+'</p>'
  }
  search.oninput = mine.onchange = render
  render()
}

export function openTreasury(modal, player) {
  const account = currentAccount()
  modal('Kincsek','<section id="treasury">Betöltés…</section>')
  const root = document.getElementById('treasury')
  const call = (op, fields = {}) => clubCall('vault', {op, ...fields})
  async function load(op = 'treasury', item) {
    root.querySelectorAll('button').forEach(button => button.disabled = true)
    try {
      await waitForDaily()
      if (item) {
        const result = await call('buy', {item:item.id, price:item.price})
        Object.assign(account.player, {owned:result.owned, serials:result.serials})
        Object.assign(account.rewards, result)
      }
      const d = account ? await call(op) : null
      if (d) {
        account.rewards.coins = d.balance
        if (d.receipt) account.rewards.chests = (account.rewards.chests || 0) + d.receipt.chests
        document.dispatchEvent(new Event('arena:refresh'))
      }
      if (!root.isConnected) return
      const amount = (coins,boxes) => '◈ ' + coins + ' · ' + boxes + ' ' + tr('láda')
      root.innerHTML = `<div class="careerPanel">
        <p>Győzelmenként 10 érme, minden ötödikért egy láda is jár. A gép elleni és az online győzelmek számítanak.</p>
        ${d ? `<div>${tr('Havi győzelmek')} · ${d.monthly}</div>
          <progress value="${d.monthly%5}" max="5"></progress>
          <p>${tr('Összegyűjtve')} · ${amount(10*d.pending,d.boxes)}</p>
          <small>${tr('Nyitás')} · ${d.opens} · Budapest</small>
          <button id="collectMonthly" class="primary" ${d.coins||d.chests?'':'disabled'}>${tr('Átvétel')} · ${amount(d.coins,d.chests)}</button>
          <p>${tr('Egyenleg')} · ◈ ${d.balance}</p>
          ${d.receipt ? '<strong role="status">✓ '+amount(d.receipt.coins,d.receipt.chests)+'</strong>' : ''}
          <small>A korábbi hónapok jutalmait később is átveheted.</small>` :
          '<button class="primary" id="treasuryLogin">Bejelentkezés</button>'}
      </div><h3>Összes bábukészlet</h3>
      <input type="search" placeholder="Keresés a készletek között" aria-label="Keresés a készletek között">
      <div class="setFilters"><label><input type="checkbox"> Saját készletek</label><span class="setCount" aria-live="polite"></span></div>
      <div class="setCatalogue"></div>`
      gallery(root, player, d)
      if (!d) {
        root.querySelector('#treasuryLogin').onclick=()=>document.getElementById('account').click()
        return
      }
      root.querySelector('#collectMonthly').onclick=()=>load('collect')
      root.querySelector('.setCatalogue').onclick = event => {
        const button = event.target.closest('[data-buy]')
        if (!button || button.disabled) return
        const s = treasures.find(s => s.id === button.dataset.buy)
        if (confirm(tr('Vásárlás')+' · '+tr(s.name)+' · ◈ '+s.price+'?')) load('treasury',s)
      }
    } catch {
      root.innerHTML='<p role="alert">A művelet nem sikerült. Ellenőrizd a készletet és az egyenlegedet.</p><button class="secondary">Újra</button>'
      root.querySelector('button').onclick=()=>load()
    }
  }
  load()
}
