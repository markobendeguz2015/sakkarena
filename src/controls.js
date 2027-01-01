import { colorName, pieceName } from './game.js'
import { boardSurface, themes } from './themes.js'
import { atlas } from './piece-sets.js'

export function input(board, actions) {
  const canvas = document.querySelector('#board')
  let pointer, focus
  function target(e, moving = false) {
    const { square, figure, point } = board.pick(e)
    // A tall piece can project into the next rank. Prefer valid captures,
    // but do not let the dragged piece intercept its own target square.
    if (actions.legal(figure)) return { square: figure, point }
    if (actions.legal(square)) return { square, point }
    return { square: moving ? square : figure || square, point }
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary || pointer) return
    const { square } = target(e)
    if (!square) return
    focus = null
    actions.mark('focus', null)
    canvas.setPointerCapture(e.pointerId)
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, square, draggable: actions.canDrag(square) }
  }
  canvas.onpointermove = (e) => {
    if (!pointer) {
      if (e.pointerType === 'touch') return
      const { square } = target(e)
      canvas.style.cursor = actions.legal(square) || actions.canDrag(square) ? 'pointer' : ''
      actions.mark('hover', square)
      return
    }
    if (pointer.id !== e.pointerId || !pointer.draggable) return
    if (!pointer.dragging && Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 6) {
      pointer.dragging = true
      actions.select(pointer.square)
    }
    if (pointer.dragging) {
      const { square, point } = target(e, true)
      actions.mark('hover', square)
      board.drag(pointer.square, point)
    }
  }
  canvas.onpointerup = (e) => {
    if (!pointer || e.pointerId !== pointer.id) return
    const { square, dragging } = pointer
    pointer = null
    if (dragging) {
      const to = target(e, true).square
      board.drag(null, null)
      if (actions.legal(to)) actions.click(to)
      else actions.select(null)
    } else actions.click(square)
    actions.mark('hover', null)
  }
  canvas.onlostpointercapture = () => {
    if (pointer?.dragging) board.drag(null, null)
    pointer = null
  }
  canvas.onpointerleave = () => actions.mark('hover', null)
  canvas.onblur = () => actions.mark('focus', null)
  function announce() {
    const piece = actions.piece(focus)
    const description = piece ? colorName[piece.color] + ' ' + pieceName[piece.type] : 'üres'
    document.querySelector('#announcement').textContent =
      focus + ', ' + description + (actions.legal(focus) ? ', lehetséges lépés' : '')
    actions.mark('focus', focus)
  }
  canvas.onfocus = () => {
    if (!canvas.matches(':focus-visible')) return
    focus ??= actions.flipped() ? 'e7' : 'e2'
    announce()
  }
  canvas.onkeydown = (e) => {
    const vectors = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
    if (e.key in vectors) {
      const [x, y] = vectors[e.key],
        k = actions.flipped() ? -1 : 1
      focus ??= k === 1 ? 'e2' : 'e7'
      const file = Math.max(97, Math.min(104, focus.charCodeAt(0) + k * x))
      const rank = Math.max(1, Math.min(8, Number(focus[1]) + k * y))
      focus = String.fromCharCode(file) + rank
      announce()
    } else if (e.key === 'Enter' || e.key === ' ') {
      focus ??= actions.flipped() ? 'e7' : 'e2'
      actions.click(focus)
      announce()
    } else if (e.key === 'Escape') actions.select(null)
    else return
    e.preventDefault()
  }
  return () => {
    focus = null
    document.querySelector('#announcement').textContent = ''
  }
}

// The sprite atlas is rendered from the same models as the 3D board.
export function sprite({ type, color }) {
  const x = 'pnbrqk'.indexOf(type) * 20
  return (
    '<span class="sprite" style="background-position:' + x + '% ' + (color === 'w' ? 0 : 100) + '%"></span>'
  )
}

// Browsers without WebGL2 still have the same rules, engine and game controls.
export function flatBoard(onClick) {
  const board = document.querySelector('#flatBoard')
  document.querySelector('#board').hidden = true
  document.querySelector('#camera').hidden = true
  board.hidden = false
  const surface = boardSurface()
  board.append(surface.canvas)
  const cells = Array.from({ length: 64 }, () => {
    const cell = document.createElement('button')
    cell.onclick = () => onClick(cell.dataset.square)
    board.append(cell)
    return cell
  })
  return {
    snapshot() {
      const image = document.createElement("canvas")
      image.width = image.height = 800
      const ctx = image.getContext("2d")
      ctx.drawImage(surface.canvas,0,0,800,800)
      ctx.font = "80px serif"
      ctx.textAlign = "center"
      cells.forEach((cell,i)=>{
        const type = cell.dataset.piece
        if (!type) return
        ctx.fillStyle = cell.classList.contains("w") ? "white" : "#151529"
        ctx.shadowBlur = 6
        ctx.shadowColor = "#000"
        ctx.fillText("♚♛♜♝♞♟"["kqrbnp".indexOf(type)],i%8*100+50,Math.floor(i/8)*100+80)
      })
      return {image,rect:board.getBoundingClientRect()}
    },
    center(square) {
      const r = cells.find((c) => c.dataset.square === square).getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    },
    render({ pieces, sets, summit, flip, selected, legal, check, hint, last, labels, theme }) {
      for (const side of ['w','b']) board.dataset[side] = sets[side].id
      for (const side of ['w','b']) board.classList.toggle('omega-'+side, sets[side].id === 'omega')
      for (const side of ['w','b']) board.classList.toggle('studio-'+side, !!sets[side].enabled)
      for (const side of ['w','b']) board.style.setProperty('--lot-'+side, (sets[side].hue || 0)+'deg')
      board.style.setProperty('--white-pieces', atlas(sets.w))
      board.style.setProperty('--black-pieces', atlas(sets.b))
      if (surface.setTheme(theme)) board.style.borderColor = themes[theme].rim
      cells.forEach((cell, i) => {
        const n = flip ? 63 - i : i,
          x = n % 8,
          y = n >> 3,
          square = 'abcdefgh'[x] + (8 - y)
        const piece = pieces.find((p) => p.square === square)
        cell.dataset.square = square
        cell.dataset.piece = piece?.type || ''
        cell.dataset.label = labels && (i % 8 === 0 || i >= 56) ? square : ''
        cell.className = [
          summit?.includes(square) ? 'summit' : '',
          (x + y) % 2 ? 'dark' : '',
          piece?.color || '',
          [last?.from, last?.to].includes(square) ? 'last' : '',
          selected === square ? 'selected' : '',
          legal.some((m) => m.to === square) ? 'legal' : '',
          [hint?.from, hint?.to].includes(square) ? 'hint' : '',
          check === square ? 'check' : '',
        ].join(' ')
        cell.innerHTML = piece ? sprite(piece) : ''
        cell.ariaLabel = square + (piece ? ', ' + colorName[piece.color] + ' ' + pieceName[piece.type] : '')
      })
    },
  }
}
