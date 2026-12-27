import { profile } from './profile.js'
import { renderGoogle } from './google-signin.js'

// Both the GitHub Pages game and the Railway copy use the same accounts.
// Never accept an API address from a link, saved game or another player.
const api = location.hostname.endsWith('.github.io') ? 'https://sakkarena.up.railway.app' : location.origin
const sessionKey = 'sakkarena.session.v1'
// A home-screen web app can be restarted while the player checks Mail.
// Keep only the short-lived challenge, never the address or the six-digit code.
const challengeKey = 'sakkarena.pendingLogin.v1'
function pendingLogin() {
  try {
    const saved = JSON.parse(localStorage.getItem(challengeKey))
    if (saved?.until > Date.now() && /^[\w-]{43}$/.test(saved.challenge)) return saved.challenge
    localStorage.removeItem(challengeKey)
  } catch {}
}
const $ = (id) => document.getElementById(id)
let token, account, pending, saving
let startupNotice = ''
const issues = {
  423: 'Ez a fiók jelenleg ki van tiltva.',
  503: 'A belépés átmenetileg nem elérhető.',
  400: 'Ellenőrizd az e-mail-címet.',
  401: 'A kód hibás vagy lejárt. Ellenőrizd a legutóbbi levelet, vagy kérj új kódot.',
  429: 'Túl sok kódkérés. Kérlek, próbáld meg később.',
  502: 'A levélküldés nem sikerült. Próbáld újra később.',
}
const unavailable = 'A fiókszolgáltatás most nem érhető el. Vendégként tovább játszhatsz.'

async function call(path, body = {}, auth = false) {
  const headers = { 'Content-Type': 'application/json' }
  if (auth) headers.Authorization = 'Bearer ' + token
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), path === 'code' ? 30000 : 12000)
  try {
    const response = await fetch(api + '/' + path, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'strict-origin',
      signal: controller.signal,
      keepalive: path === 'profile',
    })
    if (!response.ok) throw Object.assign(new Error('Account request failed'), { status: response.status })
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}

export async function restoreAccount() {
  try {
    token = localStorage.getItem(sessionKey) || sessionStorage.getItem(sessionKey)
    if (token) localStorage.setItem(sessionKey, token)
    sessionStorage.removeItem(sessionKey)
    if (!token) return
    const saved = await call('me', {}, true)
    if(saved.profile.arena && sessionStorage.getItem('previewOwner')===saved.id && (await call('vault',{op:'preview'},true)).allowed){
      delete saved.profile.arena
      if(['founder','arena'].includes(saved.profile.pieceSet))delete saved.profile.pieceSet
      const exit=document.createElement('button')
      exit.className='primary exitPreview'
      exit.textContent='Vissza az adminhoz'
      exit.onclick=()=>{sessionStorage.removeItem('previewOwner');location.reload()}
      document.body.append(exit)
    }
    account = {
      frame: saved.frame,
      get rewards() {
        return saved.rewards
      },
      set rewards(value) {
        saved.rewards = value
        document.dispatchEvent(new Event('arena:refresh'))
      },
      id: saved.id,
      version: saved.version,
      player: profile(saved.profile, 'n', saved.profile.arena === true, saved.profile.owned),
    }
    account.player.serials=saved.rewards.serials
  } catch (error) {
    if (!token) return
    if (error.status === 401) {
      localStorage.removeItem(sessionKey)
      startupNotice = 'A bejelentkezés lejárt. Lépj be újra a profilodhoz.'
    } else startupNotice = unavailable
    token = null
  }
}

export const scoped = (name) => (account ? name + '.' + account.id : name)
// A guest keeps the same friends in this browser without publishing an identifier.
let guest
export function lobbyIdentity() {
  if (account) return { session: token }
  try {
    guest ||= localStorage.getItem('sakkarena.guest.v1') || crypto.randomUUID()
    localStorage.setItem('sakkarena.guest.v1', guest)
  } catch {
    guest ||= crypto.randomUUID()
  }
  return { guest }
}
export const pulse = () => call('pulse', account ? {} : lobbyIdentity(), !!account)
export const clubCall = (path, body) => call(path, body, true)
export const currentAccount = () => account
export const signedInPlayer = () => account?.player

// Serialize writes and reject stale edits from another device.
export function syncPlayer(player, notify) {
  if (!account) return
  pending = profile(player, 'n', account.player.arena === true, account.player.owned)
  if (saving) return saving
  saving = (async () => {
    try {
      while (pending) {
        const next = pending
        const res = await call('profile', { version: account.version, profile: next }, true)
        account.version = res.version
        if (pending === next) pending = null
      }
    } catch (e) {
      notify(
        e.status === 409
          ? 'Másik eszközön változott a profil. Frissítsd az oldalt.'
          : e.status === 401
            ? 'Lejárt a bejelentkezés. Lépj be újra.'
            : 'A profil mentése csak ezen az eszközön sikerült.',
      )
    } finally {
      saving = null
    }
  })()
  return saving
}

