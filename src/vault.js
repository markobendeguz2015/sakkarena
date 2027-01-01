import { collection, legends, prime } from './solstice.js'
import { chestIcon } from './chest-art.js'
import { trials } from './mosaic.js'
import { clubCall, currentAccount } from './account.js'
import { prism, editions, ultra } from './piece-sets.js'
import { revealChest } from './prize-view.js'
const api = (op, fields = {}) => clubCall('vault', { op, ...fields })
const optionList = editions.map((s) => '<option value="' + s.id + '">' + s.name + '</option>').join('')
export function ultraCard(root,data,refresh,set=ultra) {
  const special = set === prism
  const sold = special ? data.prismSold : data.ultraSold
  const price = special ? '200 000' : '356 000'
  const account=currentAccount()
  const owned=data.owned?.includes(set.id) || (special && account?.player.arena)
  const button=document.createElement('button')
  button.type='button'
  button.className='ultraCard'
  button.innerHTML=`<span class="arenaPair" style="--lot-hue:${set.hue || 0}deg;--gift:url(assets/sets/${set.model || set.id}.webp)"><i></i><i></i></span>
    <span><strong>${set.name}</strong><small>${special ? 'Speciális · '+(account?.player.arena?'001/002':'002/002') : 'Mágikus · 001/001'}</small>
    <b>${owned?'Saját készlet':sold?'Elkelt':price+' Arénaérme'}</b></span>`
  button.disabled=!account||owned||sold||data.coins<set.price
  button.onclick=async e=>{
    e.stopPropagation()
    if(!confirm(set.name+' · Megveszed '+price+' Arénaérméért?'))return
    button.disabled=true
    try {
      const result=await api('buy',{item:set.id,price:set.price})
      Object.assign(account.rewards,result)
      Object.assign(account.player,{owned:result.owned,serials:result.serials})
      document.dispatchEvent(new Event('arena:refresh'))
    } catch {alert('A vásárlás nem sikerült. Ellenőrizd a készletet és az egyenlegedet.')}
    await refresh()
  }
  root.append(button)
}
export async function secretShop() {
  const dialog = document.createElement('dialog')
  dialog.className = 'rareShop'
  dialog.innerHTML =
    '<button class="secondary">Bezárás</button><h2>Titkos bolt</h2><section>Betöltés…</section>'
  document.body.append(dialog)
  dialog.onclose = () => dialog.remove()
  dialog.querySelector('button').onclick = () => dialog.close()
  dialog.showModal()
  const root = dialog.querySelector('section')
  async function render(op, fields) {
    try {
      const { omegaSold, dragon, stock, coins, serials, owned, cfg, ultraSold } = await api(op, fields)
      const account = currentAccount()
      Object.assign(account.rewards, { dragon, coins, serials, owned })
      account.player.owned = owned
      account.player.serials = serials
      document.dispatchEvent(new Event('arena:refresh'))
      root.innerHTML = '<strong>◈ ' + coins + ' Arénaérme</strong>'
      ultraCard(root,{coins,owned,ultraSold},()=>render('shop'))
      specialCard(root,collection.at(-1),{coins,owned,omegaSold},()=>render('shop'))
      const card = document.createElement('article')
      card.innerHTML = '<span class="dragonPreview" aria-hidden="true"></span><strong>Sárkánykirály</strong><small>Animált profilkeret · meghívással</small><button class="secondary"></button>'
      const buy = card.querySelector('button')
      buy.textContent = dragon ? 'Saját · aktív' : '250 000 Arénaérme'
      buy.disabled = dragon || coins < 250000
      buy.onclick = () => {
        if (!confirm('Megveszed a Sárkánykirályt 250 000 Arénaérméért?')) return
        buy.disabled = true
        render('buy',{item:'dragon',price:250000})
      }
      root.append(card)
      for (const s of editions) {
        const left = stock.find((x) => x.id === s.id).left
        const tier = cfg.tiers[cfg.labels[s.id]]
        const card = document.createElement('article')
        card.style.borderColor = tier?.color || s.accent
        card.innerHTML = `<span class="arenaPair" style="--gift:url(assets/sets/${s.id}.webp)"><i></i><i></i></span><strong>${s.name}</strong><small></small><button class="secondary"></button>`
        const label = card.querySelector('small')
        label.style.color = tier?.color || s.accent
        label.textContent = (tier?.name || 'Speciális') + ' · ' + left + '/' + s.limit + ' elérhető'
        const button = card.querySelector('button')
        button.textContent = serials[s.id]
          ? 'Saját · ' + serials[s.id]
          : left
            ? s.price + ' érme'
            : 'Elfogyott'
        button.disabled = !!serials[s.id] || !left || coins < s.price
        button.onclick = () => {
          if (!confirm(s.name + ' · Megveszed ' + s.price + ' érméért?')) return
          button.disabled = true
          render('buy', { item: s.id, price: s.price })
        }
        root.append(card)
      }
    } catch {
      root.textContent = 'A bolt vagy a készlet nem elérhető. Nyisd meg újra.'
    }
  }
  await render('shop')
}
export function vaultPanel(top, target) {
  const box = document.createElement('details')
  box.className = 'vaultAdmin'
  box.innerHTML = `<summary>♛ Alapítói eszközök</summary>
 <details><summary>Ládák próbanyitása</summary><small>A próba nem fogyaszt ládát és nem ad jutalmat.</small>
 <div id="trialIcon"></div><select id="trialKind" aria-label="Ládatípus">${trials.map((name,i)=>`<option value="${i}">${name}</option>`).join('')}</select>
 <button data-op="trial">Próbanyitás</button><section id="trialStage"></section></details>
 <button data-op="preview">Játékosként megtekintés</button>
 <button data-op="shop">Titkos bolt</button>
 <button data-op="founder">${chestIcon(11)}Titkos Alapító láda · napi 1 kulcs és 1–20 érme</button>
 <label>Saját győzelmi üzenet<input id="victoryText" maxlength="100"></label><button data-op="victory">Üzenet mentése</button>
 <details><summary>Ládaesélyek</summary>
 ${['Vásárolt · Exotikus', 'Vásárolt · Misztikus', 'Jutalom, napi és kulcsos · Exotikus', 'Karácsonyi · tárgy'].map((n) => `<label>${n} (%)<input type="number" min="0" max="100" required></label>`).join('')}
 <small>Az első két érték összege legfeljebb 100%. A garantált nyitások megmaradnak.</small>
 <button data-op="odds">Esélyek mentése</button></details>
 <details><summary>Saját ritkaságok</summary>
 <label>Név<input id="rarityName" maxlength="24"></label><input aria-label="Szín" type="color" value="#89edff">
 <button data-op="tier">Ritkaság létrehozása</button>
 <label>Készlet<select id="edition">${optionList}</select></label>
 <label>Ritkaság<select id="rarity"></select></label><button data-op="label">Hozzárendelés</button></details>
 <details><summary>Játékos kezelése</summary>
 <small>Használd az alábbi játékoskeresőt, majd válassz címzettet.</small><strong id="recipientName"></strong>
 <button data-op="access" data-allow="yes">Meghívás a titkos boltba</button>
 <button data-op="access">Hozzáférés visszavonása</button>
 <textarea maxlength="360" placeholder="Koronás adminüzenet"></textarea><button data-op="letter">♛ Küldés a postaládába</button>
 <small>Az utolsó 30 automatikus vagy kézi mentés. A visszaállítás a profil eredményeit lecseréli, a hiányzó tárgyakat hozzáadja.</small>
 <button data-op="backup">Mentés most</button><button data-op="history">Mentések betöltése</button>
 <select aria-label="Mentés" id="snapshots"></select><button data-op="restore">Profil helyreállítása</button></details><p role="status"></p>`
  top.append(box)
  const q = (s) => box.querySelector(s)
  const showTrial = () => { q('#trialIcon').innerHTML = chestIcon(Number(q('#trialKind').value)) }
  q('#trialKind').onchange = showTrial
  showTrial()
  const status = q('p')
  const inputs = [...box.querySelectorAll('input[type=number]')]
  for (const b of box.querySelectorAll('button')) b.className = 'secondary'
  function change() {
    q('#recipientName').textContent = target.selectedOptions[0]?.text || ''
    q('#snapshots').replaceChildren()
  }
  target.addEventListener('change', change)
  new MutationObserver(change).observe(target, { childList: true })
  async function refresh() {
    const { cfg, victory, opened } = await api('config')
    inputs.forEach((el, i) => (el.value = (cfg.odds || [10, 20, 15, 20])[i]))
    q('#victoryText').value = victory
    q('[data-op=founder]').disabled = opened
    const list = q('#rarity')
    list.replaceChildren(new Option('Speciális', '-1'))
    cfg.tiers.forEach((t, i) => list.add(new Option(t.name, i)))
    const set = q('#edition')
    set.onchange = () => (list.value = cfg.labels[set.value] ?? -1)
    set.onchange()
  }
  box.ontoggle = () => {
    if (box.open) refresh().catch(() => (status.textContent = 'Nem sikerült betölteni.'))
  }
  box.onclick = async (e) => {
    const b = e.target,
      op = b.dataset.op
    if (!op) return
    if(op==='trial'){
      b.disabled=true
      const stage=q('#trialStage')
      try {
        await revealChest(stage,await api('trial',{item:Number(q('#trialKind').value)}))
        stage.replaceChildren()
      } catch {stage.textContent='A próba nem sikerült.'}
      finally {b.disabled=false}
      return
    }
    if (op === 'shop') return secretShop()
    const id = target.value
    if (['access', 'backup', 'history', 'restore', 'letter'].includes(op) && !id) {
      status.textContent = 'Előbb válassz játékost!'
      return
    }
    const snapshot = Number(q('#snapshots').value)
    if (
      op === 'restore' &&
      (!snapshot || !confirm('Visszaállítod a kiválasztott mentést? ' + q('#recipientName').textContent))
    )
      return
    if (op === 'odds' && inputs.some((el) => !el.reportValidity())) return
    b.disabled = true
    try {
      const result = await api(op, {
        target: id,
        snapshot,
        allow: b.dataset.allow === 'yes',
        values: inputs.map((el) => el.valueAsNumber),
        name: q('#rarityName').value,
        color: q('[type=color]').value,
        item: q('#edition').value,
        index: Number(q('#rarity').value),
        text: op === 'letter' ? q('textarea').value : q('#victoryText').value,
      })
      if (op === 'preview' && result.allowed) {
        sessionStorage.setItem('previewOwner', currentAccount().id)
        location.reload()
        return
      }
      if (result.history && target.value === id)
        q('#snapshots').replaceChildren(
          ...result.history.map(
            (r) =>
              new Option(
                new Date(r.at).toLocaleString('hu-HU') +
                  ' · ' +
                  r.wins +
                  ' Gy / ' +
                  r.losses +
                  ' V · ' +
                  r.count +
                  ' tárgy',
                r.id,
              ),
          ),
        )
      if (op === 'victory') currentAccount().rewards.victoryText = q('#victoryText').value
      status.textContent = result.notice || 'Mentések száma · ' + (result.history?.length || 0)
      if (op === 'tier' || op === 'label') await refresh()
      if (op === 'founder') {
        b.textContent = result.notice
        const account = currentAccount()
        account.rewards = { ...account.rewards, coins: result.balance, keys: result.keys }
        const stage = document.createElement('section')
        b.after(stage)
        await revealChest(stage, { winner: 5, coins: result.coins, notice: result.notice, founder: true })
        stage.remove()
        return
      }
    } catch {
      status.textContent = 'Sikertelen művelet. Ellenőrizd a megadott adatokat.'
    }
    b.disabled = false
  }
}

