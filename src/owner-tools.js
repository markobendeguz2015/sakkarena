import { clubCall, currentAccount } from './account.js'
import { pieceSets, gifts, arenaSet, founderSet, frames } from './piece-sets.js'
import { models, weeklySet } from './lots.js'
import { themes } from './themes.js'
import { scenes } from './backgrounds.js'
import { mates, effects } from './catalog.js'
import { auras, titles, seasonItems } from './seasons.js'
import { playMate, celebrateWin } from './effects.js'

export function enterAdmin(modal, open) {
  modal('Admin · PIN', `<form id="ownerPin">
    <label>Admin PIN-kód<input type="password" maxlength="64" required autocomplete="off"></label>
    <p role="alert"></p><button class="primary">Feloldás 15 percre</button></form>`)
  const form=document.getElementById('ownerPin')
  const input=form.querySelector('input')
  input.focus()
  form.onsubmit=async e=>{
    e.preventDefault()
    const submit=form.querySelector('button')
    submit.disabled=true
    try {
      await clubCall('adminPin',{pin:input.value})
      if (form.isConnected && form.closest('dialog').open) open()
    } catch (error) {
      form.querySelector('p').textContent=error.status===429 ? 'Túl sok próbálkozás. Várj öt percet.' :
        error.status===403 ? 'Hibás PIN-kód.' : 'A feloldás nem sikerült.'
    } finally { input.value=''; submit.disabled=false }
  }
}

export function livePanel(top) {
  const panel=document.createElement('details')
  panel.open=true
  panel.innerHTML='<summary>Élő vezérlőpult</summary><div class="liveEconomy"></div><small>Frissítés 15 másodpercenként. A ládák számlálása a funkció indulásától él.</small>'
  top.querySelector('#godMode').after(panel)
  const root=panel.querySelector('div')
  const active=()=>panel.isConnected && panel.closest('dialog')?.open
  let timer
  const stop=()=>clearTimeout(timer)
  panel.closest('dialog').addEventListener('close',stop,{once:true})
  async function refresh() {
    if (!active()) return
    try {
      if (!document.hidden) {
        const d=await clubCall('admin',{op:'live'})
        if (!active()) return
        const format=n=>n.toLocaleString('hu-HU')
        const numbers=top.querySelectorAll('.numbers b')
        ;[d.players,d.online,d.today].forEach((value,i)=>{if(numbers[i]) numbers[i].textContent=format(value)})
        root.replaceChildren()
        function line(tag,text) {
          const el=document.createElement(tag)
          el.textContent=text
          root.append(el)
        }
        line('strong','◈ '+format(d.total)+' érme · '+format(d.chests)+' kinyitott láda')
        line('div','Az elmúlt percben · '+format(d.lastMinute)+' láda')
        for (const [label,list,key] of [['Leggazdagabb játékosok',d.rich,'coins'],['Legtöbb bábukészlet',d.collectors,'sets']]) {
          line('h4',label)
          list.forEach((p,i)=>line('div',(i+1)+'. '+p.name+' · '+format(p[key])))
        }
        line('h4','Legutóbbi ritka nyeremények')
        if (!d.recent.length) line('div','Még nincs nyeremény.')
        for (const r of d.recent) line('div',new Date(r.at).toLocaleTimeString('hu-HU')+' · '+r.name+' · '+r.prize)
        line('small','Frissítve · '+new Date().toLocaleTimeString('hu-HU'))
      }
    } catch (e) {
      if (e.status===403) {
        if (active()) document.getElementById('admin').click()
        return
      }
      root.textContent='Újracsatlakozás…'
    }
    if (active()) timer=setTimeout(refresh,15000)
  }
  refresh()
}

// Local display overrides only. Never write these to inventory, profile or game saves.
export let preview = null
export function godMode(modal, redraw) {
  const user=currentAccount()
  if (!user?.player.arena) return
  modal('Isten mód',`<section id="godTools"><p>Csak te látod a próbát. A gyűjteményed és a készletek tulajdonosa nem változik.</p>
    <div id="look"></div><button id="applyLook" class="primary">Kipróbálás a táblán</button>
    <div id="motions"></div></section>`)
  const fields={}
  function picker(where,label,key,entries) {
    const row=document.createElement('label')
    row.textContent=label
    const select=document.createElement('select')
    fields[key]=select
    if (where==='look') select.add(new Option('Jelenlegi',''))
    for(const [id,item] of Object.entries(entries)) select.add(new Option(item.name,id))
    if (preview?.[key]) select.value=preview[key]
    row.append(select)
    document.getElementById(where).append(row)
    return select
  }
  const byId=list=>Object.fromEntries(list.map(s=>[s.id,s]))
  const sets=byId([...pieceSets,...gifts,arenaSet,founderSet,...models.slice(2),...(user.player.owned || []).map(weeklySet).filter(Boolean)])
  picker('look','Bábukészlet','set',sets)
  picker('look','Tábla','theme',themes)
  picker('look','Háttér','scene',scenes)
  const borders=[...frames.map((name,i)=>({name,color:['#ffc659','#41e1d9','#c398ff','#ff846e','#78efaa','#b5ccff'][i]})),...auras]
  picker('look','Profilkeret','frame',borders)
  const labels=[...titles,...seasonItems(user.rewards.month).filter(s=>s.id.startsWith('title'))]
  picker('look','Cím','title',labels)
  for(const [key,name,entries,run] of [['mate','Mattanimáció',mates,playMate],['effect','Győzelmi animáció',effects,celebrateWin]]) {
    const select=picker('motions',name,key,entries)
    const button=document.createElement('button')
    button.className='secondary'
    button.textContent=name+' próbája'
    button.onclick=()=>run(select.value)
    select.after(button)
  }
  document.getElementById('applyLook').onclick=()=>{
    document.getElementById('modal').close()
    document.getElementById('godExit')?.remove()
    preview=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value]))
    preview.pieces=sets[preview.set]
    preview.caption=labels[preview.title]?.name
    preview.border=borders[preview.frame]
    const exit=document.createElement('button')
    exit.id='godExit'
    exit.textContent='♛ Isten mód · Kilépés'
    exit.onclick=()=>{
      preview=null
      document.body.style.removeProperty('--landscape')
      exit.remove()
      redraw()
    }
    if (preview.scene) document.body.style.setProperty('--landscape','url("'+scenes[preview.scene].image+'")')
    else document.body.style.removeProperty('--landscape')
    document.body.append(exit)
    redraw()
    setTimeout(()=>{if(exit.isConnected) exit.click()},15*60*1000)
  }
}
