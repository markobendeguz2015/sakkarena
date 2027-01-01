import { Match, colorName } from './game.js'
import { scoped, currentAccount, clubCall } from './account.js'
import { studyBoard, requestAnalysis } from './learning.js'

const $ = id => document.getElementById(id)
const databases = new Map()
async function storage(name, action, value) {
  if (!databases.has(name)) databases.set(name,new Promise((resolve,reject)=>{
    const req = indexedDB.open(name,1)
    req.onupgradeneeded = () => req.result.createObjectStore('games',{keyPath:'id'})
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }))
  const db = await databases.get(name)
  return new Promise((resolve,reject)=>{
    const tx = db.transaction('games',action==='put'?'readwrite':'readonly')
    const req = tx.objectStore('games')[action](value)
    tx.oncomplete = () => resolve(req.result)
    tx.onabort = () => reject(tx.error)
  })
}

async function upload(name,g) {
  if (name!==scoped('archive.v1') || !currentAccount()) return
  await clubCall('vault',{op:'archiveSave',game:g})
  const local = await storage(name,'get',g.id)
  if (local?.at===g.at) await storage(name,'put',{...g,synced:true})
}

export async function saveGame(match) {
  if (!match?.over) return
  const name = scoped('archive.v1')
  const g = JSON.parse(match.serialize())
  delete g.rewardUndo
  g.result = match.winner
  g.at = Date.now()
  try {
    const prev = await storage(name,'get',g.id)
    if (prev && prev.moves.join()===g.moves.join() && prev.result===g.result) return
    await storage(name,'put',g)
  } catch {
    try { localStorage.setItem(name+':'+g.id,JSON.stringify(g)) } catch {}
  }
  try { await upload(name,g) } catch {} // Retry pending games on next visit.
}

const modes = {computer:'Gép ellen',local:'Helyi',online:'Online'}
function mode(g) {
  if (g.hill) return 'Király a hegyen'
  if (g.randomId!==undefined) return 'RandomSakk'
  if (g.bossId!==undefined) return 'FinalBoss'
  return modes[g.options.mode]
}

export async function showHistory(modal,theme) {
  modal('Partielőzmények','<p id="archiveLoading">Partik betöltése…</p>')
  const loading = $('archiveLoading')
  const name = scoped('archive.v1')
  const games = new Map()
  try {
    for (const g of await storage(name,'getAll')) games.set(g.id,g)
  } catch {}
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(name+':')) {
      const g = JSON.parse(localStorage.getItem(key))
      if (!games.has(g.id)) games.set(g.id,g)
    }
  } catch {}
  let note = 'Vendégként az ebben a böngészőben mentett partik láthatók.'
  if (currentAccount()) {
    note = ''
    try {
      for (const g of games.values()) if (!g.synced) await upload(name,g)
      let before
      do {
        if (!loading.isConnected || name!==scoped('archive.v1')) return
        const page = await clubCall('vault',{op:'archiveList',before})
        for (const g of page.games) games.set(g.id,g)
        before = page.next
      } while (before)
    } catch { note = 'A szinkronizálás nem sikerült. A lista hiányos lehet.' }
  }
  if (!loading.isConnected) return
  const list = [...games.values()].sort((a,b)=>b.at-a.at)
  function page(start) {
    modal('Partielőzmények','<section class="studyPanel" id="gameList"></section>')
    const root = $('gameList')
    if (!list.length) root.textContent = 'Még nincs mentett parti.'
    for (const g of list.slice(start,start+10)) {
      const row = document.createElement('button')
      row.className = 'lesson'
      const outcome = g.result ? colorName[g.result]+' nyert' : 'Döntetlen'
      row.textContent = g.date+' · '+mode(g)+' · '+outcome+' · '+g.moves.length+' féllépés'
      row.onclick = () => replay(new Match(g),()=>page(start))
      root.append(row)
    }
    for (const [label,index] of [['Újabb partik',start-10],['Régebbi partik',start+10]]) {
      if (index<0 || index>=list.length) continue
      const btn = document.createElement('button')
      btn.textContent = label
      btn.onclick = () => page(index)
      root.append(btn)
    }
    root.append(note)
  }
  function replay(m,back) {
    const n = m.history.length
    modal(mode(m),`<div class="study">
      <div id="studyBoard" aria-label="Visszajátszás"></div>
      <section class="studyPanel">
        <strong id="archiveResult"></strong><span id="archiveMove"></span>
        <input type="range" min="0" max="${n}" id="archiveSeek" aria-label="Lépés">
        <div class="studyActions"><button id="prevPly">← Vissza</button><button id="nextPly">Előre →</button></div>
        <button class="primary" id="analyzeGame" ${n?'':'disabled'}>Elemzés és lépéspontosság</button>
        <button id="backList">Partielőzmények</button>
      </section></div>`)
    const draw = studyBoard(theme,m.options.side==='b',false)
    $('archiveResult').textContent = (m.winner ? colorName[m.winner]+' nyert' : 'Döntetlen')+' · Saját szín · '+colorName[m.options.side]
    function seek(i) {
      m.review = i===n ? null : i
      const move = m.history[i-1]
      draw(m.position,move?.from,move?.to)
      $('archiveMove').textContent = i+' / '+n+' · '+(move?.san || 'Kezdőállás')
      $('archiveSeek').value = i
      $('prevPly').disabled = !i
      $('nextPly').disabled = i===n
      $('prevPly').onclick = () => seek(i-1)
      $('nextPly').onclick = () => seek(i+1)
    }
    $('archiveSeek').oninput = e => seek(Number(e.target.value))
    $('backList').onclick = back
    $('analyzeGame').onclick = () => requestAnalysis(modal,m,theme)
    seek(0)
  }
  page(0)
}