function specialCard(root,s,data,refresh) {
  const account = currentAccount()
  const owned = data.owned?.includes(s.id)
  const pieces = s.slot === 'pieces'
  const active = data.specials?.[s.slot] === s.id
  const sold = s.legend ? data.left?.[s.id] === 0 : pieces && data.omegaSold
  const price = s.price.toLocaleString('hu-HU') + ' ◈'
  const card = document.createElement('article')
  card.className = 'divine'
  card.dataset.tier = s.rarity || 'Isteni'
  const art = pieces ? '<span class="arenaPair" style="--gift:url(assets/sets/'+s.id+'.webp)"><i></i><i></i></span>' :
    '<span class="solArt '+s.id+'" aria-hidden="true"></span>'
  const stock = !s.legend ? '' : owned ? 'Saját · '+data.serials[s.id] :
    data.left ? 'Elérhető · '+data.left[s.id]+' / '+s.limit : s.limit+' példány'
  card.innerHTML = art + '<strong>'+s.name+'</strong><small>'+card.dataset.tier+' · '+s.description+'</small>'+
    (stock ? '<b>'+stock+'</b>' : '')+'<button class="secondary"></button>'
  const button = card.querySelector('button')
  button.textContent = owned ? pieces ? 'Saját · Profil → Bábukészletek' : active ? 'Kikapcsolás' : 'Bekapcsolás' :
    sold ? 'Elkelt' : price
  button.disabled = !account || (owned ? pieces : sold || data.coins < s.price)
  button.onclick = async () => {
    if (!owned && !confirm(s.name+' · Megveszed '+price+' összegért?')) return
    button.disabled = true
    try {
      const result = await api(s.legend ? (owned ? 'legendEquip' : 'legendBuy') :
        owned ? 'equipSpecial' : pieces ? 'buy' : 'purchaseSpecial',
        {item:s.id,price:s.price,enabled:!active})
      Object.assign(account.rewards,result)
      account.player.owned = result.owned
      if (result.serials) account.player.serials = result.serials
      document.dispatchEvent(new Event('arena:refresh'))
    } catch { alert('Nem sikerült. Ellenőrizd a készletet és az egyenlegedet.') }
    await refresh()
  }
  root.append(card)
}

