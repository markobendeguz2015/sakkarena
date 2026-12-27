import { chestIcon } from './chest-art.js'
import { catalog, hasItem } from './catalog.js'
import { available, costs, pyramid, annual, specialBoxes, relics, feats } from './mosaic.js'

function button(kind, label, item = '', enabled = true) {
  return `<button class="secondary" data-action="mosaic" data-kind="${kind}" data-item="${item}" ${enabled ? '' : 'disabled'}>${label}</button>`
}
export function featView(d) {
  return feats
    .map(
      ([name, goal, coins], i) =>
        `<article><h3>${name}</h3>${goal}<strong>${coins} ◈</strong>${d.claims.includes('feat' + i) ? '✓ Átvéve' : d.feats?.includes(i) ? button('feat', 'Átvétel', i) : ''}</article>`,
    )
    .join('')
}
export function mosaicView(d, player) {
  const meter = (k) =>
    `<progress max="${costs[k]}" value="${available(d, k)}"></progress><small>${available(d, k)} / ${costs[k]}</small>`
  const ready = (k) => available(d, k) >= costs[k]
  const opts = (n) =>
    Array.from({ length: n }, (_, i) => '<option>' + String(i + 1).padStart(2, '0') + '</option>').join('')
  const pool = Object.keys(catalog).filter((id) => !catalog[id].chestOnly && !hasItem(id, player, d))
  const choices = (d.offer || []).filter((id) => pool.includes(id))
  const step = d.pyramid || 0
  return `<div class="mosaics">
  <article><h3>Kirakósok · ${d.playCount} parti</h3>Minden befejezett parti 5 csillagot, 1 térképdarabot és 1 szilánkot ér. Gép ellen, gyors- és versenypartiban is számít, ha mindketten léptetek.</article>
  ${[
    ['egg', 'Rejtélyes tojás', 'Kikeltetés'],
    ['stars', 'Szerencsecsillagok', 'Beváltás'],
    ['secret', 'Kincses térkép', 'Titkos láda nyitása'],
  ]
    .map(
      ([key, title, action]) =>
        `<article><h3>${title}</h3>${chestIcon(specialBoxes[key])}${meter(key)}${button(key, action, '', ready(key))}</article>`,
    )
    .join('')}
  <article><h3>Választható jutalom</h3>10 partinként egy tárgyat választhatsz a még hiányzókból.${meter('choice')}${choices.length ? choices.map((k) => button('choice', catalog[k].name, k)).join('') : pool.length ? button('draw', 'Három ajánlat sorsolása', '', ready('choice')) : 'Minden tárgy megvan.'}</article>
  ${['birthday', 'anniversary']
    .map(
      (k) =>
        `<article><h3>${specialBoxes[k]}</h3>${chestIcon(specialBoxes[k])}${
          k === 'birthday' && !d.birthday
            ? `<small>Csak egyszer állítható be. A hónapot és a napot mentjük.</small><div><select aria-label="Hónap" id="birthMonth">${opts(12)}</select><select aria-label="Nap" id="birthDay">${opts(31)}</select></div>${button('date', 'Születésnap mentése')}`
            : `<small>Évente egyszer · ${(k === 'birthday' ? d.birthday : d.joinedOn.slice(5)).replace('-', '. ')}.</small>${button(k, d[k + 'Year'] === d.questDate.slice(0, 4) ? 'Idén már kinyitottad' : 'Láda kinyitása', '', annual(d, k))}`
        }</article>`,
    )
    .join('')}
  <article><h3>Aranyjegy</h3>30 partinként egy normál bolti tárgy ingyen.${meter('ticket')}${pool.length ? `<select id="goldItem" aria-label="Ajándék">${pool.map((id) => `<option value="${id}">${catalog[id].name}</option>`).join('')}</select>${button('ticket', 'Jegy beváltása', '', ready('ticket'))}` : 'Minden tárgy megvan.'}</article>
  <article><h3>Szerencsepiramis</h3>${pyramid.map((n, i) => `<div class="taskLine">${n} parti · ${[25, 50, 100, 200, 500][i]} ◈ ${i < step ? '✓' : i === step ? button('pyramid', 'Átvétel', i, d.playCount >= n) : '🔒'}</div>`).join('')}</article>
  <article><h3>Szilánkok · Bábukészletek</h3>${meter('forge')}25 szilánkért kiválaszthatsz egy készletet. A tojás, a csillagok és a különleges ládák véletlenszerűen adnak egy hiányzó készletet, teljes gyűjteménynél egy kulcsot.
  ${relics.map((s) => `<div class="mosaicSet" style="--shine:${s.accent}"><span class="arenaPair" style="--gift:url(assets/sets/${s.id}.webp)"><i></i><i></i></span><strong>${s.name} · ${s.rarity}</strong>${d.owned.includes(s.id) ? '✓ Megvan' : button('forge', s.name, s.id, ready('forge'))}</div>`).join('')}</article></div>`
}
