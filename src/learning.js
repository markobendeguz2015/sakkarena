import { positionFor } from './academy.js'
import { Chess } from '../vendor/chess.js'
import { colorName, pieceName } from './game.js'
import { sprite } from './controls.js'
import { themes } from './themes.js'
import { dayNumber, solveDaily } from './progress.js'
import { initialRating } from './profile.js'
import { puzzles } from './puzzles.js'
import { accuracy, analyze, notation } from './analysis.js'

export { dayNumber }

const $ = (id) => document.getElementById(id)
export function learningMenu(modal, player, last, theme, running, save) {
  const solved = player.progress?.puzzleDay === dayNumber()
  modal(
    'Fejlődés',
    `
    <div id="learnMenu">
      <div class="ratingCard"><div><span>Saját Élő-pontszám</span><strong>${player.rating}</strong></div>
        <p>${initialRating} pontról indulsz. A pontszámodat a parti eredménye és az ellenfél erőssége alapján számoljuk. Ez játékbeli becslés.</p>
      </div>
      <button id="daily" class="lesson"><span class="puzzleBadge">${sprite({ type: 'n', color: 'w' })}</span>
        <span>Napi feladvány<small>${solved ? 'Mai jutalom teljesítve' : 'Adj mattot egy lépésben!'}</small></span><b>›</b></button>
      <button id="analyzeLast" class="lesson" ${last ? '' : 'disabled'}>
        <span class="puzzleBadge">${sprite({ type: 'q', color: 'w' })}</span>
        <span>Elemzés kérése<small>${last ? 'Utolsó befejezett parti · ' + last.history.length + ' lépés' : 'Az első parti után érhető el'}</small></span><b>›</b></button>
      ${running ? '<p class="note">A folyamatban lévő parti órája közben is jár.</p>' : ''}
    </div>`,
  )
  $('daily').onclick = () => dailyPuzzle(modal, theme, player, save)
  if (last) $('analyzeLast').onclick = () => requestAnalysis(modal, last, theme)
}

export function studyBoard(theme, flipped, interactive) {
  const root = $('studyBoard')
  const { light, dark } = themes[theme]
  root.style.setProperty('--light', light)
  root.style.setProperty('--dark', dark)
  const cells = {}
  for (let i = 0; i < 64; i++) {
    const n = flipped ? 63 - i : i
    const square = 'abcdefgh'[n % 8] + (8 - Math.floor(n / 8))
    const cell = document.createElement(interactive ? 'button' : 'div')
    cell.dataset.cell = square
    cell.className = ((i % 8) + Math.floor(i / 8)) % 2 ? 'dark' : 'light'
    if (i % 8 === 0) cell.dataset.rank = square[1]
    if (i >= 56) cell.dataset.file = square[0]
    root.append(cell)
    cells[square] = cell
  }
  return (position, from, to, targets = [], mistake = false) => {
    for (const [square, cell] of Object.entries(cells)) {
      const piece = position.get(square)
      cell.innerHTML = piece ? sprite(piece) : ''
      const label = square + (piece ? ' ' + colorName[piece.color] + ' ' + pieceName[piece.type] : ' üres')
      cell.setAttribute('aria-label', label)
      cell.classList.toggle('marked', square === from || square === to)
      cell.classList.toggle('wrong', mistake && square === to)
      cell.setAttribute('data-point', targets.includes(square) ? (piece ? 'take' : 'move') : '')
    }
  }
}

