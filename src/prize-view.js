import { dailyTasks } from './daily.js'
import { exoticSets } from './piece-sets.js'
import { chests, achievements, levelPrize, road } from './prizes.js'
const chest = (i) =>
  `<span class="treasure" style="--metal:${chests[i][1]}" aria-hidden="true"><i>◆</i></span>`
const rules =
  '<small>Két bejelentkezett játékos gyors- és versenypartijai számítanak, ha mindketten léptek.</small>'
export function chestView(d) {
  const opened = d.dailyOpened === d.questDate
  return `<article class="dailyVault"><h3>Napi láda</h3>
<button class="dailyBox" data-action="daily" ${opened ? 'disabled' : ''}>${chest(0)}<strong>${opened ? 'Ma már kinyitottad' : 'Kinyitom'}</strong></button>
<small>Naponta egy ingyenes nyitás. Éjfélkor frissül budapesti idő szerint.</small></article>
<article id="chests"><h3>Saját ládák · ${(d.chests || 0) + (d.purchasedChests || 0)}</h3>
${d.chests ? '<button class="primary" data-action="open">Jutalomláda nyitása</button>' : ''}
${d.purchasedChests ? `<button class="secondary" data-action="purchased">Vásárolt láda nyitása · ${d.purchasedChests} db</button>` : ''}
${d.keys ? `<button class="secondary" data-action="key">Kulcsos láda · ${d.keys} kulcs</button>` : ''}
<small>Vásárolt láda · 10% Exotikus, 20% Misztikus. Egyéb ládák · 15% Exotikus. Az esélyek a nem garantált nyitásokra vonatkoznak.</small>
<strong>${d.sinceExotic >= 40 ? 'A következő láda garantáltan Exotikus!' : 'Exotikus nélkül · ' + (d.sinceExotic || 0) + ' / 40'}</strong>
<small>40 egymást követő, Exotikus nélküli nyitás után a 41. biztosan Exotikus.</small>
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
<small>Csak Exotikus ládából szerezhetők meg. Minden ilyen nyitásnál kapsz egy hiányzó készletet a többi jutalom mellé.</small>
${exoticSets.map((s) => `<div class="chestLine"><span class="arenaPair" style="--gift:url(assets/sets/${s.id}.webp)"><i></i><i></i></span>${s.name} ${d.owned.includes(s.id) ? '✓' : '🔒'}</div>`).join('')}</details>
<details><summary>A hat ládatípus</summary>
<small>A Faláda mellé három különböző típus kerül. A szerver súlyozottan sorsol közülük. Kulccsal legalább Aranyláda jár. Ha már minden tárgyad megvan az adott kategóriából, érmét kapsz helyette.</small>
${chests.map(([name, color, min, max, item], i) => `<div class="chestLine">${chest(i)}<div><strong>${name}</strong><small>${[max && min + '–' + max + ' érme', item && item + ' tárgy'].filter(Boolean).join(' + ')}</small></div></div>`).join('')}</details></article>`
}
export async function revealChest(root, { options, winner, notice, set }) {
  const speed = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 510
  const stage = document.createElement('article')
  stage.className = 'opening'
  stage.setAttribute('role', 'status')
  root.replaceChildren(stage)
  document.getElementById('modal').scrollTop = 0
  for (const i of [...options, winner]) {
    if (!stage.isConnected) return
    stage.innerHTML = chest(i) + '<h3>' + chests[i][0] + '</h3>'
    await new Promise((resolve) => setTimeout(resolve, speed))
  }
  if (set)
    stage.insertAdjacentHTML(
      'beforeend',
      `<span class="arenaPair" style="--gift:url(assets/sets/${set}.webp)"><i></i><i></i></span>`,
    )
  stage.insertAdjacentHTML('beforeend', `<strong>${notice}</strong>`)
  await new Promise((resolve) => setTimeout(resolve, set ? 2500 : 950))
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
 <article><h3>Kincseskulcsok · ${d.keys}</h3>A Kincsesládák menüben különleges ládát nyithatsz velük.
 <h3>Aranyalma · ${d.apples}</h3><small>Bekapcsolva egyszer megvédi a győzelmi sorozatodat egy vereségnél vagy döntetlennél.</small>
 ${d.apples ? `<button class="secondary" data-action="apple">${d.protectNext ? 'Védelem kikapcsolása' : 'Védelem bekapcsolása'}</button>` : ''}</article>
 <article><h3>Jutalomút · ${d.playCount} parti</h3>${rules}${road.map((n) => `<div>${n} parti · ${n * 2} ◈ ${claim('road' + n, d.playCount >= n)}</div>`).join('')}</article>
 <article><h3>Évfordulós ajándék</h3>${d.joinedOn.slice(5).replace('-', '. ')}. · 500 ◈ ${claim('year' + today, anniversary)}</article>
 <article><h3>Titkos küldetések</h3>${d.knightSecret ? 'Matt huszárral · 100 ◈ ' + claim('knightSecret', true) : '🔒 Rejtett küldetés I.'}<br>${d.darkSecret ? 'Gyors matt sötéttel · 150 ◈ ' + claim('darkSecret', true) : '🔒 Rejtett küldetés II.'}</article>`
}
