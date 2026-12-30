import { weeklySet } from './lots.js'
import { holidaySets } from './holiday.js'
import {
  royalSets, prism, exoticSets,
  gifts,
  founderSet,
  arenaSet,
  activeSet,
  copiedSet, atlas,
  highestSet,
  pieceSets,
} from './piece-sets.js'

const $ = (id) => document.getElementById(id)
const lockedFor = (player, set) => set.wins > player.wins && !player.owned?.includes(set.id)
const nextSet = (player) => pieceSets.find((set) => lockedFor(player, set))

function preview(set) {
  if ([arenaSet, founderSet].includes(set) || set.model || gifts.includes(set))
    return `<span class="arenaPair" style="--lot-hue:${set.hue || 0}deg;--gift:${atlas(set)}" aria-hidden="true"><i></i><i></i></span>`
  const i = pieceSets.indexOf(set)
  return `<span aria-hidden="true" class="pairPreview" style="background-position:${((i % 4) * 100) / 3}% ${Math.floor(i / 4) * 50}%"></span>`
}

function progress(player) {
  const wins = player.wins
  const next = nextSet(player)
  return next ? `${next.name} · még ${next.wins - wins} győzelem` : 'Minden készletet megszereztél!'
}

export function unlockNotice(player) {
  if (!player) return ''
  const set = highestSet(player.wins)
  if (set.wins !== player.wins || !set.wins || player.owned?.includes(set.id)) return ''
  return `<div class="unlockedSet" role="status" style="--shine:${set.accent}">
    ${preview(set)}<span><strong>Új készlet · ${set.name}</strong><small>${set.wins} győzelem · ${player.pieceSet ? 'A profilban választható' : 'Automatikusan bekapcsolva'}</small></span></div>`
}

// The picker can be opened from settings or from either profile. Keep the
// existing form (including unsaved text, file selection and focus) on return.
export function collectionButton(button, player, icon, save, legacy) {
  function summary() {
    const set = activeSet(player)
    button.style.setProperty('--shine', set.accent)
    button.innerHTML = `${preview(set)}<span><strong>Bábukészlet · ${set.name}</strong>
      <small>${progress(player)}</small></span>${icon('chevron-right')}`
    $('profileEditor')?.style.setProperty('--pieces', atlas(set))
  }
  summary()
  button.onclick = () => {
    const dialog = $('modal')
    const content = $('modalContent')
    const previous = [...content.childNodes]
    const scroll = dialog.scrollTop
    const heading = $('modalHeading')
    const title = heading.textContent
    heading.textContent = 'Bábukészletek'
    const wins = player.wins
    const next = nextSet(player)
    const sets = [
      ...(player.arena ? [...royalSets(wins,legacy),founderSet, arenaSet] :
        player.owned?.includes('prism') ? [prism] : []),
      ...(player.owned || []).map(copiedSet).filter(Boolean),
      ...(player.owned || []).map(weeklySet).filter(Boolean),
      ...gifts.filter((s) => player.owned?.includes(s.id)),
      ...pieceSets,
    ]
    const unlocked = sets.filter((set) => !lockedFor(player, set)).length
    let selected = activeSet(player)
    content.innerHTML = `<section id="collection">
      <div class="setProgress">
        <div><strong>${wins} győzelem</strong><span>${unlocked} / ${sets.length} készlet</span></div>
        <progress value="${wins}" max="${next?.wins || wins || 1}" aria-label="Haladás a következő készletig"></progress>
        <small>${progress(player)}</small>
      </div>
      <label class="switch">Mindig a legújabb készlet<input type="checkbox" id="autoSet" ${player.pieceSet ? '' : 'checked'}></label>
      <div class="setGrid" role="group" aria-label="Választható készletek">
        ${sets
          .map((set) => {
            const locked = lockedFor(player, set)
            return `<button type="button" class="setCard" data-set="${set.id}" style="--shine:${set.accent}" ${locked ? 'disabled' : ''}>
            ${icon(locked ? 'lock' : 'check')}${preview(set)}
            <strong>${set.name}</strong><small>${set === prism ? "Speciális · " + (player.arena ? "001/002" : "002/002") : set.rarity ? set.rarity + (set.limit ? ' · '+(player.serials?.[set.id] || '001/001') : '') : (set.limit ? (set.id === 'ultra' ? 'Mágikus · ' : set.signed ? '♛ Alapítói aláírás · ' : set.model ? 'Aukció · ' : 'Speciális · ')+(player.serials?.[set.id]||'') : holidaySets.includes(set) ? 'Karácsonyi' : exoticSets.includes(set) ? 'Exotikus' : ['eclipse', 'nebula'].includes(set.id) ? 'Titkos' : player.owned?.includes(set.id) ? 'Ajándék' : [arenaSet, founderSet].includes(set) ? 'Exkluzív' : set.wins ? set.wins + ' győzelem' : 'Kezdőkészlet')}</small>
          </button>`
          })
          .join('')}
      </div>
      <div class="setActions"><button class="secondary" id="backSets">Vissza</button>
        <button class="primary" id="applySet">Mentés</button></div>
    </section>`
    const automatic = $('autoSet')
    const cards = content.querySelectorAll('.setCard')
    function mark() {
      cards.forEach((card) => card.setAttribute('aria-pressed', card.dataset.set === selected.id))
    }
    automatic.onchange = () => {
      if (automatic.checked) selected = highestSet(wins)
      mark()
    }
    cards.forEach((card, i) => {
      card.onclick = () => {
        selected = sets[i]
        automatic.checked = false
        mark()
      }
    })
    function back() {
      heading.textContent = title
      content.replaceChildren(...previous)
      summary()
      button.focus({ preventScroll: true })
      dialog.scrollTop = scroll
    }
    $('backSets').onclick = back
    $('applySet').onclick = () => {
      save(automatic.checked ? null : selected)
      back()
    }
    mark()
    dialog.scrollTop = 0
    automatic.focus({ preventScroll: true })
  }
}
