import { Match } from '../src/game.js'
import { positionFor } from '../src/academy.js'
import { dailyTasks, dailyScores } from '../src/daily.js'

export function advanceDaily(data, moves, side) {
  const tasks = dailyTasks(data.questDate)
  const previous = data.dailyTasks?.date === data.questDate ? data.dailyTasks.scores : []
  let count = 0
  const scores = dailyScores(data.questDate, moves, side).map((value, i) => {
    const best = previous[i] || 0
    if (value === tasks[i][1] && best < value) count++
    return Math.max(value, best)
  })
  data.dailyTasks = { date: data.questDate, scores }
  data.chests = (data.chests || 0) + count
  return count
}

// Reconstruct the computer game from moves. Never accept counters or prize amounts.
export function computerProgress(data, body, ErrorType, finished) {
  const { moves, side, date } = body
  if (
    date !== data.questDate ||
    !['w', 'b'].includes(side) ||
    !Array.isArray(moves) ||
    !moves.length ||
    moves.length > 512
  )
    throw new ErrorType(400)
  const history = []
  try {
    const game = positionFor(body.randomId)
    for (const lan of moves) {
      if (typeof lan !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(lan) || game.isGameOver())
        throw new Error()
      const move = game.move({ from: lan.slice(0, 2), to: lan.slice(2, 4), promotion: lan[4] })
      if (move.lan !== lan) throw new Error()
      history.push(move)
    }
  } catch {
    throw new ErrorType(400)
  }
  if (body.completed) {
    if (
      typeof body.id !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(body.id) ||
      !body.options ||
      body.options.side !== side ||
      body.options.mode !== 'computer' ||
      (body.ending && ![side, 'draw'].includes(body.ending))
    )
      throw new ErrorType(400)
    let match
    try {
      match = new Match({ hill: body.hill, randomId: body.randomId, bossId: body.bossId, id: body.id, moves, options: body.options, times: body.times, ending: body.ending })
    } catch {
      throw new ErrorType(400)
    }
    if (!match.over || history.length < 2) throw new ErrorType(400)
    finished?.(match)
  }
  return advanceDaily(data, history, side)
}