export function specialShop() {
  const dialog = document.createElement('dialog')
  dialog.className = 'rareShop solShop'
  dialog.innerHTML = '<button class="secondary">Bezárás</button><h2>Különlegességek</h2><p></p><section></section>'
  document.body.append(dialog)
  dialog.onclose = () => dialog.remove()
  dialog.querySelector('button').onclick = () => dialog.close()
  dialog.showModal()
  const groups = [
    ['S.P.E.C.!AL', legends.filter(item => item.special)],
    ['Legendák kincstára', legends.filter(item => !item.special)],
    ['Új évi különlegességek', collection],
    ['Prime', prime],
  ]
  let items = groups[0][1]
  const tabs = document.createElement('div')
  tabs.className = 'earnTabs specialTabs'
  dialog.querySelector('h2').after(tabs)
  for (const [label, products] of groups) {
    const button = document.createElement('button')
    button.textContent = label
    button.setAttribute('aria-pressed', String(items === products))
    button.onclick = () => {
      items = products
      for (const other of tabs.children) other.setAttribute('aria-pressed', String(other === button))
      showItems()
    }
    tabs.append(button)
  }
  const root = dialog.querySelector('section'), info = dialog.querySelector('p')
  let data
  function showItems() {
    if (!data) return
    root.replaceChildren()
    for (const item of items) specialCard(root,item,data,render)
  }
  async function render() {
    try {
      const account = currentAccount()
      data = account ? await api('legends') : {}
      info.textContent = account ? 'Egyenleg · '+data.coins.toLocaleString('hu-HU')+' Arénaérme' : 'Vásárláshoz jelentkezz be.'
      showItems()
    } catch { info.textContent = 'A bolt most nem érhető el.' }
  }
  render()
}
