// Use calendar days, including on days with a daylight-saving transition.
export function dayNumber(date = new Date()) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000)
}

const count = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0)
const validRating = (n) => Number.isInteger(n) && n >= 0 && n <= 4000

export function progress(data) {
  const streak = count(data?.streak)
  return {
    stars: count(data?.stars),
    games: count(data?.games),
    ...(count(data?.mates) && { mates: data.mates }),
    playedDay: count(data?.playedDay),
    wonDay: count(data?.wonDay),
    puzzleDay: count(data?.puzzleDay),
    streak,
    best: Math.max(streak, count(data?.best)),
    ratings: Array.isArray(data?.ratings) ? data.ratings.slice(-31).filter(validRating) : [],
  }
}

export function missions(player, day = dayNumber()) {
  const p = progress(player.progress)
  return [
    { key: 'playedDay', title: 'Fejezz be egy partit', stars: 1, done: p.playedDay === day },
    { key: 'wonDay', title: 'Nyerj egy partit', stars: 2, done: p.wonDay === day },
    { key: 'puzzleDay', title: 'Napi feladvány vagy matt gép ellen', stars: 1, done: p.puzzleDay === day },
  ]
}

function complete(player, keys, day) {
  const p = progress(player.progress)
  for (const task of missions(player, day)) {
    if (task.done || !keys.includes(task.key)) continue
    p[task.key] = day
    p.stars += task.stars
  }
  player.progress = p
  return p
}

export function solveDaily(player, day = dayNumber()) {
  if (player.progress?.puzzleDay === day) return false
  complete(player, ['puzzleDay'], day)
  return true
}

export function trophies(player) {
  const p = progress(player.progress)
  return [
    ['Első siker', 'Nyerj egy partit', player.wins, 1, 'flag'],
    [
      'Fejtörő',
      'Oldd meg a napi feladványt vagy adj mattot gép ellen',
      Number(!!p.puzzleDay),
      1,
      'lightbulb',
    ],
    ['Mesterhármas', 'Nyerj zsinórban 3 partit', p.best, 3, 'trophy'],
    ['Lendület', 'Nyerj zsinórban 5 partit', p.best, 5, 'crown'],
    ['Bronzlovag', 'Szerezz 10 győzelmet', player.wins, 10, 'chess-knight'],
    ['Csillaggyűjtő', 'Gyűjts 24 csillagot', p.stars, 24, 'star'],
    ['Százados', 'Szerezz 100 győzelmet', player.wins, 100, 'trophy'],
    ['Legenda', 'Szerezz 1000 győzelmet', player.wins, 1000, 'crown'],
  ].map(([name, text, value, goal, icon], i) => ({
    name,
    text,
    value,
    goal,
    icon,
    earned: value >= goal || !!player.owned?.includes('cup' + i),
  }))
}

// Only the last result of an undoable match needs a receipt. A puzzle solved
// after checkmate belongs to the player independently of that result.
export function recordResult(player, previousRating, won, day = dayNumber()) {
  const before = player.progress
  const p = complete(player, won ? ['playedDay', 'wonDay'] : ['playedDay'], day)
  p.games++
  p.streak = won ? p.streak + 1 : 0
  p.best = Math.max(p.best, p.streak)
  if (p.ratings.at(-1) !== previousRating) p.ratings.push(previousRating)
  p.ratings = [...p.ratings, player.rating].slice(-31)
  return { before, earned: p.stars - (before?.stars || 0) }
}

// A finished local game may be restored after a newer online result.
export function latestResult(player, receipt) {
  return !receipt || count(player.progress?.games) === count(receipt.before?.games) + 1
}

export function undoResult(player, receipt) {
  if (!receipt || !player.progress) return
  const { stars, puzzleDay } = player.progress
  const restored = progress(receipt.before)
  restored.puzzleDay = puzzleDay
  restored.stars = Math.max(0, stars - Math.min(3, count(receipt.earned)))
  if (!receipt.before && !restored.puzzleDay && !restored.stars) delete player.progress
  else player.progress = restored
}
