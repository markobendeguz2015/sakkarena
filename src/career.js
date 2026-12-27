export const stages = [
  'Klubújonc',
  'Klubjátékos',
  'Városi torna',
  'Megyei kupa',
  'Országos selejtező',
  'Országos döntő',
  'Európa-kupa',
  'Világbajnoki selejtező',
  'Elődöntő',
  'Világbajnoki döntő',
]
const bots = ['Szikra', 'Bástya', 'Orion', 'Titán']
export function nextRobot(wins, previous) {
  const target = [0, 1, 0, 2, 1, 2, 3, 1, 2, 3][wins]
  const level = target === previous ? (target === 0 ? 1 : target - 1) : target
  return { level, name: bots[level] }
}
export function career(key) {
  let state = { wins: 0, games: 0 }
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (saved && Number.isInteger(saved.wins) && saved.wins >= 0 && saved.wins <= 10) state = saved
  } catch {}
  const save = () => localStorage.setItem(key, JSON.stringify(state))
  const active = (game) => game.options.mode === 'computer' && state.id === game.id
  return {
    active,
    get state() {
      return state
    },
    begin(game) {
      if (state.wins === 10) state = { wins: 0, games: 0 }
      const { level, name } = nextRobot(state.wins, state.level)
      Object.assign(state, { id: game.id, level, name, finished: false })
      Object.assign(game.options, { mode: 'computer', level, side: 'w', flip: false, minutes: 0 })
      save()
    },
    finish(game) {
      if (!active(game) || state.finished || !game.over) return
      state.games++
      if (game.winner === game.options.side) state.wins++
      state.finished = true
      save()
    },
  }
}
