import { christmasActive, winterPacks, holidaySets, holidayItems, holidayComplete } from './holiday.js'
import { catalog } from './catalog.js'
import { dailyTasks } from './daily.js'
import { exoticSets } from './piece-sets.js'
import { chests, achievements, levelPrize, road } from './prizes.js'
import { chestIcon as chest, chestArt } from './chest-art.js'
import { trials } from './mosaic.js'
const rules = '<small>Gép ellen, gyors- és versenypartikban is teljesíthető.</small>'
export function chestView(d) {
  const opened = d.dailyOpened === d.questDate
  const inventory = (action, n, label) =>
    n
      ? `<div class="vaultActions"><strong>${chest(label)}${label} · ${n} db</strong><button class="secondary" data-action="${action}">Láda kinyitása</button><button class="primary" data-action="${action}" data-count="5" ${n < 5 ? 'disabled' : ''}>5 nyitása egyszerre</button>${[100, 1000].filter(size => n >= size).map(size => `<button class="primary" style="grid-column:1/-1" data-action="${action}" data-count="${size}">${size} láda nyitása egyszerre</button>`).join('')}</div>`
      : ''
  return `<article class="dailyVault"><h3>Napi láda</h3>
<button class="dailyBox" data-action="daily" ${opened ? 'disabled' : ''}>${chest(7)}<strong>${opened ? 'Ma már kinyitottad' : 'Kinyitom'}</strong></button>
<small>Naponta egy ingyenes nyitás. Éjfélkor frissül budapesti idő szerint.</small></article>
<article id="chests"><h3>Saját ládák · ${(d.chests || 0) + (d.purchasedChests || 0) + Object.values(winterPacks).filter(p=>p.winner !== 6 || christmasActive(d.questDate)).reduce((n, p) => n + (d[p.inventory] || 0), 0)}</h3>
${inventory('open', d.chests, 'Jutalomláda')}
${inventory('purchased', d.purchasedChests, 'Vásárolt láda')}
${inventory('key', d.keys, 'Kulcsos láda')}
${Object.entries(winterPacks).filter(([id])=>id !== 'christmas' || christmasActive(d.questDate))
  .map(([id, pack]) =>
    inventory(
      id,
      d[pack.inventory],
      id === 'christmas' ? 'Karácsonyi láda' : id === 'exotic' ? 'Exotikus láda' : 'Misztikus láda',
    ),
  )
  .join('')}
<small>Véletlen vásárolt láda · ${d.odds?.[0]??10}% Exotikus, ${d.odds?.[1]??20}% Misztikus. Jutalom-, napi és kulcsos láda · ${d.odds?.[2]??15}% Exotikus. Az esélyek a nem garantált nyitásokra vonatkoznak.</small>
<strong>${d.sinceExotic >= 40 ? 'A következő véletlen láda garantáltan Exotikus!' : 'Exotikus nélkül · ' + (d.sinceExotic || 0) + ' / 40'}</strong>
<small>A véletlen ládáknál 40 egymást követő, Exotikus nélküli nyitás után a 41. biztosan Exotikus. A téli csomagok külön készletet használnak.</small>
<strong>Napi kihívások · 12 feladat</strong>
<small>Gép ellen, gyors- és versenypartikban is teljesíthetők. A legjobb egy partiban elért eredményed számít. Naponta új feladatok várnak.</small>
<div class="dailyTasks">${dailyTasks(d.questDate)
    .map(([name, goal], i) => {
      const n = d.dailyTasks?.date === d.questDate ? (d.dailyTasks.scores[i] ?? 0) : 0
      const heading = i === 0 ? 'Egyszerű feladatok' : i === 6 ? 'Nehezebb feladatok' : ''
      return `${heading ? '<h3>' + heading + '</h3>' : ''}<div class="taskLine"><span>${name}${goal > 1 ? `<small>${n} / ${goal}</small>` : ''}</span><b>${n === goal ? '✓ Kész' : '+1 láda'}</b></div>`
    })
    .join('')}</div>
<details><summary>Exotikus bábukészletek · ${exoticSets.filter((s) => d.owned.includes(s.id)).length}/4</summary>
<small>Csak Exotikus ládából szerezhetők meg. </small>
${exoticSets.map((s) => `<div class="chestLine"><span class="arenaPair" style="--gift:url(assets/sets/${s.id}.webp)"><i></i><i></i></span>${s.name} ${d.owned.includes(s.id) ? '✓' : '🔒'}</div>`).join('')}</details>
<details><summary>Karácsonyi gyűjtemény · ${holidayItems.filter((id) => d.items.includes(id)).length + holidaySets.filter((s) => d.owned.includes(s.id)).length}/6</summary>
<small>A karácsonyi láda és a Lappföld háttér 2027. január 16-ig használható. ${d.odds?.[3]??20}% esély egy még hiányzó karácsonyi tárgyra. A teljes gyűjtemény után 40% kedvezmény a mitikus és exotikus bolti tárgyakra. Az akciók közül a nagyobb kedvezmény érvényes.</small>
${holidayItems.map((id) => `<div class="taskLine">${catalog[id].name}<b>${d.items.includes(id) ? '✓' : '🔒'}</b></div>`).join('')}
${holidaySets.map((s) => `<div class="chestLine"><span class="arenaPair" style="--gift:url(assets/sets/${s.id}.webp)"><i></i><i></i></span>${s.name} ${d.owned.includes(s.id) ? '✓' : '🔒'}</div>`).join('')}
${holidayComplete(d) ? '<strong>Gyűjtemény kész · −40% aktív</strong>' : ''}</details>
<details><summary>Ládatípusok</summary>
<small>A Faláda mellé három különböző típus kerül. A szerver súlyozottan sorsol közülük. Kulccsal legalább Aranyláda jár. </small>
${chests.map(([name, color, min, max, item], i) => `<div class="chestLine">${chest(i)}<div><strong>${name}</strong><small></small></div></div>`).join('')}</details></article>`
}
export async function revealChest(root, reveal) {
  const batch = reveal.results?.length >= 100
  const results = batch ? chests.flatMap(([name],winner) => {
    const group = reveal.results.filter(r => r.winner === winner)
    if (!group.length) return []
    const coins = group.reduce((sum,r) => sum + r.coins, 0)
    const label = group.length + ' × ' + name
    return [{winner, label, coins, item:group.find(r=>r.item)?.item, set:group.find(r=>r.set)?.set,
      notice:label + ' · ' + coins + ' érme'}]
  }) : reveal.results || [reveal]
  const stage = document.createElement('article')
  stage.className = 'opening'
  root.replaceChildren(stage)
  root.removeAttribute('aria-busy')
  const modal = document.getElementById('modal')
  modal.scrollTop = 0
  const art = r => {
    const item = catalog[r.item]
    const picture = r.founder ? '🔑' : item?.landmark ? `<img src="assets/backgrounds/${r.item}-mini.webp" alt="${item.name}">`
      : item?.light ? `<i style="background:repeating-conic-gradient(${item.light} 0 25%,${item.dark} 0 50%) 0 0/25% 25%"></i>`
      : item?.symbol || ''
    return `<span class="loot"><b>◈${r.coins}</b>${picture}${r.set ? `<i style="background:url(assets/sets/${r.set}.webp) 100% 0/600% 200%"></i>` : ''}</span>`
  }
  const box = r => {
    const type = r.founder ? 11 : trials.includes(r.label) ? r.label : r.winner
    const {style,symbol} = chestArt(type)
    return `<span class="boxArt" style="${style}"><i></i><b>${symbol}</b>${art(r)}</span>`
  }
  stage.innerHTML = `<h3>${reveal.label || (reveal.founder ? '♛ Alapító láda' : batch ? reveal.results.length + ' láda' : results.length===1 ? chests[reveal.winner][0] : 'Öt láda')}</h3>
    <button class="unlock" aria-label="Ládák felnyitása">${results.map(r=>`<span class="vaultRow">${box(r)}<span class="lootName">${r.founder ? 'Alapító láda' : r.label || chests[r.winner][0]}</span></span>`).join('')}</button>
    <small>Koppints a ládára!</small><button class="primary" data-dismiss hidden>Rendben</button>`
  stage.scrollIntoView({block:'nearest'})
  const button = stage.querySelector('.unlock')
  await new Promise(resolve=>{
    const finish = () => {modal.removeEventListener('close',finish); resolve()}
    modal.addEventListener('close',finish)
    button.onclick = finish
  })
  if (!modal.open || !stage.isConnected) return
  button.disabled = true
  button.classList.add('unlocked')
  stage.querySelector('small').textContent = ''
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await new Promise(resolve=>setTimeout(resolve,900))
  if (!modal.open || !stage.isConnected) return
  stage.querySelectorAll('.lootName').forEach((el,i)=>el.textContent=results[i].notice)
  if (batch) {
    const total = document.createElement('strong')
    total.textContent = reveal.notice
    button.before(total)
    modal.scrollTop = 0
  }
  stage.querySelector('small').innerHTML='Bezárás <span data-seconds>10</span> másodperc múlva'
  stage.querySelector('[data-dismiss]').hidden=false
  await new Promise((resolve) => {
    let left = 10
    const done = () => {
      clearInterval(timer)
      modal.removeEventListener('close', done)
      resolve()
    }
    const timer = setInterval(() => {
      if (!--left || !stage.isConnected || !modal.open) return done()
      stage.querySelector('[data-seconds]').textContent = left
    }, 1000)
    stage.querySelector('[data-dismiss]').onclick = done
    modal.addEventListener('close', done, { once: true })
  })
}
export function prizeView(tab, d) {
  const today = d.questDate
  const claim = (key, ready) =>
    d.claims.includes(key)
      ? '✓ Átvéve'
      : ready
        ? `<button class="secondary" data-action="bonus" data-key="${key}">Átvétel</button>`
        : ''
  if (tab === 5) {
    const { year, level, xp } = d.pass
    const next = level + 1
    return `<article class="passHero"><small>${year}/${year + 1} · Július 1. – június 30.</small>
 <h3>${level} / 50. szint · ${xp} XP</h3>
 <progress value="${Math.min(xp, 5000)}" max="5000"></progress>
 ${level === 50 ? 'Zenit megszerezve' : xp >= next * 100 ? `<button class="primary" data-action="pass" data-level="${next}">Átvétel · ${levelPrize(next)}</button>` : `${next * 100 - xp} XP a következő szintig · ${levelPrize(next)}`}
 <small>Győzelem +30, döntetlen +15, vereség +5, napi feladvány +20, heti kihívás +100 XP.</small>${rules}</article>
 <article><h3>50. szint · Zenit</h3><span class="arenaPair" style="--gift:url(assets/sets/zenith.webp)"><i></i><i></i></span>
 <details><summary>Az 50 szint jutalmai</summary>${Array.from({ length: 50 }, (_, i) => `<div class="taskLine">${i + 1}. ${levelPrize(i + 1)}<b>${i < level ? '✓' : (i + 1) * 100 + ' XP'}</b></div>`).join('')}</details></article>`
  }
  if (tab === 7)
    return (
      rules +
      achievements
        .map(
          ([name, goal, n], i) =>
            `<article><h3>${name}</h3>${goal}<strong>${n} ◈</strong>${claim('achievement' + i, d.earned.includes(i))}</article>`,
        )
        .join('')
    )
  const anniversary = d.joinedOn !== today && d.joinedOn.slice(5) === today.slice(5)
  return `<article><h3>Szerencsekártyák</h3>${d.card === today ? 'Ma már húztál.' : `Válassz egy lapot!<div class="luck">${[0, 1, 2].map((n) => `<button data-action="card" data-choice="${n}" aria-label="${n + 1}. lap">♞</button>`).join('')}</div>`}</article>
 <article><h3>Kincseskulcsok · ${d.keys}</h3>A Kincsesládák menüben különleges ládát nyithatsz velük.</article>
 <article><h3>Jutalomút · ${d.playCount} parti</h3>${rules}${road.map((n) => `<div>${n} parti · ${n * 2} ◈ ${claim('road' + n, d.playCount >= n)}</div>`).join('')}</article>
 <article><h3>Évfordulós ajándék</h3>${d.joinedOn.slice(5).replace('-', '. ')}. · 500 ◈ ${claim('year' + today, anniversary)}</article>
 <article><h3>Titkos küldetések</h3>${d.knightSecret ? 'Matt huszárral · 100 ◈ ' + claim('knightSecret', true) : 'Adj mattot huszárral · 100 érme'}<br>${d.darkSecret ? 'Gyors matt sötéttel · 150 ◈ ' + claim('darkSecret', true) : 'Adj mattot sötéttel legfeljebb 6 lépéspár alatt · 150 érme'}</article>`
}
