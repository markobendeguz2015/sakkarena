import { mates } from './catalog.js'
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
function layer(parent, duration, paint) {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999'
  const w = innerWidth,
    h = innerHeight
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  parent.append(canvas)
  const start = performance.now()
  function frame(time) {
    const t = Math.max(0, (time - start) / duration)
    if (t >= 1 || !canvas.isConnected || parent.open === false) {
      canvas.remove()
      return
    }
    ctx.clearRect(0, 0, w, h)
    ctx.save()
    paint(ctx, w, h, t)
    ctx.restore()
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
export function celebrateWin(id) {
  if (!id || reduced()) return
  const dialog = document.getElementById('modal')
  dialog.querySelector('canvas[data-prize]')?.remove()
  const random = Array.from({ length: 400 }, () => Math.random())
  layer(dialog, 2000, (c, w, h, t) => {
    c.globalAlpha = Math.min(1, (1 - t) * 4)
    if (id === 'goldRain') {
      for (let i = 0; i < 120; i++) {
        const y = (t * 1.65 - random[i]) * h
        c.save()
        c.translate(random[i + 120] * w + 25 * Math.sin(t * 7 + i), y)
        c.rotate(5 * t + i)
        c.fillStyle = ['#ffe497', '#ffb737', '#fff5d8'][i % 3]
        c.fillRect(-3, -6, 6 * Math.cos(14 * t + i), 12)
        c.restore()
      }
    } else if (id === 'lightning') {
      c.strokeStyle = '#c9faff'
      c.shadowColor = '#439aff'
      c.shadowBlur = 15
      c.globalAlpha *= Math.min(1, 2 * (1 - t))
      for (let i = 0; i < 3; i++) {
        const x = w * [0.14, 0.86, 0.5][i]
        c.beginPath()
        c.moveTo(x, 0)
        for (let j = 1; j <= Math.min(26, t * 95); j++) {
          const dx = (random[i * 30 + j] - 0.5) * Math.min(130, w * 0.22)
          const y = (j * h) / 30
          c.lineTo(x + dx, y)
          if (j % 4 === 0) {
            c.lineTo(x + dx * 2, y + 32)
            c.lineTo(x + dx, y)
          }
        }
        c.lineWidth = 3
        c.stroke()
      }
    } else {
      for (let i = 0; i < 6; i++) {
        const age = (t - i * 0.11) * 2.3
        if (age <= 0 || age >= 1) continue
        const x = [0.2, 0.8, 0.53, 0.14, 0.85, 0.39][i] * w,
          y = [0.25, 0.36, 0.15, 0.65, 0.7, 0.45][i] * h
        c.strokeStyle = ['#ffce64', '#67ffef', '#ef97ff'][i % 3]
        c.lineWidth = 2.6
        c.globalAlpha = 1 - age * age
        for (let j = 0; j < 52; j++) {
          const angle = j * 2.4,
            r = (1 - (1 - age) ** 3) * (45 + random[i * 52 + j] * 100)
          const dx = Math.cos(angle) * r,
            dy = Math.sin(angle) * r
          c.beginPath()
          c.moveTo(x + dx, y + dy + age * age * 80)
          c.lineTo(x + dx * 0.92, y + dy * 0.92 + age * age * 80)
          c.stroke()
        }
      }
    }
  })
  dialog.lastElementChild?.matches('canvas') && dialog.lastElementChild.setAttribute('data-prize', '')
}
export function rareMove(board, move, set, golden = false) {
  if (set?.id === 'paradox' && !reduced()) {
    const gates = [board.center(move.from),board.center(move.to)]
    const size = Math.max(12,Math.abs(board.center('e4').x-board.center('d4').x)*.48)
    layer(document.fullscreenElement || document.body,760,(c,w,h,t)=>{
      gates.forEach(({x,y},i)=>{
        const k = Math.max(0,Math.sin(Math.PI*(t-i*.13)/.87))
        c.save()
        c.translate(x,y)
        c.scale(size*k,size*k*.65)
        c.globalAlpha=k
        c.strokeStyle=c.shadowColor=i?'#61faff':'#fa5dff'
        c.shadowBlur=14
        c.lineWidth=.09
        for(let j=0;j<4;j++){
          c.rotate(t*4+1)
          c.beginPath()
          c.arc(0,0,1-j*.14,0,4.7)
          c.stroke()
        }
        c.restore()
      })
    })
    return
  }
  if (golden) set = {id:'arena',accent:'#ffdc68'}
  if (
    reduced() ||
    !['prism','evolving','arena', 'nebula', 'eclipse', 'nova', 'glacier', 'diamond', 'grandmaster'].includes(set?.id)
  )
    return
  const from = board.center(move.from),
    to = board.center(move.to)
  layer(document.fullscreenElement || document.body, 640, (c, w, h, t) => {
    if (golden) {
      c.globalAlpha = (1-t)**2
      c.lineCap = 'round'
      c.shadowColor = '#ff9922'
      c.shadowBlur = 14
      c.strokeStyle = '#ffed99'
      c.lineWidth = 6
      c.beginPath()
      c.moveTo(from.x, from.y)
      c.lineTo(to.x, to.y)
      c.stroke()
    }
    const k = Math.min(1, t * 2)
    c.fillStyle = set.accent
    c.shadowColor = set.accent
    c.shadowBlur = 8
    for (let i = 0; i < 27; i++) {
      const p = Math.max(0, k - i / 45)
      const x = from.x + (to.x - from.x) * p,
        y = from.y + (to.y - from.y) * p
      c.globalAlpha = (1 - t) * (1 - i / 30)
      c.beginPath()
      c.arc(x + Math.cos(i * 4) * 6, y + Math.sin(i * 4) * 6, 3, 0, Math.PI * 2)
      c.fill()
    }
    if (t > 0.42) {
      c.strokeStyle = set.accent
      c.lineWidth = 3
      c.globalAlpha = (1 - t) * 1.6
      c.beginPath()
      c.ellipse(to.x, to.y, (t - 0.4) * 65, (t - 0.4) * 46, 0, 0, Math.PI * 2)
      c.stroke()
    }
  })
}

// A separate top-layer canvas works both above the shop preview and before the result dialog.
export async function playMate(id, origin, stones = [], snapshot) {
  if (reduced() || document.getElementById('mateStage')) return
  const stage = document.createElement('dialog')
  stage.id = 'mateStage'
  stage.ariaLabel = 'Sakk-matt'
  stage.style.cssText = 'background:transparent;border:0;box-shadow:none;padding:0;overflow:visible'
  document.body.append(stage)
  stage.showModal()
  const duration = ["chronos","ragnarok"].includes(id) ? 2700 : 1750
  const colors = {
    inferno: '#ff6722',
    freeze: '#99edff',
    tornado: '#b7d4ff',
    meteor: '#ffac50',
    sakura: '#ff94cd',
    dragon: '#6affb7',
    abyss: '#9356ff',
    royalty: '#ffd65e',
    supernova: '#69aaff',
    crystal: '#77ffff',
    christmasSnow: '#8de8ff',
  }
  const tone = colors[id]
  const tau = Math.PI * 2
  layer(stage, duration, (c, w, h, t) => {
    if (id === 'ragnarok') {
      const k=Math.max(0,(t-.38)/.62)
      c.globalAlpha=Math.min(1,t*6,(1-t)*7)
      const sky=c.createRadialGradient(w/2,h*.45,0,w/2,h*.45,h*.9)
      sky.addColorStop(0,'#ffb429')
      sky.addColorStop(.38,'#8a1b12')
      sky.addColorStop(1,'#0e061b')
      c.fillStyle=sky
      c.fillRect(0,0,w,h)
      c.translate(w/2,h*.45)
      const r=Math.min(w,h)*.29
      for(let j=0;j<32;j++){
        c.save()
        c.rotate(j*tau/32)
        c.translate(k*r*(1.4+Math.sin(j*23)),0)
        c.rotate(k*Math.sin(j)*4)
        c.beginPath()
        c.moveTo(0,0)
        c.arc(0,0,r,-.105,.105)
        c.closePath()
        c.fillStyle=['#121528','#27324a','#342034','#181627'][j%4]
        c.fill()
        c.strokeStyle='#ff8923'
        c.lineWidth=1+3*k
        c.stroke()
        c.restore()
      }
      for(let j=0;j<85;j++){
        const x=((j*.618+t*.25)%1-.5)*w
        const y=((j*.37+t*1.6)%1-.5)*h
        c.strokeStyle='#ffdd80'
        c.lineWidth=1+j%4
        c.beginPath()
        c.moveTo(x,y)
        c.lineTo(x-9,y-27)
        c.stroke()
      }
      return
    }
    if (id === 'rift') {
      const x=origin?.x ?? w/2, y=origin?.y ?? h/2
      const radius=Math.hypot(w,h)*Math.min(1,t*3)
      c.translate(x,y)
      c.globalAlpha=Math.min(1,(1-t)*3)
      const glow=c.createRadialGradient(0,0,0,0,0,Math.max(1,radius))
      glow.addColorStop(0,'#efc9ff')
      glow.addColorStop(.08,'#7d13c9bb')
      glow.addColorStop(1,'#13022288')
      c.fillStyle=glow
      c.fillRect(-x,-y,w,h)
      c.lineWidth=1.6
      c.strokeStyle='#e3faff'
      c.shadowColor='#ad53ff'
      c.shadowBlur=6
      const point=(i,j)=>{
        const angle=i*tau/18+.095*Math.sin(71*i+37*j)
        const r=radius*(j/7)**2*(1+.08*Math.sin(i+j))
        return [r*Math.cos(angle),r*Math.sin(angle)]
      }
      for(let i=0;i<18;i++) for(let j=0;j<7;j++){
        c.save()
        const shift=Math.max(0,t-.38)**2
        c.translate(...point(i,j).map(v=>v*shift*(1+Math.sin(i*3+j))))
        c.rotate(shift*Math.sin(i+j))
        c.beginPath()
        c.moveTo(...point(i,j))
        c.lineTo(...point(i,j+1))
        c.lineTo(...point((i+1)%18,j+1))
        c.closePath()
        c.fillStyle='rgba(198,180,255,'+(.11+.1*Math.cos(i*j))+')'
        c.fill()
        c.stroke()
        c.restore()
      }
      return
    }
    if (id === 'poseidon') {
      c.globalAlpha = Math.min(1,(1-t)*5)
      const water = c.createLinearGradient(0,0,0,h)
      water.addColorStop(0,'#61f6ff')
      water.addColorStop(.43,'#027494')
      water.addColorStop(1,'#021137')
      for(let j=0;j<3;j++) {
        const y = h*(1.15-1.42*t+j*.12)
        c.beginPath()
        c.moveTo(-2,h)
        for(let x=0;x<w+6;x+=5) {
          const crest = Math.sin(x*.013+14*t+j)*.066+Math.cos(x*.033-18*t)*.023
          c.lineTo(x,y+h*crest+Math.sin(x*11+t*36)*5)
        }
        c.lineTo(w+6,h)
        c.fillStyle=water
        c.fill()
        c.strokeStyle=['#ffffff','#afffff','#41dcff'][j]
        c.lineWidth=7-j
        c.shadowBlur=14
        c.shadowColor='#d6ffff'
        c.stroke()
        c.shadowBlur=0
        c.fillStyle='#ddffffaa'
        for(let n=0;n<115;n++){
          const x=w*((n*.618+t*.13)%1)
          c.beginPath()
          c.arc(x,y+h*(.066*Math.sin(x*.013+14*t+j)-.12*Math.sin(n+5*t)**2),1+n%4,0,tau)
          c.fill()
        }
      }
      return
    }
    if (id === 'chronos' && snapshot) {
      const {image,rect:r}=snapshot
      const k=Math.max(0,(t-.42)/.58)
      c.globalAlpha=Math.min(1,t*12,(1-t)*9)
      c.fillStyle='#09091c'
      c.fillRect(0,0,w,h)
      for(let i=0;i<64;i++){
        const x=i%8,y=Math.floor(i/8),a=i*17.73
        c.save()
        c.translate(r.left+(x+.5)*r.width/8+Math.sin(a)*k*w*.46,
          r.top+(y+.5)*r.height/8+(k*k*1.35-k*.37*Math.cos(a))*h)
        c.rotate(k*Math.sin(a)*4)
        c.drawImage(image,x*image.width/8,y*image.height/8,image.width/8,image.height/8,
          -r.width/16,-r.height/16,r.width/8+.5,r.height/8+.5)
        c.restore()
      }
      c.translate(w/2,h/2)
      c.globalAlpha*=1-Math.min(1,k*4)
      c.strokeStyle='#ffdc8a'
      c.lineWidth=4
      c.shadowBlur=10
      c.shadowColor='#ff9800'
      const radius=Math.min(w,h)*.23
      c.beginPath()
      c.arc(0,0,radius,0,tau)
      c.stroke()
      for(let i=0;i<60;i++){
        c.rotate(tau/60)
        c.fillStyle='#fff4c4'
        c.fillRect(-1,-radius,3,i%5?6:15)
      }
      c.rotate(Math.min(1,t*4)*tau)
      c.fillRect(-2,-radius*.83,4,radius*.83)
      c.rotate(2)
      c.fillRect(-3,-radius*.56,6,radius*.56)
      return
    }
    if (id === 'zeusBolt' || id === 'medusaStone') {
      c.globalAlpha = Math.min(1,t*6,(1-t)*5)
      c.fillStyle = id === 'zeusBolt' ? '#130d42a0' : '#062b2699'
      c.fillRect(0,0,w,h)
      if (id === 'zeusBolt') {
        c.shadowBlur=18
        c.shadowColor='#69bfff'
        for(let i=0;i<5;i++) {
          const x=w*(i+.5)/5
          c.beginPath()
          c.moveTo(x,0)
          for(let j=1;j<=25;j++) {
            const f=j/25
            c.lineTo(x+(origin.x-x)*f+Math.sin(j*83+i+t*29)*35*(1-f),origin.y*f)
          }
          c.lineWidth=5
          c.strokeStyle='#7d89ff'
          c.stroke()
          c.lineWidth=2
          c.strokeStyle='#fff'
          c.stroke()
        }
      } else {
        const size=Math.max(22,Math.min(w/9,h/10,78))
        c.textAlign='center'
        c.textBaseline='middle'
        c.font=size+'px serif'
        for(const [i,p] of stones.entries()) {
          if(t < i*.021) break
          const rock=c.createLinearGradient(p.x-size/3,p.y-size/2,p.x+size/3,p.y+size/2)
          for (let j=0;j<=12;j++) rock.addColorStop(j/12,['#effff9','#afbfb9','#536462','#81958c'][j%4])
          c.fillStyle=rock
          c.shadowBlur=10
          c.shadowColor='#60ffc3'
          c.strokeStyle='#142d26'
          c.lineWidth=3
          const glyph='♚♛♜♝♞♟'['kqrbnp'.indexOf(p.type)]
          c.strokeText(glyph,p.x,p.y)
          c.fillText(glyph,p.x,p.y)
        }
      }
      return
    }
    const unit = Math.min(w, h, 850)
    const travel = Math.min(1, t * 2.4) ** 2
    c.translate(
      w / 2 + ((origin?.x ?? w / 2) - w / 2) * (1 - travel),
      h / 2 + ((origin?.y ?? h / 2) - h / 2) * (1 - travel),
    )
    c.scale(unit, unit)
    c.globalAlpha = Math.min(1, t * 9, (1 - t) * 6)
    if (id === 'solarEclipse') {
      c.fillStyle = '#06021bee'
      c.fillRect(-6,-6,12,12)
      const corona = c.createRadialGradient(0,0,.14,0,0,.45)
      corona.addColorStop(0,'#fffada')
      corona.addColorStop(.09,'#ffb934')
      corona.addColorStop(1,'#da651000')
      c.fillStyle = corona
      c.fillRect(-.5,-.5,1,1)
      c.fillStyle = '#07031b'
      c.beginPath()
      c.arc(.6*(2*t-1)**3,0,.136,0,tau)
      c.fill()
      c.rotate(t*2)
      c.fillStyle = '#fff6bc'
      for (let i=0;i<60;i++) {
        c.rotate(tau/60)
        c.fillRect(.155 + .26*t*t,0,.01+.04*Math.sin(i*37)**2,.002)
      }
      return
    }
    if (mates[id]?.texture) {
      c.rotate(Math.sin(t * 6.28) * 0.24)
      const size = 0.32 + 0.65 * Math.sin(Math.PI * t)
      c.drawImage(mates[id].texture, -size / 2, -size / 2, size, size)
      return
    }
    function glow(x, y, r, color) {
      const g = c.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, color)
      g.addColorStop(1, color + '00')
      c.fillStyle = g
      c.fillRect(x - r, y - r, r * 2, r * 2)
    }
    function glyph(text, x, y, size, color) {
      c.fillStyle = color
      c.font = 'bold ' + Math.round(size * 1000) + 'px serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.save()
      c.translate(x, y)
      c.scale(0.001, 0.001)
      c.fillText(text, 0, 0)
      c.restore()
    }
    const burst = Math.max(0, (t - 0.36) / 0.64)
    glow(0, 0, 0.62, tone)
    if (id === 'abyss') {
      c.fillStyle = '#090317'
      c.beginPath()
      c.arc(0, 0, 0.18 * t, 0, tau)
      c.fill()
    }
    if (id === 'meteor') {
      for (let i = 0; i < 34; i++) {
        const d = Math.max(0, 0.36 - t) * 2 + i * 0.009
        if (!burst) glow(d, -d, 0.066 - i * 0.0016, i ? tone : '#ffffff')
      }
    }
    if (id === 'dragon') {
      const x = -0.48 + 0.15 * Math.sin(t * 4)
      c.save()
      c.scale(-1, 1)
      glyph('🐉', -x, -0.15, 0.26, tone)
      c.restore()
      for (let i = 0; i < 34; i++) {
        const q = (i / 34 + t * 3) % 1
        glow(
          x * (1 - q),
          -0.14 * (1 - q) + Math.sin(i * 7 + t * 34) * q * 0.038,
          0.026 + q * 0.036,
          i % 2 ? '#ff5428' : '#ffce42',
        )
      }
    }
    if (id === 'royalty') glyph('♛', 0, -0.17 - 0.38 * (1 - Math.min(1, t * 2)) ** 3, 0.28, '#ffe690')
    if (id === 'supernova') glow(0, 0, 0.1 + burst * 0.8, '#fffaff')
    for (let i = 0; i < 135; i++) {
      const p = i / 135,
        a = i * 2.4,
        speed = 0.45 + (0.52 * (i % 11)) / 10
      const phase = (p + t * speed) % 1
      const r = 0.04 + speed * burst ** 0.65
      let x = Math.cos(a) * r,
        y = Math.sin(a) * r
      const col = i % 3 ? tone : '#fff4dc'
      if (id === 'christmasSnow') {
        x = (Math.sin(a) * w) / unit + Math.sin(t * 4 + i) * 0.04
        y = ((phase * h) / unit) * 1.5 - (h / unit) * 0.75
        glyph(i % 9 === 0 ? '✦' : '❄', x, y, 0.012 + (i % 4) * 0.007, i % 9 === 0 ? '#ffe4a3' : '#e5fbff')
      } else if (id === 'sakura') {
        x = Math.cos(a) * 0.75 + 0.08 * Math.sin(9 * t + i)
        y = phase * 1.6 - 0.8
        c.fillStyle = i % 2 ? '#ffcce4' : '#ff81b6'
        c.beginPath()
        c.ellipse(x, y, 0.017, 0.007, a + t * 5, 0, tau)
        c.fill()
      } else if (id === 'inferno') {
        x = Math.sin(a) * (0.23 - 0.18 * phase) + Math.sin(t * 20 + i) * 0.024
        glow(x, 0.17 - phase * 0.62, 0.045 * (1 - phase) + 0.007, phase < 0.26 ? '#ffed68' : tone)
      } else if (id === 'tornado' || id === 'abyss') {
        const radius = id === 'abyss' ? 0.15 * t + 0.48 * (1 - phase) ** 2 : 0.04 + 0.32 * p
        x = radius * Math.cos(a + t * 12)
        y = radius * Math.sin(a + t * 12) * 0.35 + (id === 'tornado' ? 0.22 - p * 0.6 : -0.29 * x)
        glow(x, y, 0.014, col)
      } else if (id === 'crystal' || id === 'freeze') {
        if (id === 'crystal') {
          x = Math.sin(a) * 0.82 - 0.21 * t
          y = phase * 1.6 - 0.8
        }
        c.save()
        c.translate(x, y)
        c.rotate(id === 'freeze' ? a + t : -0.3)
        c.fillStyle = col
        c.beginPath()
        c.moveTo(-0.008, 0)
        c.lineTo(0, -0.032)
        c.lineTo(0.01, 0)
        c.lineTo(0, 0.018)
        c.fill()
        c.restore()
      } else if (burst || id === 'royalty') {
        if (id === 'royalty') {
          x = Math.sin(a) * 0.59
          y = phase * 1.5 - 0.75
        }
        glow(x, y, 0.013, col)
        if (id === 'supernova' || id === 'meteor') {
          c.strokeStyle = col
          c.lineWidth = 0.0018
          c.beginPath()
          c.moveTo(x * 0.62, y * 0.62)
          c.lineTo(x, y)
          c.stroke()
        }
      }
    }
    const size = id === 'abyss' ? 0.19 * (1 - t) ** 3 : 0.18 * Math.max(0, 1 - burst * 3)
    if (size > 0.01) glyph('♚', 0, 0, size, id === 'freeze' ? '#d2ffff' : '#fff6e3')
    if (burst) {
      c.shadowColor = '#121129'
      c.shadowBlur = 14
      glyph('MATT', 0, 0.08, 0.102 * Math.min(1, burst * 6), '#ffffff')
    }
  })
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, duration)
    stage.onclose = () => {
      clearTimeout(timer)
      resolve()
    }
  })
  stage.close()
  stage.remove()
}
