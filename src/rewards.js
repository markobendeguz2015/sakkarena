import { missions, progress, trophies } from './progress.js'
import { rewardBoards } from './themes.js'

const $ = (id) => document.getElementById(id)
const stars = (n) => n + ' csillag'

function chart(player, p) {
  const values = p.ratings.length ? p.ratings : [player.rating]
  const low = Math.min(...values),
    high = Math.max(...values)
  const pad = Math.max(5, Math.round((high - low) * 0.16))
  const top = high + pad,
    bottom = low - pad
  const x = (i) => 48 + (340 * i) / Math.max(1, values.length - 1)
  const y = (v) => 14 + (118 * (top - v)) / (top - bottom)
  const points = values.map((v, i) => x(i) + ',' + y(v)).join(' ')
  const last = values.length - 1
  const grid = [top, Math.round((top + bottom) / 2), bottom]
    .map(
      (v) =>
        `<path d="M46 ${y(v)}H392" stroke="#ffffff26"/><text x="38" y="${y(v) + 4}" text-anchor="end" fill="#cdc4dd" font-size="12">${v}</text>`,
    )
    .join('')
  return `<h3>Élő-pontszám <span>${player.rating}</span></h3>
    <div class="ratingPlot">
    <svg viewBox="0 0 404 150" role="img" aria-label="Élő-pontszám az utolsó ${last} játszmában">
      <defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="#8ef0c2" stop-opacity=".36"/><stop offset="1" stop-color="#8ef0c2" stop-opacity="0"/></linearGradient></defs>
      ${grid}
      <polygon points="48,145 ${points} ${x(last)},145" fill="url(#area)"/>
      <polyline points="${points}" stroke="#8ef0c2" stroke-width="3" stroke-linejoin="round" fill="none"/>
      ${values.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="#8ef0c2"><title>${v} pont</title></circle>`).join('')}
      <circle id="plotDot" r="6" fill="#ffda91" stroke="#382447" stroke-width="2"/>
    </svg>
    <output id="plotValue" for="plotStep"></output>
    <input type="range" min="0" max="${last}" value="${last}" id="plotStep" aria-label="Parti kiválasztása" ${last ? '' : 'hidden'}>
    </div>
    <p class="note">${last ? 'A csúszkával megnézheted, hogyan változott a pontszámod az egyes partik után.' : 'A következő befejezett parti után megjelenik az első változás. A grafikon legfeljebb 30 partit mutat.'}</p>`
}

function connectChart(player, p) {
  const values = p.ratings.length ? p.ratings : [player.rating]
  const dots = document.querySelectorAll('.ratingPlot circle')
  const range = $('plotStep')
  range.oninput = () => {
    const i = Number(range.value)
    for (const a of ['cx', 'cy']) $('plotDot').setAttribute(a, dots[i].getAttribute(a))
    const delta = values[i] - values[i - 1]
    $('plotValue').textContent =
      (i ? i + '. parti' : 'Kiindulás') +
      ' · ' +
      values[i] +
      ' pont' +
      (i ? ' (' + (delta > 0 ? '+' : '') + delta + ')' : '')
  }
  range.oninput()
}

export function statisticsPanel(player, modal) {
  const p = progress(player.progress)
  const rows = [
    ['Élő-pontszám', player.rating],
    ['Győzelmek', player.wins],
    ['Vereségek', player.losses],
    ['Győzelmi sorozat', p.streak],
    ['Csillagok', p.stars],
  ]
  modal(
    'Statisztikák',
    `<table class="rankTable" id="statistics"><tbody>${rows.map(([name, value]) => `<tr><th scope="row">${name}</th><td>${value}</td></tr>`).join('')}</tbody></table>`,
  )
}

export function rewardsPanel({ player, icon, modal, theme, apply, puzzle, second }) {
  const p = progress(player.progress)
  const tasks = missions(player)
  const medals = trophies(player)
  modal(
    second ? 'Második játékos jutalmai' : 'Jutalmak és fejlődés',
    `
    <div id="rewardHub">
      <div class="rewardStats">
        <span>${icon('star')}<strong>${p.stars}</strong>Csillag</span>
        <span>${icon('flag')}<strong>${p.streak}</strong>Győzelmi sorozat</span>
        <span>${icon('trophy')}<strong>${p.best}</strong>Leghosszabb</span>
      </div>
      <nav class="rewardTabs" aria-label="Jutalmak">
        <button data-panel="missions">Küldetések</button><button data-panel="trophies">Trófeák</button><button data-panel="rating">Élő-grafikon</button>
      </nav>
      <section id="missions">
        <h3>Ma <span>${tasks.filter((t) => t.done).length} / 3</span></h3>
        ${tasks
          .map(
            (
              t,
            ) => `<div class="quest ${t.done ? 'done' : ''}">${icon(t.done ? 'check' : t.key === 'puzzleDay' ? 'lightbulb' : t.key === 'wonDay' ? 'crown' : 'chess-knight')}
          <span>${t.title}${t.done ? '<span class="sr"> · Kész</span>' : ''}</span>
          <b>+${t.stars} ${icon('star')}</b></div>`,
          )
          .join('')}
        ${tasks[2].done ? '' : '<button id="playDaily" class="secondary">Napi feladvány megnyitása</button>'}
        <h3>Jutalomtáblák</h3>
        <div class="rewardBoards">${rewardBoards
          .map(([id, t]) => {
            const locked = p.stars < t.stars
            return `<button data-theme="${id}" style="--light:${t.light};--dark:${t.dark}" ${locked ? 'disabled' : ''} aria-pressed="${theme === id}">
            <span class="boardSample"></span>${t.name}
            <small>${locked ? icon('lock') + p.stars + ' / ' + t.stars : theme === id ? 'Használatban' : 'Kiválasztás'}</small></button>`
          })
          .join('')}</div>
        <p class="note">A feladatok éjfélkor frissülnek. A csillagaid megmaradnak, a táblák automatikusan feloldódnak.</p>
      </section>
      <section id="trophies" hidden>
        <h3>Megszerzett trófeák <span>${medals.filter((m) => m.earned).length} / ${medals.length}</span></h3>
        <div class="trophyGrid">${medals
          .map(
            (m) => `<div class="medal ${m.earned ? 'earned' : ''}">
          ${icon(m.icon)}<span><strong>${m.name}</strong><small>${m.text}</small>
          <b>${m.earned ? 'Megszerezve' : Math.min(m.value, m.goal) + ' / ' + m.goal}</b></span></div>`,
          )
          .join('')}</div>
      </section>
      <section id="rating" hidden>${chart(player, p)}</section>
    </div>`,
  )
  const tabs = document.querySelectorAll('#rewardHub [data-panel]')
  for (const tab of tabs)
    tab.onclick = () => {
      for (const b of tabs) {
        b.setAttribute('aria-pressed', b === tab)
        $(b.dataset.panel).hidden = b !== tab
      }
    }
  tabs[0].click()
  if ($('playDaily')) $('playDaily').onclick = puzzle
  for (const b of document.querySelectorAll('.rewardBoards button'))
    b.onclick = () => apply(b.dataset.theme)
  connectChart(player, p)
  $('modal').scrollTop = 0
}

export function matchReward(match, icon) {
  const { player, local } = match.rewardUndo || {}
  const lines = []
  for (const receipt of [player, local]) {
    if (![1, 2, 3].includes(receipt?.earned)) continue
    const white = (match.options.side === 'w') === (receipt === player)
    const label = local ? (white ? 'Világos' : 'Sötét') : 'Napi küldetés ·'
    lines.push(label + ' +' + stars(receipt.earned))
  }
  return lines.length ? `<p class="earnedStars">${icon('star')}${lines.join(' · ')}</p>` : ''
}

export function mateCelebration(icon) {
  return `<div class="mateBurst" aria-hidden="true">${icon('crown')}
    ${Array.from({ length: 18 }, (_, i) => `<i style="--angle:${20 * i}deg;--reach:${52 + (i % 4) * 13}px;--delay:${100 + (i % 3) * 70}ms"></i>`).join('')}
  </div>`
}
