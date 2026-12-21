import { clubCall, currentAccount } from './account.js'
import { dailyScores } from './daily.js'

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' })
let pending = Promise.resolve()
export function waitForDaily() {
  return pending
}

export function recordComputerMove(match, played, notify) {
  const account = currentAccount()
  const { side, mode } = match.options
  if (!account || mode !== 'computer' || played.color !== side) return
  const date = calendar.format()
  const scores = dailyScores(date, match.history, side)
  const moves = match.history.map((m) => m.lan)
  pending = pending
    .then(async () => {
      const prior = account.rewards.dailyTasks
      if (!scores.some((score, i) => score > (prior?.date === date ? prior.scores[i] : 0))) return
      const { count, progress } = await clubCall('computerProgress', { date, side, moves })
      account.rewards.dailyTasks = progress
      if (count) notify('Napi kihívás · +' + count + ' kincsesláda')
    })
    .catch(() => notify('A napi haladást nem sikerült menteni.'))
}
