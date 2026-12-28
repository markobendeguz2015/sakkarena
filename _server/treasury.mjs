// The server's existing monthly counter covers both online and computer wins.
export function rollTreasury(data, month) {
  if (data.month === month) return
  const remaining = Math.max(0, (data.monthly || 0) - (data.collectedWins || 0))
  data.bankedWins = (data.bankedWins || 0) + remaining
  data.bankedChests = (data.bankedChests || 0) +
    Math.floor((data.monthly || 0) / 5) - Math.floor((data.collectedWins || 0) / 5)
  data.collectedWins = 0
  data.month = month
  data.monthly = 0
}

export function treasury(data) {
  const [year, month] = data.month.split('-').map(Number)
  const opens = new Date(Date.UTC(year, month, 0)).toISOString().slice(0,10)
  const pending = data.monthly - (data.collectedWins || 0)
  const boxes = Math.floor(data.monthly / 5) - Math.floor((data.collectedWins || 0) / 5)
  const available = data.questDate >= opens
  return {
    opens, pending, boxes, available,
    coins: 10 * ((data.bankedWins || 0) + (available ? pending : 0)),
    chests: (data.bankedChests || 0) + (available ? boxes : 0),
  }
}
