import { cities, catalog } from './catalog.js'
import { giftableSets, frames } from './piece-sets.js'
import { rankBadge } from './ranks.js'
const names = {
  weekly: 'Heti kihívás',
  limited: 'Limitált esemény',
  gift: 'Ajándékozás',
  warning: 'Figyelmeztetés',
  bulk: 'Tömeges ajándék',
  assignRank: 'Rang módosítása',
  newRank: 'Rang létrehozása',
  stealth: 'Láthatatlan mód',
  undoGift: 'Visszavonás',
  kick: 'Tag eltávolítása',
  deleteClan: 'Klán törlése',
  renameClan: 'Klán átnevezése',
  letter: 'Hivatalos üzenet',
  moderate: 'Moderáció',
  generate: 'Ajándékkód létrehozása',
  revoke: 'Kód törlése',
  badge: 'Jelvény',
  resolve: 'Bejelentés lezárása',
  dismiss: 'Ellenőrzés lezárása',
  notice: 'Közlemény',
  maintenance: 'Karbantartás',
  double: 'Dupla érme',
  sale: 'Akció',
  cup: 'Verseny',
  cancelCup: 'Verseny törlése',
}
const btn = (id, label) => `<button class="secondary" id="${id}">${label}</button>`
export function studio({ extra, find, bind, control, line, time, api, reward, target, selected, reload }) {
  extra.insertAdjacentHTML(
    'afterbegin',
    `
 <details><summary>Játékosprofil és visszavonás</summary>
 <small>Először válassz játékost a keresőben. Csak az itt naplózott adminajándékok vonhatók vissza, elegendő egyenleggel.</small>
 ${btn('record', 'Adatlap megnyitása')}<div id="dossier"></div></details>
 <details><summary>Tömeges ajándék és postaláda</summary><small>A fenti ajándékot minden regisztrált játékos megkapja. A már meglévő tárgyakat kihagyjuk.</small>
 ${btn('bulk', 'Ajándék mindenkinek')}
 <label>Hivatalos üzenet<textarea id="letter" maxlength="500"></textarea></label>
 ${btn('direct', 'Küldés a kiválasztott játékosnak')}${btn('everyone', 'Üzenet mindenkinek')}</details>
 <details><summary>Egyedi rangok</summary>
 <label>Rang neve<input maxlength="22" id="rankName" placeholder="Villámkirály"></label>
 <div class="tints"><label>Kezdőszín<input id="tintA" type="color" value="#81e6ff"></label><label>Végszín<input id="tintB" type="color" value="#cb97ff"></label></div>
 <div id="sample"></div>${btn('newRank', 'Rang létrehozása')}
 <label>Rang a kiválasztott játékosnak<select id="ranks"></select></label>${btn('assignRank', 'Rang beállítása')}</details>
 <details><summary>Klánkezelés</summary>${btn('teams', 'Klánok betöltése')}<div id="teamList"></div></details>
 <details><summary>Heti kihívás</summary><p id="activeQuest"></p>
 <label>Kihívás neve<input id="questName" maxlength="42"></label>
 <label>Feladat<select id="metric"><option value="wins">Győzelmek</option><option value="games">Partik</option></select></label>
 <label>Cél<input id="goal" type="number" min="1" max="1000" value="5"></label>
 <label>Jutalom ládákban<input type="number" min="1" max="1000" id="count" value="2"></label>
 <small>Hetente egy jutalom. A heti eredményeket a következő ellenőrzött parti után számítjuk be. Az új kihívás lecseréli az előzőt.</small>
 ${btn('weekly', 'Kihívás indítása')}${btn('stopWeekly', 'Leállítás')}</details>
 <details><summary>Limitált ajándék és visszaszámlálás</summary><p id="activeDrop"></p>
 <label>Esemény neve<input id="dropName" maxlength="42"></label><label>Ajándék<select id="drop"></select></label>
 <label>Átvételi idő órában<input id="length" type="number" min="1" max="8760" value="24"></label>
 <small>Az Arénaklubban vehető át. Az új esemény lezárja az előzőt. Az átvett jutalom megmarad.</small>
 ${btn('limited', 'Esemény indítása')}${btn('stopLimited', 'Leállítás')}</details>
 <details><summary>Alapítói eszközök</summary>
 ${btn('stealth', 'Láthatatlan mód')}
 <small>Elrejt az online listán és a barátok előtt. A lejátszott partik ellenfelei továbbra is látnak.</small>
 ${btn('sandbox', 'Privát tesztmód')}<article id="draft" hidden></article></details>
 <details><summary>Műveleti napló</summary>${btn('audit', 'Napló megnyitása')}<div id="logs"></div></details>`,
  )
  const val = (id) => find('#' + id).value.trim()
  const rank = () => ({ name: val('rankName'), a: val('tintA'), b: val('tintB') })
  const choice = () => find('#drop').selectedOptions[0].text
  for (const s of [...giftableSets, ...Object.entries(cities).map(([id, c]) => ({ id, name: c.name }))])
    find('#drop').add(new Option(s.name, s.id))
  const sample = () => (find('#sample').innerHTML = rankBadge(0, false, rank()) || 'Írj be egy rangnevet.')
  for (const id of ['rankName', 'tintA', 'tintB']) find('#' + id).oninput = sample
  sample()
  let hidden = false
  function update(d) {
    hidden = d.stealth
    find('#stealth').textContent = hidden ? 'Láthatatlan mód kikapcsolása' : 'Láthatatlan mód bekapcsolása'
    find('#activeQuest').textContent = d.weekly
      ? d.weekly.name + ' · ' + d.weekly.goal + ' · ' + d.weekly.count + ' láda'
      : 'Nincs egyedi kihívás.'
    find('#activeDrop').textContent = d.limited
      ? d.limited.name + ' · ' + d.limited.prize.label + ' · ' + time(d.limited.until)
      : 'Nincs aktív esemény.'
    find('#ranks').replaceChildren(
      new Option('Győzelmek szerinti rang', ''),
      ...(d.ranks || []).map((r) => new Option(r.name, r.id)),
    )
  }
  const dossier = find('#dossier')
  const clear = () => dossier.replaceChildren()
  target.addEventListener('change', clear)
  find('input').addEventListener('input', clear)
  async function record() {
    const id = target.value
    if (!id) return 'Válassz játékost.'
    const d = await api('record', { id })
    if (id !== target.value) return
    clear()
    line(dossier, (d.name || 'Játékos') + ' · ' + (d.rank?.name || 'Alaprang') + ' · ' + d.rating + ' Élő')
    line(dossier, d.wins + ' győzelem · ' + d.losses + ' vereség · rekord ' + (d.best || 0))
    line(dossier, 'Utolsó belépés · ' + (d.last != null ? time(d.last) : 'Még nincs adat'))
    line(dossier, d.coins + ' érme · ' + (d.chests || 0) + ' láda')
    const items = [
      ...d.items.map((k) => catalog[k]?.name || k),
      ...d.owned.map((k) => giftableSets.find((s) => s.id === k)?.name || k),
      ...d.frames.map((i) => frames[i]),
      ...(d.badges || []).map((b) => b.name),
    ]
    line(dossier, 'Tárgyak · ' + (items.join(', ') || 'Nincs'))
    if (d.banned)
      control(dossier, 'Kitiltás feloldása', async () => {
        if (!confirm('Feloldod a tiltást? ' + d.name)) return
        await api('moderate', { id, mode: 'lift', reason: 'Feloldás az adatlapról' })
        await record()
      })
    for (const r of d.receipts)
      control(dossier, 'Visszavonás · ' + r.label + ' · ' + time(r.at), async () => {
        if (!confirm(d.name + ' · Visszavonod? ' + r.label)) return
        await api('undoGift', { id, receipt: r.id })
        await record()
      })
  }
  bind('#record', record)
  bind('#newRank', async () => {
    await api('newRank', rank())
    await reload()
    return 'Rang létrehozva.'
  })
  bind('#assignRank', async () => {
    if (!target.value) return 'Válassz játékost.'
    if (!confirm(selected() + ' · ' + find('#ranks').selectedOptions[0].text + '?')) return
    await api('assignRank', { id: target.value, rank: val('ranks') })
    return 'Mentve. Frissítés után látható.'
  })
  bind('#bulk', async () => {
    const r = reward()
    if (
      !confirm(
        'Minden fióknak elküldöd? ' +
          find('#gift').selectedOptions[0].text +
          (['coins', 'chests'].includes(r.item) ? ' × ' + r.amount : ''),
      )
    )
      return
    return 'Kézbesítve · ' + (await api('bulk', { all: true, ...r })).count
  })
  for (const all of [true, false])
    bind(all ? '#everyone' : '#direct', async () => {
      if (!all && !target.value) return 'Válassz játékost.'
      if (
        !val('letter') ||
        !confirm('Küldés · ' + (all ? 'Minden játékos' : selected()) + '\n' + val('letter'))
      )
        return
      const { count } = await api('letter', { all, id: target.value, text: val('letter') })
      find('#letter').value = ''
      return 'Kézbesítve · ' + count
    })
  async function teams() {
    const root = find('#teamList')
    const { teams } = await api('teams')
    root.replaceChildren()
    if (!teams.length) return 'Nincs klán.'
    for (const c of teams) {
      const box = document.createElement('details'),
        head = document.createElement('summary')
      head.textContent = c.name + ' · ' + c.members.length + ' tag'
      box.append(head)
      root.append(box)
      const change = async (op, fields) => {
        await api(op, { code: c.code, ...fields })
        await teams()
      }
      control(box, 'Átnevezés', () => {
        const name = prompt('Új klánnév', c.name)
        if (name) return change('renameClan', { name })
      })
      control(box, 'Klán törlése', () => {
        if (confirm('Végleg törlöd a klánt az összes pontjával? ' + c.name)) return change('deleteClan', {})
      })
      for (const m of c.members)
        control(box, 'Eltávolítás · ' + (m.name || 'Játékos'), () => {
          if (confirm('Eltávolítod a tagot és a pontjait? Az utolsó taggal a klán is megszűnik.'))
            return change('kick', { id: m.id })
        })
    }
  }
  bind('#teams', teams)
  const weekly = () => ({
    name: val('questName'),
    goal: +val('goal'),
    metric: val('metric'),
    count: +val('count'),
  })
  const limited = () => ({ name: val('dropName'), hours: +val('length'), item: val('drop') })
  for (const [id, op, fields] of [
    ['weekly', 'weekly', weekly],
    ['limited', 'limited', limited],
    ['stopWeekly', 'weekly', () => ({ stop: true, metric: 'wins' })],
    ['stopLimited', 'limited', () => ({ stop: true })],
    ['stealth', 'stealth', () => ({ on: !hidden })],
  ]) {
    bind('#' + id, async () => {
      if (!confirm(find('#' + id).textContent + '?')) return
      await api(op, fields())
      await reload()
      return 'Mentve.'
    })
  }
  bind('#sandbox', () => {
    const box = find('#draft')
    box.hidden = !box.hidden
    if (box.hidden) return
    box.replaceChildren()
    line(box, 'Privát próba · nincs mentés vagy kiosztás')
    box.insertAdjacentHTML('beforeend', rankBadge(0, false, rank()))
    const q = weekly(),
      e = limited()
    let n = 0
    const label = line(box, '')
    const draw = () =>
      (label.textContent =
        (q.name || 'Kihívás') +
        ' · ' +
        n +
        '/' +
        q.goal +
        ' ' +
        (q.metric === 'wins' ? 'győzelem' : 'parti') +
        (n >= q.goal ? ' · +' + q.count + ' láda' : ''))
    draw()
    control(box, 'Próbaparti nyerése', () => {
      n++
      draw()
    })
    line(box, (e.name || 'Esemény') + ' · ' + choice() + ' · ' + e.hours + ' óra')
    control(box, 'Átvétel kipróbálása', () => 'Átvéve · ' + choice())
  })
  async function logs(offset = 0) {
    const root = find('#logs')
    const { rows } = await api('audit', { offset })
    root.replaceChildren()
    if (offset) control(root, 'Újabb', () => logs(offset - 50))
    for (const r of rows)
      line(root, time(r.at) + ' · ' + (names[r.kind] || r.kind) + ' · ' + r.label + ' · ' + r.detail)
    if (rows.length === 50) control(root, 'Régebbi', () => logs(offset + 50))
    if (!rows.length) return 'Nincs több bejegyzés.'
  }
  bind('#audit', () => logs())
  return update
}
