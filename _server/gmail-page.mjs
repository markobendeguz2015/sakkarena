// Fixed OAuth origin. Never build an OAuth redirect from a request's Host header.
const origin = 'https://sakkarena.up.railway.app'
const callback = origin + '/gmail/callback'
const cookieName = '__Host-sakkarena-gmail'
const failures = new Map([
  ['expired', 'A kérés lejárt. Indítsd újra az összekapcsolást ugyanebben a böngészőben.'],
  [
    'sender',
    'A Google-fiók nem egyezik az igazolt feladóval. Válaszd a MAIL_FROM változóban megadott fiókot.',
  ],
  ['denied', 'Hiányzik a küldési engedély. A Google ablakában jelöld be az e-mailek küldését.'],
  [
    'failed',
    'A kapcsolódás nem sikerült. Ellenőrizd a Google-ügyfél adatait és a visszatérési címet, majd próbáld újra.',
  ],
])

const deliveryIssues = {
  'api-disabled':
    'A Google szerint a Gmail API nincs bekapcsolva abban a projektben, amelyikben a webes ügyfél készült. Kapcsold be az Enable gombbal, várj néhány percet, majd kérj új kódot.',
  scope:
    'A Google nem adott küldési jogosultságot. Ellenőrizd a gmail.send engedélyt a Google Auth Platformon.',
  limit: 'A Gmail elérte a küldési korlátot. Várj az újabb kódkéréssel.',
  mailbox:
    'A Google elutasította a küldést. Ellenőrizd, hogy a feladói Gmail-fiókból tudsz-e levelet küldeni.',
  authorization: 'A Gmail hitelesítése sikertelen volt. Ellenőrizd a webes ügyfél adatait a Railwayen.',
  revoked: 'A Google-engedély lejárt vagy visszavonták. Kapcsold össze újra a feladó fiókját.',
  forbidden:
    'A Google letiltotta a küldési kérést. Ellenőrizd a Gmail API és a feladói fiók jogosultságait.',
}

export async function gmailPage(req, res, gmail) {
  const [path, query] = req.url.split('?')
  const params = new URLSearchParams(query)
  // Keep the POST origin on the setup form. Never forward the OAuth callback URL.
  const setup = path === '/gmail' || path === '/gmail/'
  res.setHeader('Referrer-Policy', setup ? 'same-origin' : 'no-referrer')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://accounts.google.com",
  )
  function redirect(location, value = '') {
    res.setHeader(
      'Set-Cookie',
      cookieName + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + (value ? 600 : 0),
    )
    res.writeHead(303, { Location: location })
    res.end()
  }
  if (setup && (req.method === 'GET' || req.method === 'HEAD')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    return res.end(render(gmail, failures.get(params.get('error'))))
  }
  if (path === '/gmail/connect' && req.method === 'POST' && req.headers.origin === origin && gmail?.begin) {
    const start = gmail.begin(callback)
    if (!start) return redirect(gmail.deliver ? '/gmail' : '/gmail?error=failed')
    return redirect(start.location, start.cookie)
  }
  if (path === '/gmail/callback' && req.method === 'GET' && gmail?.finish) {
    const cookie = req.headers.cookie
      ?.split(/;\s*/)
      .find((v) => v.startsWith(cookieName + '='))
      ?.slice(cookieName.length + 1)
    try {
      const result = await gmail.finish(params, cookie)
      return redirect(result === 'connected' ? '/gmail' : '/gmail?error=' + result)
    } catch {
      return redirect('/gmail?error=failed')
    }
  }
  res.writeHead(404)
  res.end()
}