export function dailyPuzzle(modal, theme, player, save, back, practice = 0) {
  const day = dayNumber()
  const fen = puzzles[(day + puzzles.length - (practice % puzzles.length)) % puzzles.length]
  const game = new Chess(fen)
  const side = game.turn()
  const legal = game.moves({ verbose: true })
  const mate = legal.find((m) => m.san.endsWith('#'))
  const title = practice ? 'Gyakorlás' : 'Napi feladvány'
  modal(
    title,
    `
    <div class="study">
      <div id="studyBoard" aria-label="Feladvány"></div>
      <div class="studyPanel">
        <small>${colorName[side]} lép</small>
        <h3>Matt egy lépésben</h3>
        <p id="feedback" role="status">Válaszd ki a bábut, majd a célmezőt.</p>
        <div class="studyActions">
          <button class="secondary" id="clue">Tipp</button>
          <button class="secondary" id="reveal">Megoldás</button>
        </div>
        <button id="more" class="primary" hidden>Másik feladvány</button>
      </div>
    </div>
    ${back ? '<button id="backRewards" class="secondary">Vissza a jutalmakhoz</button>' : ''}`,
  )
  if (back) $('backRewards').onclick = back
  const draw = studyBoard(theme, side === 'b', true)
  let selected,
    done = false
  const tell = (message) => ($('feedback').textContent = message)
  function select(square) {
    selected = square
    draw(
      game,
      square,
      null,
      legal.filter((m) => m.from === square).map((m) => m.to),
    )
  }
  function finish(reveal) {
    done = true
    game.move(mate)
    draw(game, mate.from, mate.to)
    tell((reveal ? 'A megoldás ' : 'Szép volt! ') + notation(mate.lan) + ' · Sakk-matt!')
    $('feedback').classList.add('success')
    $('clue').parentNode.hidden = true
    $('more').hidden = false
    if (!practice && !reveal && day === dayNumber() && solveDaily(player, day)) {
      save()
      const feedback = $('feedback')
      feedback.textContent += ' +1 csillag ★'
      import('./account.js').then(({ currentAccount, clubCall }) => {
        const account = currentAccount()
        if (account?.player === player)
          clubCall('hub', { action: 'puzzle', day, move: mate.lan })
            .then((result) => {
              account.rewards = result.rewards
              feedback.textContent += ' · ' + result.notice
            })
            .catch(() => {
              feedback.textContent += ' · A ládát nem sikerült jóváírni, vagy ma már megkaptad.'
            })
      })
    }
  }
  $('studyBoard').onclick = (event) => {
    const square = event.target.closest('[data-cell]')?.dataset.cell
    if (done || !square) return
    if (game.get(square)?.color === side) return select(square === selected ? null : square)
    const move = legal.find((m) => m.from === selected && m.to === square)
    if (!move)
      return tell(selected ? 'Ide nem léphetsz ezzel a bábuval.' : 'Először a saját bábuid közül válassz.')
    if (move.lan === mate.lan) return finish(false)
    tell(
      move.san.endsWith('+')
        ? 'Ez sakk, de az ellenfél ki tudja védeni. Próbáld újra!'
        : 'Ez a lépés nem ad sakkot. Próbálj másikat!',
    )
    draw(
      game,
      selected,
      square,
      legal.filter((m) => m.from === selected).map((m) => m.to),
      true,
    )
  }
  $('clue').onclick = () => {
    select(mate.from)
    tell('Ezzel a bábuval próbálkozz – ' + mate.from + ', ' + pieceName[mate.piece] + '.')
  }
  $('reveal').onclick = () => finish(true)
  $('more').onclick = () => dailyPuzzle(modal, theme, player, save, back, practice + 1)
  draw(game)
}

let active = null
export function cancelAnalysis() {
  active?.abort()
  active = null
}

export async function requestAnalysis(modal, match, theme) {
  if (!match?.over || !match.history.length) return
  modal(
    'Játszmaelemzés',
    `
    <div id="reviewProgress">
      <p id="analysisState" role="status">Elemzés indul…</p>
      <progress aria-label="Elemzés"></progress>
      <button class="secondary" id="stopAnalysis">Megszakítás</button>
    </div>`,
  )
  const controller = (active = new AbortController())
  $('stopAnalysis').onclick = () => $('modal').close()
  const bar = $('reviewProgress').querySelector('progress')
  try {
    const entries = await analyze(match, controller.signal, (i, total) => {
      bar.max = total
      bar.value = i
      $('analysisState').textContent = 'Vizsgált állások · ' + i + ' / ' + total
    })
    if (!controller.signal.aborted && $('modal').open) showReport(modal, match, theme, entries)
  } catch {
    if (controller.signal.aborted || !$('modal').open) return
    bar.hidden = true
    $('analysisState').textContent =
      'Az elemzést nem sikerült befejezni. Próbáld újra, ha betöltődött a Stockfish.'
    $('stopAnalysis').textContent = 'Újrapróbálás'
    $('stopAnalysis').onclick = () => requestAnalysis(modal, match, theme)
  } finally {
    if (active === controller) active = null
  }
}

