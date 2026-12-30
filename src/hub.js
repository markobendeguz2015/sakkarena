import { mosaicView, featView } from './mosaic-view.js'
import { waitForDaily } from './daily-sync.js'
import { chestView, prizeView, revealChest } from './prize-view.js'
import { clubCall, currentAccount } from './account.js'
import { catalog, cost } from './catalog.js'
import { rankBadge, ranks } from './ranks.js'

function escape(value) {
  const el = document.createElement('span')
  el.textContent = value || 'Játékos'
  return el.innerHTML
}
export function hub(modal, player, back, tab = 0) {
  modal(
    [
      'Kincsesládák',
      'Üzenetek',
      'Ajándékozás',
      'Klánok',
      'Heti kihívások',
      'ArénaPass',
      'Jutalmazási rendszer',
      'Teljesítményjutalmak', 'Kirakósok',
    ][tab],
    '<section id="socialHub"></section>',
  )
  const root = document.getElementById('socialHub')
  const account = currentAccount()
  let state,
    busy = false
  const button = (action, label) => `<button class="secondary" data-action="${action}">${label}</button>`
  function render() {
    const d = state?.rewards || {}
    const wins = player.wins
    const next = ranks.find(([goal]) => goal > wins)
    const task = (label, n, goal) =>
      `<div class="taskLine">${label} <b>${n >= goal ? '✓' : (n || 0) + ' / ' + goal}</b></div><progress value="${n || 0}" max="${goal}"></progress>`
    let html = ''
    if (tab === 0) {
      html = `<article><strong>${escape(player.name)} ${rankBadge(wins, account?.player.arena, (d.playCount >= 1000 ? {galaxy:true} : d.rank ?? account?.rewards?.rank))}</strong>
 ${account?.player.arena ? '<small>' + wins + ' győzelem</small>' : next ? task('Következő rang · ' + next[1], wins, next[0]) : '<p>Elérted a legmagasabb rangot!</p>'}
 ${task('Galaxis · befejezett partik', d.playCount, 1000)}
 <details id="rankLevels"><summary>Rangtáblázat</summary><table class="rankTable"><thead><tr><th>Rang</th><th>Győzelem</th></tr></thead><tbody>${ranks.map(([n]) => '<tr><td>' + rankBadge(n) + '</td><td>' + n + '</td></tr>').join('')}</tbody></table></details></article>`
      if (account && state)
        html += `<article id="runs"><h3>🔥 ${d.run || 0} győzelem zsinórban</h3>
 <small>Rekordod ${d.best || 0} · 3, 5 és 10 egymást követő győzelemért rendre 1, 2 és 3 láda jár. A döntetlen és a vereség megszakítja a sorozatot.</small>
 </article>`
      if (account && state) html = chestView(d) + html
    }
    if (tab === 0 && d.limited) {
      const e = d.limited
      html =
        `<article><h3>${escape(e.name)}</h3>${escape(e.prize.label)}<strong id="remaining"></strong>${d.claimedEvent === e.id ? 'Átvéve' : d[e.prize.key]?.includes(e.prize.item) ? 'Már megvan' : button('claim', 'Ajándék átvétele')}</article>` +
        html
    }
    if (!account)
      html +=
        (tab === 4
          ? '<p>A heti kihívásokhoz jelentkezz be.</p>'
          : '<p>A ládákhoz és közösségi funkciókhoz jelentkezz be.</p>') + button('login', 'Bejelentkezés')
    else if (!state) html += '<p>Betöltés…</p>'
    else if(tab===8) html=mosaicView(d)
    else if(tab===7) html=featView(d)+prizeView(tab,d)
    else if (tab >= 5) html = prizeView(tab, d)
    else if (tab === 1)
      html =
        (d.unread ? button('read', 'Összes megjelölése olvasottként') : '') +
          (d.mail || [])
            .map(
              (m, i) =>
                `<article class="${m.official?'royalLetter':''}"><small>${m.official?'♛ Admin · ':''}${i < d.unread ? '● Új · ' : ''}${new Date(m.at).toLocaleString('hu-HU')}</small>${escape(m.text)}</article>`,
            )
            .join('') || '<p>Még nem érkezett ajándék vagy jutalom.</p>'
    else if (tab === 2)
      html = state.friends.length
        ? `<article><strong>Egyenleg · ${d.coins} ◈</strong><label>Barát<select id="recipient">${state.friends.map((f, i) => `<option value="${i}">${escape(f.name)}</option>`).join('')}</select></label>
 <label>Ajándék<select id="present">${Object.entries(catalog)
   .filter(([, item]) => !item.chestOnly)
   .map(([id, item]) => `<option value="${id}">${item.name} · ${cost(id, d.sale, d)} ◈</option>`)
   .join('')}</select></label>${button('send', 'Ajándék küldése')}</article>`
        : '<p>Az Online játék menüben jelölj be egy regisztrált játékost. Visszaigazolás után küldhetsz neki ajándékot.</p>'
    else if (tab === 3) {
      html =
        '<small>Nyilvános klánok, legfeljebb 30 taggal. Minden tag gyors- és versenygyőzelme egy pontot ér. Kilépéskor a tag pontjai elvesznek.</small>'
      if (!state.current)
        html +=
          '<article><label>Új klán neve<input id="clanName" minlength="3" maxlength="24" placeholder="3–24 betű, szám, szóköz vagy kötőjel"></label>' +
          button('create', 'Klán alapítása') +
          '</article>'
      html += state.clans
        .map(
          (c, i) =>
            `<article><strong>${escape(c.name)}</strong><small>${c.size}/30 tag · ${c.points} pont</small>${c.code === state.current ? state.members.map((m) => `<div>${escape(m.name)} ${rankBadge(m.rankWins, m.founder, m.rank)} · ${m.wins} pont</div>`).join('') + button('leave', 'Kilépés') : !state.current && c.size < 30 ? button('join', 'Csatlakozás').replace('<button', '<button data-index="' + i + '"') : ''}</article>`,
        )
        .join('')
    } else if (tab === 4) {
      const w = d.week || {}
      html = `<article id="weekly">${task('Lejátszott partik', w.games, 15)}${task('Győzelmek', w.wins, 10)}
        <strong>Minden teljesített célért egy kincsesláda jár.${w.joker ? ' Joker ×2 · ' + (w.joker === 'wins' ? 'Győzelmek' : 'Lejátszott partik') : ''}</strong>
        <small>Gép ellen, gyors- és versenypartikban is teljesíthető. A számlálók hétfőn 0 órakor indulnak újra budapesti idő szerint.</small></article>`
      const q = d.weekly
      if (q)
        html += `<article><h3>${escape(q.name)}</h3>${task(q.metric === 'games' ? 'Heti partik' : 'Heti győzelmek', w[q.metric], q.goal)}<small>${w.claimed ? 'Átvéve' : 'Jutalom'} · ${q.count} láda · hetente egyszer</small></article>`
    }
    if ((tab === 1 || tab === 4) && d.personal) {
      const p = d.personal
      const stateLabel = p.done ? 'Teljesítve · jóváírva' : p.until && p.until <= Date.now() ? 'Lejárt' :
        p.until ? 'Határidő · ' + new Date(p.until).toLocaleString('hu') : 'Időkorlát nélkül'
      html = `<section class="setProgress"><strong>♛ Az Alapító személyes kihívása</strong>
        <p>${p.count} / ${p.goal} ${p.metric === 'wins' ? 'győzelem' : 'befejezett parti'} · ${p.amount} Arénaérme</p>
        <progress value="${p.count}" max="${p.goal}"></progress>
        <small>${stateLabel}</small><p>Gép ellen és online is teljesíthető. Mindkét félnek lépnie kell.</p></section>` + html
    }
    root.innerHTML = `<output role="status"></output>${html}${button('back', 'Vissza')}`
  }
  function tick() {
    if (!root.isConnected || !document.getElementById('modal').open) return clearInterval(timer)
    const el = root.querySelector('#remaining')
    if (!el) return
    const n = Math.max(0, Math.ceil((state.rewards.limited.until - Date.now()) / 1000))
    el.textContent = n
      ? 'Hátralévő idő · ' +
        [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
          .map((v) => String(v).padStart(2, '0'))
          .join(':')
      : 'Lejárt'
    if (!n) root.querySelector('[data-action=claim]')?.remove()
  }
  const timer = setInterval(tick, 500)
  async function load(body) {
    busy = true
    root.setAttribute('aria-busy', 'true')
    try {
      if (body?.action === 'claim') {
        await clubCall('claimEvent', { event: state.rewards.limited.id })
        body = undefined
      }
      await waitForDaily()
      state = await clubCall('hub', body)
      account.player.owned = state.rewards.owned
      account.rewards = state.rewards
      if (state.reveal?.options || state.reveal?.results || state.reveal?.winner !== undefined) await revealChest(root, state.reveal)
      render()
      root.querySelector('output').textContent = state.notice
    } catch {
      if (!state)
        root.innerHTML = button('retry', 'Újrapróbálás') + '<output></output>' + button('back', 'Vissza')
      root.querySelector('output').textContent =
        body?.action === 'claim'
          ? 'Már megvan a jutalom, vagy az esemény lejárt.'
          : body?.action === 'send'
            ? 'Ellenőrizd az egyenleget és a barátodat. A tárgy már meglevő példányát nem lehet újra elküldeni.'
            : body?.action === 'create'
              ? 'Válassz másik, 3–24 karakteres klánnevet.'
              : 'Nem sikerült. Frissítsd az adatokat és próbáld újra.'
    } finally {
      busy = false
      root.removeAttribute('aria-busy')
    }
  }
  root.onclick = (e) => {
    const b = e.target.closest('button')
    if (!b || busy) return
    const { action } = b.dataset
    if (action === 'back') return back()
    if (action === 'login') return document.getElementById('account').click()
    if (action === 'retry') return load()
    if(!action)return
    const body = { action }
    if(action==='mosaic'){
      body.kind=b.dataset.kind
      body.item=b.dataset.item
      if(['feat','pyramid'].includes(body.kind))body.item=Number(body.item)
      if(body.kind==='date'){
        body.item=root.querySelector('#birthMonth').value+'-'+root.querySelector('#birthDay').value
        const date=new Date('2000-'+body.item)
        if(!Number.isFinite(+date)||date.toISOString().slice(5,10)!==body.item)return alert('Válassz érvényes hónapot és napot!')
        if(!confirm('Születésnap · '+body.item+' (hónap-nap). Csak egyszer állítható be. Mentés?'))return
      }
      if(body.kind==='forge'&&!confirm('Beváltod erre? '+(catalog[body.item]?.name||b.textContent)))return
    }
    if (Number(b.dataset.count) >= 100 && !confirm('Egyszerre kinyitsz ' + b.dataset.count + ' ládát ebből a típusból?')) return
    if (b.dataset.count) body.count = Number(b.dataset.count)
    if (action === 'bonus') body.key = b.dataset.key
    if (action === 'pass') body.level = Number(b.dataset.level)
    if (action === 'card') body.choice = Number(b.dataset.choice)
    if (action === 'send') {
      const friend = state.friends[root.querySelector('#recipient').value]
      const item = root.querySelector('#present').value
      const price = cost(item, state.rewards.sale, state.rewards)
      if (!confirm(`${friend.name} ajándéka · ${catalog[item].name} · ${price} érme. Elküldöd?`)) return
      Object.assign(body, { ref: friend.ref, item, price })
    }
    if (action === 'join') body.code = state.clans[b.dataset.index].code
    if (action === 'create') body.name = root.querySelector('#clanName').value
    if (action === 'leave') {
      if (!confirm('Kilépsz a klánból? A klánpontjaid elvesznek.')) return
      body.code = state.current
    }
    load(body)
  }
  render()
  if (account) load()
}
