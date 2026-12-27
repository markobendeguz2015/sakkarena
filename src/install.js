let installPrompt
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  installPrompt = event
})
window.addEventListener('appinstalled', () => {
  installPrompt = null
  document.getElementById('installGame')?.remove()
})
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => console.warn('Az offline mód nem indult el.'))
}
window.installArena = async () => {
  if (installPrompt) {
    const prompt = installPrompt
    installPrompt = null
    try { await prompt.prompt() } catch { return window.installArena() }
    return
  }
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  document.getElementById('modalHeading').textContent = 'SakkAréna telepítése'
  document.getElementById('modalContent').innerHTML =
    '<img src="./assets/app-192.png" width="72" height="72" style="border-radius:16px" alt="">' +
    (apple ? '<p>Nyisd meg a játékot Safariban. Válaszd a <b>Megosztás → Főképernyőhöz adás</b> lehetőséget. Ha látod a „Megnyitás webalkalmazásként” kapcsolót, kapcsold be, majd koppints a <b>Hozzáadás</b> gombra.</p>' :
    '<p>A Chrome vagy az Edge menüjében válaszd az <b>Alkalmazás telepítése</b> vagy a <b>Főképernyőhöz adás</b> lehetőséget. Macen a Safari Fájl menüjében válaszd a Hozzáadás a Dockhoz parancsot.</p>') +
    '<p>Az első indításhoz kapcsolódj az internethez. Offline vendégként játszhatsz a gép ellen.</p>'
  document.getElementById('modal').showModal()
}

const hideKey = 'sakkarena.hideInstall'
function rememberInstallChoice() {
  try { localStorage.setItem(hideKey, '1') } catch {}
}

window.addEventListener('appinstalled', () => {
  rememberInstallChoice()
  if (document.getElementById('installOffer')) document.getElementById('modal').close()
})

window.offerArenaInstall = (modal) => {
  if (navigator.standalone || matchMedia('(display-mode: standalone)').matches ||
      window.top !== window || !navigator.onLine || document.querySelector('dialog[open]')) return
  try {
    if (localStorage.getItem(hideKey) || sessionStorage.getItem(hideKey)) return
  } catch {}
  modal('SakkAréna telepítése', `<section id="installOffer">
    <img src="./assets/app-192.png" width="82" height="82" alt="">
    <p>Szeretnéd egy koppintással elindítani a játékot a főképernyőről?</p>
    <button class="primary" id="installNow">Telepítés</button>
    <button class="secondary" id="installLater">Később</button>
    <label><input type="checkbox" id="hideOffer"> Ne mutasd többé</label>
  </section>`)
  const dialog = document.getElementById('modal')
  const hide = document.getElementById('hideOffer')
  function dismiss() {
    if (hide.checked) rememberInstallChoice()
    try { sessionStorage.setItem(hideKey, '1') } catch {}
    dialog.close()
  }
  dialog.addEventListener('close', () => {
    if (hide.checked) rememberInstallChoice()
  }, {once:true})
  document.getElementById('installLater').onclick = dismiss
  document.getElementById('installNow').onclick = () => {
    dismiss()
    window.installArena()
  }
}