function showReport(modal, match, theme, entries) {
  const errors = entries.map((entry, i) => (entry.loss >= 50 ? i : -1)).filter((i) => i >= 0)
  const priorities = [...errors].sort((a, b) => entries[b].loss - entries[a].loss)
  const first = priorities.find((i) => entries[i].move.color === match.options.side) ?? priorities[0] ?? 0
  let index = first
  modal(
    'Játszmaelemzés',
    `
    <div class="study">
      <div id="studyBoard" aria-label="A kiválasztott lépés utáni állás"></div>
      <div id="report" class="studyPanel">
        <strong>Lépéspontosság · becslés</strong>
        <div>Világos ${accuracy(entries,'w')} · Sötét ${accuracy(entries,'b')}</div>
        <small>A lépésenkénti értékvesztésből számolt átlag. A kisebb veszteség jobb.</small>
        <small id="ply"></small><h3 id="quality"></h3>
        <div class="studyActions">
          <button id="played"><small>Játszott lépés</small><strong></strong></button>
          <button id="better"><small>Javaslat</small><strong></strong></button>
        </div>
        <p id="explain" role="status"></p>
        <div class="studyActions studyNav">
          <button id="backMove" class="secondary" aria-label="Előző lépés">‹</button>
          <button id="nextError" class="secondary"></button>
          <button id="forwardMove" class="secondary" aria-label="Következő lépés">›</button>
        </div>
        <p class="note" id="overview"></p>
      </div>
    </div>`,
  )
  const draw = studyBoard(theme, match.options.side === 'b', false)
  function show(i, suggestion = false) {
    index = i
    const { move, best, label, loss, reason, continuation } = entries[index]
    const board = positionFor(match.randomId, move.before)
    const lan = suggestion ? best : move.lan
    const shown = board.move(match.randomId === undefined ? lan : {from:lan.slice(0,2),to:lan.slice(2,4),promotion:lan[4]})
    draw(board, shown.from, shown.to, [], !suggestion && loss >= 50)
    $('ply').textContent = colorName[move.color] + ' · ' + (index + 1) + ' / ' + entries.length
    $('quality').textContent = suggestion ? 'Javasolt lépés' : label
    $('quality').className = !suggestion && loss >= 50 ? 'mistake' : 'success'
    $('played').querySelector('strong').textContent = notation(move.lan)
    $('better').querySelector('strong').textContent = notation(best)
    $('played').setAttribute('aria-pressed', !suggestion)
    $('better').setAttribute('aria-pressed', suggestion)
    $('explain').textContent = !suggestion
      ? reason
      : continuation.length
        ? 'Lehetséges folytatás · ' + continuation.join(', ')
        : shown.san.endsWith('#')
          ? 'Ez a lépés azonnal mattot ad.'
          : 'Ez az elemzés első választása az adott állásban.'
    $('backMove').disabled = index === 0
    $('forwardMove').disabled = index === entries.length - 1
    $('nextError').textContent =
      errors.length === 0 ? 'Nincs hiba' : errors.length === 1 ? 'Hibás lépés' : 'Következő hiba'
    $('nextError').disabled = !errors.length || (errors.length === 1 && errors[0] === index)
  }
  const mistakes = entries.filter((e) => e.loss >= 100).length
  $('overview').textContent =
    (match.hill ? 'Király a hegyen · ' : 'Stockfish 18 · ') + mistakes + ' hiba, ' + (errors.length - mistakes) + ' pontatlanság a két oldalon.'
  $('played').onclick = () => show(index)
  $('better').onclick = () => show(index, true)
  $('backMove').onclick = () => show(index - 1)
  $('forwardMove').onclick = () => show(index + 1)
  $('nextError').onclick = () => show(errors.find((i) => i > index) ?? errors[0])
  show(first)
}