export function setupAccount({ modal, notify, player, inRoom, edit }) {
  const button = $('account')
  if (account) {
    button.classList.add('signedIn')
    button.setAttribute('aria-label', 'Fiókom')
    button.title = button.querySelector('span').textContent = 'Fiókom'
  }
  if (startupNotice) notify(startupNotice)

  function view(title, content) {
    modal(title, '<div id="accountPanel">' + content + '</div>')
    const panel = $('accountPanel')
    const active = () => panel.isConnected && $('modal').open
    const error = (message) => {
      if (active()) panel.querySelector('[role=alert]').textContent = message
    }
    return { panel, active, error }
  }
  const guest = '<button class="secondary" id="guest">Játék vendégként</button>'
  const warning = '<p role="alert"></p>'
  const copyGuest =
    '<label class="copyGuest"><input type="checkbox" name="copy">Új fióknál átmásolom a vendégprofilomat a képpel és az eredményekkel együtt.</label>'
  const close = () => $('modal').close()
  function signIn(token) {
    localStorage.removeItem(challengeKey)
    localStorage.setItem(sessionKey, token)
    location.reload()
  }
  function show() {
    if (inRoom() && !document.getElementById('pauseGate')) {
      view(
        'Online játszma',
        '<p>Fiókváltás előtt lépj ki a szobából. Így a parti a megfelelő profilhoz tartozik.</p>',
      )
      return
    }
    if (account) {
      const { active, error } = view(
        'Fiókom',
        '<p>Másik eszközön is eléred a profilodat, az eredményeidet és az Élő-pontszámodat, ha ugyanazzal a fiókkal lépsz be.</p>' +
          '<p class="note">A bejelentkezés ebben a böngészőben kijelentkezésig érvényes.</p>' +
          '<button class="primary" id="editAccount">Saját profil</button>' +
          '<button class="secondary" id="reportPlayer">Játékos bejelentése</button>' +
          warning +
          '<button class="secondary" id="logout">Kijelentkezés</button>',
      )
      $('editAccount').onclick = edit
      $('reportPlayer').onclick = () => {
        const { panel, error } = view(
          'Bejelentés',
          '<label>Játékos neve vagy azonosítója<input maxlength="80"></label><label>Mi történt?<textarea maxlength="500"></textarea></label><button class="primary">Beküldés</button>' +
            warning,
        )
        const button = panel.querySelector('button')
        button.onclick = async () => {
          button.disabled = true
          try {
            await clubCall('report', {
              subject: panel.querySelector('input').value,
              reason: panel.querySelector('textarea').value,
            })
            panel.textContent = 'Köszönjük! Az adminisztrátor megkapta a bejelentést.'
          } catch (e) {
            button.disabled = false
            error(
              e.status === 429
                ? 'Ma már öt bejelentést küldtél.'
                : 'Töltsd ki mindkét mezőt és próbáld újra.',
            )
          }
        }
      }
      $('logout').onclick = async (e) => {
        e.target.disabled = true
        await saving
        if (!active()) return
        try {
          await call('logout', {}, true)
        } catch {
          error('A szerver nem elérhető. A kijelentkezés csak ebben a böngészőben történt meg.')
        }
        localStorage.removeItem(sessionKey)
        location.reload()
      }
      return
    }
    const challenge = pendingLogin()
    if (challenge) return codeForm('', challenge)
    const { active, panel } = view('Bejelentkezés', '<p role="status">Kapcsolódás…</p><button class="primary" id="retryLogin" hidden>Újrapróbálás</button>' + guest)
    $('guest').onclick = close
    $('retryLogin').onclick = show
    call('status')
      .then((result) => {
        if (!active()) return
        if (result.emailEnabled && (navigator.standalone || matchMedia('(display-mode: standalone)').matches)) return emailForm()
        if (result.google) return googleForm(result.google, result.emailEnabled)
        if (result.emailEnabled) return emailForm()
        panel.querySelector('p').textContent =
          'A belépési kódok küldése jelenleg szünetel. Próbáld újra később.'
        $('retryLogin').hidden = false
      })
      .catch(() => {
        if (!active()) return
        panel.querySelector('p').textContent = unavailable
        $('retryLogin').hidden = false
      })
  }

  async function googleForm(config, emailEnabled) {
    const { active, panel, error } = view(
      'Bejelentkezés',
      '<p>Lépj be Google-fiókoddal, hogy a profilodat és az eredményeidet másik eszközön is elérd.</p>' +
        copyGuest +
        '<div id="googleButton">A Google-gomb betöltése…</div>' +
        '<p id="signingIn" role="status" hidden>Bejelentkezés…</p>' +
        warning +
        '<button class="secondary" id="retryGoogle" hidden>Újrapróbálás</button>' +
        (emailEnabled ? '<button class="secondary" id="viaCode">Belépés e-mailes kóddal</button>' : '') +
        guest +
        '<p class="note">Az ellenfeled a játékosnevedet látja. A játék nem menti el a Google-fiókod nevét és e-mail-címét.</p>',
    )
    const container = $('googleButton')
    const progress = $('signingIn')
    const retry = $('retryGoogle')
    const copy = panel.querySelector('[name=copy]')
    const viaCode = $('viaCode')
    if (viaCode) viaCode.onclick = () => emailForm()
    $('guest').onclick = close
    retry.onclick = show
    const failed = (message) => {
      if (!active()) return
      error(message)
      container.hidden = progress.hidden = true
      retry.hidden = copy.disabled = false
      if (viaCode) viaCode.disabled = false
    }
    try {
      localStorage.setItem('sakkarena.check', '1')
      localStorage.removeItem('sakkarena.check')
      await renderGoogle(container, config, async ({ credential, proof }) => {
        if (!active() || container.hidden || inRoom()) return
        container.hidden = copy.disabled = true
        progress.hidden = false
        if (viaCode) viaCode.disabled = true
        try {
          const initial = copy.checked ? profile(player()) : undefined
          const result = await call('google', { credential, proof, initial })
          if (active() && !inRoom()) signIn(result.token)
        } catch (err) {
          failed(
            err.status === 401
              ? 'A belépés nem érvényes. Frissítsd az oldalt, és válaszd ki újra a Google-fiókodat.'
              : err.status === 429
                ? 'Túl sok belépési próbálkozás. Várj néhány percet.'
                : 'A Google-bejelentkezés most nem sikerült. Próbáld újra később.',
          )
        }
      })
    } catch (err) {
      failed(
        err.name === 'SecurityError'
          ? 'A belépéshez engedélyezd a böngésző tárhelyét.'
          : 'A Google-gomb nem töltődött be. Ellenőrizd a kapcsolatot és a böngésződ beállításait.',
      )
    }
  }

  function emailForm(previous = '') {
    const { active, error } = view(
      'Bejelentkezés',
      '<p>Küldünk egy hatjegyű belépési kódot. Első belépéskor automatikusan létrejön a fiókod.</p>' +
        '<form id="requestCode"><label>E-mail-cím<input type="email" name="email" autocomplete="email" placeholder="nev@pelda.hu" maxlength="254" autocapitalize="off" spellcheck="false" required></label>' +
        '<p class="note">Az ellenfeled nem látja az e-mail-címedet.</p>' +
        warning +
        '<button class="primary">Kód küldése</button></form>' +
        guest,
    )
    const form = $('requestCode')
    const field = form.elements.email
    field.value = previous
    field.focus()
    $('guest').onclick = close
    form.onsubmit = async (e) => {
      e.preventDefault()
      const submit = form.querySelector('button')
      if (submit.disabled) return
      const email = field.value.trim()
      field.readOnly = submit.disabled = true
      submit.textContent = 'Küldés…'
      error('')
      try {
        localStorage.setItem('sakkarena.check', '1')
        localStorage.removeItem('sakkarena.check')
        const { challenge } = await call('code', { email })
        if (active()) {
          localStorage.setItem(challengeKey, JSON.stringify({ challenge, until: Date.now() + 600000 }))
          codeForm(email, challenge)
        }
      } catch (err) {
        error(
          err.name === 'SecurityError'
            ? 'A belépéshez engedélyezd a böngésző tárhelyét.'
            : issues[err.status] || unavailable,
        )
        field.readOnly = submit.disabled = false
        submit.textContent = 'Kód küldése'
      }
    }
  }

  function codeForm(email, challenge) {
    const { active, error } = view(
      'Belépési kód',
      (email ? '<p>A kódot ide küldtük<br><strong id="sentTo"></strong></p>' :
        '<p>Folytathatod a belépést. Írd be a legutóbb e-mailben kapott hatjegyű kódot.</p>') +
        '<form id="verifyCode"><label>Hatjegyű kód<input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="000000" required></label>' +
        '<p class="note">A kód 10 percig érvényes. Ha nem találod a levelet, nézd meg a spam mappát is.</p>' +
        copyGuest +
        warning +
        '<button class="primary">Belépés</button></form>' +
        '<button class="secondary" id="anotherCode">Másik cím vagy új kód</button>',
    )
    if (email) $('sentTo').textContent = email
    const form = $('verifyCode')
    const field = form.elements.code
    field.focus()
    $('anotherCode').onclick = () => {
      localStorage.removeItem(challengeKey)
      emailForm(email)
    }
    form.onsubmit = async (e) => {
      e.preventDefault()
      const submit = form.querySelector('button')
      if (submit.disabled) return
      submit.disabled = $('anotherCode').disabled = true
      submit.textContent = 'Ellenőrzés…'
      error('')
      try {
        const initial = form.elements.copy.checked ? profile(player()) : undefined
        const result = await call('verify', { challenge, code: field.value, initial })
        if (!active()) return
        signIn(result.token)
      } catch (err) {
        if (!active()) return
        error(issues[err.status] || unavailable)
        submit.disabled = $('anotherCode').disabled = false
        submit.textContent = 'Belépés'
        field.select()
      }
    }
  }
  button.onclick = show
}

window.addEventListener('storage', event => {
  if (event.key === sessionKey && event.newValue !== token) location.reload()
})
