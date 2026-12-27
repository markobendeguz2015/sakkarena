import { editor, face, isDesign } from './avatar.js'
import { avatars, playerName, thumbnail } from './profile.js'
import { pieceName } from './game.js'

export function portrait(element, avatar) {
  const picture = avatar.startsWith('data:')
  if (picture ? element.firstElementChild?.src === avatar : element.dataset.avatar === avatar) return
  element.dataset.avatar = picture ? 'photo' : avatar
  element.replaceChildren()
  if (isDesign(avatar)) element.innerHTML = face(avatar)
  else if (avatar === 'bot') {
    element.innerHTML =
      '<svg class="icon" aria-hidden="true"><use href="./assets/icons.svg#bot"></use></svg>'
  } else if (avatars.includes(avatar)) {
    const piece = document.createElement('span')
    piece.className = 'sprite'
    piece.style.backgroundPosition = 'pnbrqk'.indexOf(avatar) * 20 + '% 0'
    element.append(piece)
  } else {
    const img = new Image()
    img.alt = ''
    img.src = avatar
    element.append(img)
  }
}

export function editProfile(player, second, modal, save, signedIn = false) {
  const storage = signedIn
    ? 'A profilodat a fiókodhoz mentjük.'
    : 'A profilod ebben a böngészőben marad meg.'
  modal(
    second ? 'Második játékos' : 'Saját profil',
    `<form id="profileEditor">
       ${player.arena ? '<strong class="devBadge">♛ Tulajdonos · Fejlesztő</strong>' : ''}
       <div class="summary">
         <span id="preview" class="portrait"></span>
         <span><strong>${player.wins}</strong>Győzelem</span>
         <span><strong>${player.losses}</strong>Vereség</span>
       </div>
       <button class="ratingLine" type="button" id="profileRewards"><span>Élő <strong>${player.rating}</strong></span><span>Jutalmak · <b id="profileStars">${player.progress?.stars || 0}</b> ★ ›</span></button>
       <button type="button" class="openSets" id="openSets"></button>
       <label>Játékosnév<input name="nickname" autocomplete="nickname" maxlength="20"
         placeholder="Írd be a beceneved" spellcheck="false"></label>
       <fieldset><legend>Profilkép</legend>
         <details id="faceEditor"></details>
         <div id="avatars">${avatars.map((piece) => `<button type="button" aria-label="${pieceName[piece]}" data-piece="${piece}"><span class="portrait"></span></button>`).join('')}</div>
         <input name="file" type="file" accept="image/jpeg,image/png,image/webp" hidden>
         <button id="upload" type="button" class="secondary"><svg class="icon" aria-hidden="true"><use href="./assets/icons.svg#upload"></use></svg>Saját kép kiválasztása</button>
       </fieldset>
       <div class="profileError" role="alert"></div>
       <p class="note">${second ? 'Ez a profil a második játékosé ezen az eszközön.' : storage + ' Az online listát megnyitva mások látják a játékosnevedet, a figurádat és az Élő-pontodat. A feltöltött képedet csak a privát ellenfeled látja.'}</p>
       <button class="primary">Mentés</button>
     </form>`,
  )
  const form = document.getElementById('profileEditor')
  const { nickname, file } = form.elements
  const error = form.querySelector('[role=alert]')
  const submit = form.querySelector(':scope > button.primary')
  const choices = form.querySelectorAll('[data-piece]')
  let avatar = player.avatar
  let change = 0

  function select(value) {
    change++
    avatar = value
    error.textContent = ''
    submit.disabled = false
    portrait(form.querySelector('#preview'), value)
    for (const button of choices) button.setAttribute('aria-pressed', button.dataset.piece === value)
  }
  for (const button of choices) {
    portrait(button.firstElementChild, button.dataset.piece)
    button.onclick = () => select(button.dataset.piece)
  }
  select(avatar)
  editor(form.querySelector("#faceEditor"), avatar, select)
  nickname.value = player.name
  form.querySelector('#upload').onclick = () => file.click()
  file.onchange = async () => {
    const photo = file.files[0]
    if (!photo) return
    const id = ++change
    file.value = ''
    submit.disabled = true
    try {
      const value = await thumbnail(photo)
      if (id === change) select(value)
    } catch (e) {
      if (id !== change) return
      error.textContent = e.name === 'Error' ? e.message : 'Nem sikerült megnyitni ezt a képet.'
      submit.disabled = false
    }
  }
  form.onsubmit = (event) => {
    event.preventDefault()
    if (!submit.disabled) save({ name: playerName(nickname.value), avatar })
  }
}
