import { currentAccount, clubCall } from './account.js'
import { treasures } from './treasures.js'
import { waitForDaily } from './daily-sync.js'
import { tr } from './languages.js'

export function openTreasury(modal) {
  const account = currentAccount()
  modal('Kincseskamra','<section id="treasury">Betöltés…</section>')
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
        <strong>Havi kincsek</strong>
        <p>Győzelmenként 10 érme, minden ötödikért egy láda is jár. A gép elleni és az online győzelmek számítanak.</p>
        ${d ? `<div>${tr('Havi győzelmek')} · ${d.monthly}</div>
          <progress value="${d.monthly%5}" max="5"></progress>
          <p>${tr('A kamrában')} · ${amount(10*d.pending,d.boxes)}</p>
          <small>${tr('Nyitás')} · ${d.opens} · Budapest</small>
          <button id="collectMonthly" class="primary" ${d.coins||d.chests?'':'disabled'}>${tr('Átvétel')} · ${amount(d.coins,d.chests)}</button>
          <p>${tr('Egyenleg')} · ◈ ${d.balance}</p>
          ${d.receipt ? '<strong role="status">✓ '+amount(d.receipt.coins,d.receipt.chests)+'</strong>' : ''}
          <small>A korábbi hónapok jutalmait később is átveheted.</small>` :
          '<button class="primary" id="treasuryLogin">Bejelentkezés</button>'}
      </div><h3>Egyedi bábukészletek</h3>
      ${treasures.map(s=>{
        const mine = d?.owned.includes(s.id)
        const sold = d?.sold.includes(s.id)
        return `<button class="treasureSet" data-set="${s.id}" style="--shine:${s.accent};--deep:${s.end}" ${!d||sold||d.balance<s.price?'disabled':''}>
          <span class="arenaPair" style="--gift:url(assets/sets/${s.id}.webp)"><i></i><i></i></span>
          <span><small>${tr(s.rarity)} · 1/1</small><strong>${s.name}</strong>
          <b>${mine?'Saját készlet':sold?'Elkelt':'◈ '+s.price.toLocaleString('hu-HU')}</b></span></button>`
      }).join('')}`
      if (!d) {
        root.querySelector('#treasuryLogin').onclick=()=>document.getElementById('account').click()
        return
      }
      root.querySelector('#collectMonthly').onclick=()=>load('collect')
      for (const button of root.querySelectorAll('[data-set]')) button.onclick=()=>{
        const s=treasures.find(s=>s.id===button.dataset.set)
        if (confirm(tr('Vásárlás')+' · '+tr(s.name)+' · ◈ '+s.price+'?')) load('treasury',s)
      }
    } catch {
      root.innerHTML='<p role="alert">A művelet nem sikerült. Ellenőrizd a készletet és az egyenlegedet.</p><button class="secondary">Újra</button>'
      root.querySelector('button').onclick=()=>load()
    }
  }
  load()
}
