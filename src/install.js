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
    await prompt.prompt()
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