function render(gmail, error) {
  const configured = gmail && !gmail.incomplete
  const issue = gmail?.issue
  const warning = issue
    ? deliveryIssues[issue] || 'Az utolsó küldés sikertelen volt. Próbáld újra később.'
    : ''
  const steps = `
    <p>A játékosok hatjegyű belépési kódját a SakkArena a Gmail API-n keresztül küldi. Ezek a lépések csak a játék üzemeltetőjének szólnak.</p>
    <details open>
      <summary>1. A Gmail API bekapcsolása</summary>
      <p>Jelentkezz be a feladó Google-fiókjával. Válaszd ki vagy hozd létre a <b>SakkArena</b> projektet. Kattints az <b>Enable</b> gombra. Ha a <b>Manage</b> gombot látod, a szolgáltatás már aktív.</p>
      <a class="action" target="_blank" rel="noreferrer" href="https://console.cloud.google.com/apis/library/gmail.googleapis.com">Gmail API megnyitása</a>
    </details>
    <details>
      <summary>2. Google-engedélyek</summary>
      <p>Ugyanabban a projektben nyisd meg a <a target="_blank" rel="noreferrer" href="https://console.cloud.google.com/auth/overview">Google Auth Platformot</a>. Ha most kezded, kattints a <b>Get started</b> gombra. Az alkalmazás neve legyen <b>SakkArena</b>, a kapcsolattartó a saját címed, a közönség <b>External</b>.</p>
      <p>A <b>Data Access → Add or remove scopes</b> résznél válaszd ki az <b>openid</b>, <b>userinfo.email</b> és <b>gmail.send</b> engedélyeket. Mentsd a beállításokat.</p>
      <p>Az <b>Audience</b> résznél teszteléshez add hozzá a feladó címét a <b>Test users</b> listához. <strong>Testing módban a küldési engedély 7 nap után lejárhat.</strong> Tartós használathoz válaszd a <b>Publish app</b> lehetőséget, kövesd a Google előírásait, majd éles módban engedélyezd a küldést.</p>
    </details>
    <details>
      <summary>3. Webes ügyfél létrehozása</summary>
      <p>A <a target="_blank" rel="noreferrer" href="https://console.cloud.google.com/auth/clients">Clients oldalon</a> válaszd a <b>Create client → Web application</b> lehetőséget. A név legyen <b>SakkArena levelezés</b>.</p>
      <p>Az <b>Authorized redirect URIs → Add URI</b> mezőbe másold be pontosan ezt a címet, záró perjel nélkül.</p>
      <code class="uri">${callback}</code>
      <p>Kattints a <b>Create</b> gombra. Tartsd nyitva a kapott adatokat. A titkos kulcsot a Google csak egyszer mutathatja meg.</p>
    </details>
    <details>
      <summary>4. A kulcsok mentése a Railwayen</summary>
      <p>Nyisd meg a <a target="_blank" rel="noreferrer" href="https://railway.com/dashboard">Railwayt</a>, majd válaszd a <b>SakkArena → sakkarena → Variables → New Variable</b> menüpontot. Hozd létre ezt a két változót a Google-től kapott értékekkel.</p>
      <p><code>GMAIL_CLIENT_ID</code> ← Client ID</p>
      <p><code>GMAIL_CLIENT_SECRET</code> ← Client secret</p>
      <p>A titkos kulcsot kizárólag a Railwayen add meg. Ellenőrizd, hogy a <code>MAIL_FROM</code> a feladó Gmail-címe. Kattints a <b>Deploy</b> gombra, majd a telepítés után térj vissza ide.</p>
      <a class="action" href="/gmail">Beállítás ellenőrzése</a>
    </details>`
  const connected = `<p class="success">A feladó összekapcsolása sikerült.</p>
    ${issue === 'api-disabled' ? '<a href="https://console.cloud.google.com/apis/library/gmail.googleapis.com" rel="noreferrer" target="_blank">Gmail API megnyitása</a>' : ''}
    <p>A kézbesítés ellenőrzéséhez nyisd meg a játékot, válaszd a <b>Bejelentkezés</b> gombot, majd kérj kódot a saját e-mail-címedre.</p>
    <a class="action" href="/">Megnyitom a játékot</a>`
  const authorize = `<p>A szerver megkapta a Google-ügyfél adatait. Válaszd ki a feladói Gmail-fiókot, és engedélyezd az e-mailek küldését.</p>
    <p>A SakkArena ellenőrzi a feladó e-mail-címét. A beérkezett leveleidhez nem kér hozzáférést. Az engedélyt a Google-fiókodban visszavonhatod.</p>
    <form method="post" action="/gmail/connect"><button class="action">Összekapcsolás a Google-lal</button></form>`
  return `<!doctype html>
<html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Gmail beállítása · SakkArena</title><link rel="icon" href="/assets/knight.svg"><link rel="stylesheet" href="/assets/gmail.css"></head>
<body><main><nav><a href="/"><img src="/assets/knight.svg" width="36" height="38" alt="">SakkArena</a><a href="/">Vissza a játékhoz</a></nav>
<h1>Gmail beállítása</h1>
${error && !gmail?.deliver ? '<p role="alert">' + error + '</p>' : ''}
${warning ? '<p role="alert">' + warning + '</p>' : ''}
${gmail?.incomplete ? '<p role="alert">Hiányos a beállítás. Ellenőrizd a 4. lépésben megadott változókat.</p>' : ''}
${gmail?.deliver ? connected : configured ? authorize : steps}
</main></body></html>`
}
