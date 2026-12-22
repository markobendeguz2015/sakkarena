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
  if (!account || mode !== 'computer' || (played?.color !== side && !match.over)) return
  if (match.over && match.history.length < 2) return
  const completed = !!match.over
  const saved = JSON.parse(match.serialize())
  const date = calendar.format()
  const scores = dailyScores(date, match.history, side)
  const moves = match.history.map((m) => m.lan)
  pending = pending
    .then(async () => {
      const prior = account.rewards.dailyTasks
      if (!completed && !scores.some((score, i) => score > (prior?.date === date ? prior.scores[i] : 0)))
        return
      const { count, progress, rewards } = await clubCall('computerProgress', {
        ...saved,
        date,
        side,
        moves,
        completed,
      })
      if (rewards) {
        account.rewards = rewards
        account.player.owned = rewards.owned
      }
      account.rewards.dailyTasks = progress
      if (count) notify('Napi kihívás · +' + count + ' kincsesláda')
    })
    .catch(() => notify('A napi haladást nem sikerült menteni.'))
}
