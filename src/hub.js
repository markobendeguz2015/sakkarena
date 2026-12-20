import { clubCall, currentAccount } from './account.js'
import { catalog, cost } from './catalog.js'
import { rankBadge, ranks } from './ranks.js'

function escape(value) {
  const el = document.createElement('span')
  el.textContent = value || 'Játékos'
  return el.innerHTML
}
export function hub(modal, player, back, initialTab = 0, section) {
  modal(
    ['Arénaklub', 'Üzenetek', 'Ajándékozás', 'Klánok'][initialTab],
    '<section id="socialHub"></section>',
  )
  const root = document.getElementById('socialHub')
  const account = currentAccount()
  let state,
    busy = false,
    tab = initialTab
  const button = (action, label) => `<button class="secondary" data-action="${action}">${label}</button>`
  function render() {
    const d = state?.rewards || {}
    const w = d.week || {}
    const wins = player.wins
    const next = ranks.find(([goal]) => goal > wins)
    const task = (label, n, goal) =>
      `<div class="taskLine">${label} <b>${n >= goal ? '✓' : (n || 0) + ' / ' + goal}</b></div><progress value="${n || 0}" max="${goal}"></progress>`
    const titles = ['Fejlődés', 'Üzenetek' + (d.unread ? ' · ' + d.unread : ''), 'Ajándékozás', 'Klánok']
    let html = ''
    if (tab === 0) {
      html = `<article><strong>${escape(player.name)} ${rankBadge(wins, account?.player.arena, d.rank)}</strong>
 ${account?.player.arena ? '<small>' + wins + ' győzelem</small>' : next ? task('Következő rang · ' + next[1], wins, next[0]) : '<p>Elérted a legmagasabb rangot!</p>'}
 <details id="rankLevels"><summary>Mind a 11 rang</summary>${ranks.map(([n]) => '<div class="taskLine">' + rankBadge(n) + n + ' győzelem</div>').join('')}</details></article>`
      if (account && state)
        html += `<article id="runs"><h3>🔥 ${d.run || 0} győzelem zsinórban</h3>
 <small>Rekordod ${d.best || 0} · 3, 5 és 10 egymást követő győzelemért rendre 1, 2 és 3 láda jár. A döntetlen és a vereség megszakítja a sorozatot.</small>
 <h3 id="weekly">Heti kihívások</h3>${task('Lejátszott partik', w.games, 5)}${task('Győzelmek', w.wins, 3)}
 <small>Célonként egy láda jár. Hétfőn budapesti idő szerint éjfélkor újraindul. A sorozatba és a kihívásokba két bejelentkezett játékos gyors- és versenypartijai számítanak, ha mindketten léptek.</small></article>
 <article id="chests"><h3>🎁 Kincsesládák · ${d.chests || 0}</h3><small>25% eséllyel új bolti tárgy, egyébként 20–60 érme. Ha már mindened megvan, érmét kapsz.</small>${d.chests ? button('open', 'Láda kinyitása') : ''}</article>`
    }
    if (tab === 0 && d.weekly) {
      const q = d.weekly
      html += `<article><h3>${escape(q.name)}</h3>${task(q.metric === 'games' ? 'Heti partik' : 'Heti győzelmek', w[q.metric], q.goal)}<small>${w.claimed ? 'Átvéve' : 'Jutalom'} · ${q.count} láda · hetente egyszer</small></article>`
    }
    if (tab === 0 && d.limited) {
      const e = d.limited
      html =
        `<article><h3>${escape(e.name)}</h3>${escape(e.prize.label)}<strong id="remaining"></strong>${d.claimedEvent === e.id ? 'Átvéve' : d[e.prize.key]?.includes(e.prize.item) ? 'Már megvan' : button('claim', 'Ajándék átvétele')}</article>` +
        html
    }
    if (!account)
      html +=
        '<p>A heti kihívásokhoz, ládákhoz és közösségi funkciókhoz jelentkezz be.</p>' +
        button('login', 'Bejelentkezés')
    else if (!state) html += '<p>Betöltés…</p>'
    else if (tab === 1)
      html =
        (d.unread ? button('read', 'Összes megjelölése olvasottként') : '') +
          (d.mail || [])
            .map(
              (m, i) =>
                `<article><small>${i < d.unread ? '● Új · ' : ''}${new Date(m.at).toLocaleString('hu-HU')}</small>${escape(m.text)}</article>`,
            )
            .join('') || '<p>Még nem érkezett ajándék vagy jutalom.</p>'
    else if (tab === 2)
      html = state.friends.length
        ? `<article><strong>Egyenleg · ${d.coins} ◈</strong><label>Barát<select id="recipient">${state.friends.map((f, i) => `<option value="${i}">${escape(f.name)}</option>`).join('')}</select></label>
 <label>Ajándék<select id="present">${Object.entries(catalog)
   .map(([id, item]) => `<option value="${id}">${item.name} · ${cost(id, d.sale)} ◈</option>`)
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
    }
    root.innerHTML = `${tab === 1 ? '' : `<nav>${titles.map((t, i) => (i === 1 ? '' : `<button class="secondary" data-tab="${i}" aria-pressed="${tab === i}">${t}</button>`)).join('')}</nav>`}<output role="status"></output>${html}${button('back', 'Vissza')}`
    if (section && (!account || state)) {
      const node = root.querySelector('#' + section)
      if (node?.matches('details')) node.open = true
      node?.scrollIntoView({ block: 'start' })
      section = null
    }
    if (tab !== 1)
      document.getElementById('modalHeading').textContent = tab === 0 ? 'Arénaklub' : titles[tab]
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
      state = await clubCall('hub', body)
      account.player.owned = state.rewards.owned
      account.rewards = state.rewards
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
    if (b.dataset.tab !== undefined) {
      tab = Number(b.dataset.tab)
      render()
      return
    }
    const { action } = b.dataset
    if (action === 'back') return back()
    if (action === 'login') return document.getElementById('account').click()
    if (action === 'retry') return load()
    const body = { action }
    if (action === 'send') {
      const friend = state.friends[root.querySelector('#recipient').value]
      const item = root.querySelector('#present').value
      const price = cost(item, state.rewards.sale)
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
